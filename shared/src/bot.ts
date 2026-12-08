// A computer player: a simple, greedy and deterministic strategy that plays through the
// same rules as people (build, upgrade, research). The balancing simulator (sim/) lets it
// play alone at high speed and measures when it gets where; later computer opponents
// (#19) can build on it. Same map, same seed, same decisions.
import {
  FOOD_PER_RESIDENT,
  FOOTPRINT,
  HOUSE_INTERVAL_MS,
  RECIPES,
  TECHS,
  costFor,
  houseCapacity,
  productionMs,
} from './config.ts';
import { economy, type Economy } from './economy.ts';
import { woodAt, workArea } from './forest.ts';
import {
  build,
  buildLock,
  canAfford,
  caravanOf,
  checkPlacement,
  harborOf,
  libraryOf,
  research,
  researchLock,
  setAutoSell,
  storageCapacity,
  upgrade,
  upgradeLock,
} from './rules.ts';
import type { Building, BuildingType, Cost, House, Player, ProducerType, Resource, TechId, World } from './types.ts';

/** The order the bot researches in: building materials first, trade alongside. */
const RESEARCH_PLAN: readonly TechId[] = [
  'sawmill',
  'coastalTrade',
  'caravanPost',
  'mine',
  'smithy',
  'papermill',
  'quay',
  'caravanRoutes',
  'brickworks',
  'storageQuay',
  'caravanserai',
  'glassworks',
  'windowworks',
  'tradingPost',
  'tradeLeague',
  'replanting',
  'merchantGuild',
  'caravanGuild',
];

/** Research the bot finishes before it upgrades the library further. */
const MUST_RESEARCH = new Set<TechId>(['sawmill', 'mine', 'smithy', 'papermill', 'brickworks', 'glassworks', 'windowworks', 'replanting']);

/** Workshops the bot keeps one of each, once researched. */
const WORKSHOPS: readonly ProducerType[] = ['sawmill', 'mine', 'smithy', 'papermill', 'brickworks', 'glassworks', 'windowworks'];

/**
 * How much a unit of a good weighs when the bot compares two ways to grow. Only raw goods
 * and money count: building materials pile up once their workshops run, so an upgrade wins
 * whenever it costs fewer raw goods than a new building (when nobody makes a material yet,
 * the upgrade is out of reach and the bot builds instead).
 */
const WEIGHT: Partial<Record<Resource, number>> = { money: 1, wood: 1, stone: 1 };
const MATERIAL_WEIGHT = 0;

/** Food per minute the bot keeps above what all its beds eat. */
const FOOD_MARGIN = 2;

/** Spots within this many cells of home are considered for new buildings. */
const SEARCH_RADIUS = 40;

export interface Bot {
  playerId: string;
  /** Where the town starts; buildings go as close to it as they fit. */
  home?: { x: number; y: number };
  /** Spots around home, nearest first; made once. */
  spots?: [number, number][];
  /** Types the bot found no place for, so it does not search again every turn. */
  noSpot: Set<BuildingType>;
  /** The good the bot saved up for in its last turn, if it waited. */
  waitingFor?: Resource;
  /** Turns in a row the bot has been saving up for each good. */
  waits: Partial<Record<Resource, number>>;
  /** Building materials kept for the next library level; other wishes may not spend them. */
  reserve?: Cost;
}

export const createBot = (playerId: string): Bot => ({ playerId, noSpot: new Set(), waits: {} });

/** After saving up this many turns in a row for a good, the bot makes more of it. */
const PATIENCE = 6;

type Wish =
  | { kind: 'grow'; type: BuildingType; why: string }
  | { kind: 'build'; type: BuildingType; why: string }
  | { kind: 'research'; tech: TechId }
  | { kind: 'library' };

type Outcome = { done: string } | { wait: Resource } | 'skip';

/**
 * One decision: the bot does the most urgent thing on its list it can do. If that thing
 * only lacks goods that are on their way, it saves up for it and does nothing else.
 * Returns what it did, or undefined.
 */
export function botTurn(world: World, bot: Bot): string | undefined {
  const player = world.players.find((p) => p.id === bot.playerId);
  if (!player) return undefined;
  bot.home ??= chooseHome(world);
  const econ = economy(world, player.id);
  const waited = bot.waitingFor;
  bot.waitingFor = undefined;
  const result = decide(world, bot, player, econ, waited);
  // decide() set waitingFor; the compiler cannot see that.
  const now = bot.waitingFor as Resource | undefined;
  for (const r of Object.keys(bot.waits) as Resource[]) if (r !== now) delete bot.waits[r];
  if (now) bot.waits[now] = (bot.waits[now] ?? 0) + 1;
  return result;
}

/** Goods that are not raw goods or money: what upgrades and the library compete for. */
const isMaterial = (r: Resource) => WEIGHT[r] === undefined;

/**
 * Materials the next library level needs, once the bot is ready for it, so that upgrades do
 * not eat them first and the library never gets its turn.
 */
function libraryReserve(world: World, player: Player): Cost {
  const library = libraryOf(world, player.id);
  if (!library || upgradeLock(player, library) !== undefined) return {};
  const ready = [...MUST_RESEARCH].every((t) => TECHS[t].library > library.level || player.research.includes(t));
  if (!ready) return {};
  return Object.fromEntries(
    (Object.entries(costFor('library', library.level + 1)) as [Resource, number][]).filter(([r]) => isMaterial(r)),
  );
}

function decide(world: World, bot: Bot, player: Player, econ: Economy, waited: Resource | undefined): string | undefined {
  const list = wishes(world, player, econ);
  bot.reserve = libraryReserve(world, player);
  // Saving up for too long: make more of that good, right after the town's basics.
  if (waited && (bot.waits[waited] ?? 0) >= PATIENCE) {
    const maker = MAKER[waited];
    if (maker) list.splice(Math.min(list.length, firstWishes(list)), 0, { kind: 'grow', type: maker, why: `short of ${waited}` });
  }
  for (const wish of list) {
    const outcome = attempt(world, bot, player, econ, wish);
    if (outcome === 'skip') continue;
    if ('done' in outcome) {
      keepTrading(world, player);
      return outcome.done;
    }
    bot.waitingFor = outcome.wait;
    return undefined;
  }
  return undefined;
}

/** The building that makes a good, for the bot; money comes from residents. */
const MAKER: Partial<Record<Resource, BuildingType>> = {
  ...Object.fromEntries((Object.keys(RECIPES) as ProducerType[]).map((t) => [RECIPES[t].output, t])),
  money: 'house',
};

const firstWishes = (list: Wish[]) => list.filter((w) => w.kind === 'build' && w.why === 'first').length;

/** Units per minute the player's producers of a type make when they run (paused ones not). */
function capacityOf(world: World, player: Player, type: ProducerType): number {
  return world.buildings
    .filter((b) => b.owner === player.id && b.type === type && !('paused' in b && b.paused))
    .reduce((sum, b) => sum + (60_000 / productionMs(type, b.level)) * RECIPES[type].amount, 0);
}

const own = (world: World, player: Player, type: BuildingType) =>
  world.buildings.filter((b) => b.owner === player.id && b.type === type);

/** The bot's list for this moment, most urgent first. */
function wishes(world: World, player: Player, econ: Economy): Wish[] {
  const list: Wish[] = [];
  const has = (type: BuildingType) => own(world, player, type).length > 0;
  // A town needs these before anything else.
  for (const type of ['woodcutter', 'quarry', 'fishery', 'farm', 'house'] as const) {
    if (!has(type)) list.push({ kind: 'build', type, why: 'first' });
  }

  // Food for every bed, before the beds fill up.
  const houses = own(world, player, 'house') as House[];
  const beds = houses.reduce((n, h) => n + houseCapacity(h.level), 0);
  const perResident = FOOD_PER_RESIDENT * (60_000 / HOUSE_INTERVAL_MS);
  const fish = capacityOf(world, player, 'fishery');
  const bread = capacityOf(world, player, 'farm');
  const food = fish + bread;
  const fed = beds * perResident + FOOD_MARGIN;
  if (food < fed) {
    const type = fish <= bread ? 'fishery' : 'farm';
    list.push({ kind: 'grow', type, why: 'food' });
  }

  // The library as soon as it opens, then research and library levels.
  if (!libraryOf(world, player.id) && !buildLock(world, player, 'library')) list.push({ kind: 'build', type: 'library', why: 'library' });
  const tech = RESEARCH_PLAN.find((t) => !researchLock(world, player, t));
  if (tech) list.push({ kind: 'research', tech });
  const library = libraryOf(world, player.id);
  if (library && upgradeLock(player, library) === undefined) {
    const ready = [...MUST_RESEARCH].every((t) => TECHS[t].library > library.level || player.research.includes(t));
    if (ready) list.push({ kind: 'library' });
  }

  // One of each researched workshop, and raw materials for what they use.
  for (const type of WORKSHOPS) {
    if (!has(type) && !buildLock(world, player, type)) list.push({ kind: 'build', type, why: 'workshop' });
  }
  // Workshops must not starve: raw materials at least as fast as they are used.
  const short = (type: ProducerType) => capacityOf(world, player, type) < econ.flows[RECIPES[type].output].consumed;
  for (const type of ['woodcutter', 'quarry', 'mine', 'glassworks'] as const) {
    if (has(type) && short(type)) list.push({ kind: 'grow', type, why: RECIPES[type].output });
  }

  // A trade post: the harbor if the coast allows, else the caravan post.
  if (!harborOf(world, player.id) && !caravanOf(world, player.id)) {
    if (!buildLock(world, player, 'harbor')) list.push({ kind: 'build', type: 'harbor', why: 'trade' });
    if (!buildLock(world, player, 'caravan')) list.push({ kind: 'build', type: 'caravan', why: 'trade' });
  }

  // Grow: more beds once few are free and the food for all of them is there, so several
  // houses fill at the same time (each gains one resident per meal).
  const residents = houses.reduce((n, h) => n + h.residents, 0);
  if (beds - residents < Math.max(10, residents / 5) && food >= fed) list.push({ kind: 'grow', type: 'house', why: 'residents' });
  return list;
}

function weight(cost: Cost): number {
  return (Object.entries(cost) as [Resource, number][]).reduce((sum, [r, n]) => sum + n * (WEIGHT[r] ?? MATERIAL_WEIGHT), 0);
}

/**
 * Pays for something, or says what is missing. Storage too small for the cost means a
 * warehouse first. Materials kept for the library (`reserved`) count as not there; lacking
 * only those skips the wish, so the bot does something else instead of waiting.
 */
function afford(world: World, bot: Bot, player: Player, econ: Economy, cost: Cost, reserved: Cost = {}): Outcome | undefined {
  const spare = (r: Resource) => player.stock[r] - (reserved[r] ?? 0);
  if ((Object.entries(cost) as [Resource, number][]).every(([r, n]) => spare(r) >= n)) return undefined;
  if ((Object.entries(cost) as [Resource, number][]).every(([r, n]) => player.stock[r] >= n)) return 'skip';
  const capacity = storageCapacity(world, player.id);
  for (const [r, n] of Object.entries(cost) as [Resource, number][]) {
    if (player.stock[r] >= n) continue;
    if (r !== 'money' && n > capacity) {
      // Cannot ever be stored: grow the warehouse instead.
      return attempt(world, bot, player, econ, { kind: 'grow', type: 'warehouse', why: `room for ${n} ${r}` });
    }
    // Only wait for goods that are coming; otherwise this wish is out of reach for now.
    return econ.flows[r].produced > 0 ? { wait: r } : 'skip';
  }
  return undefined;
}

function attempt(world: World, bot: Bot, player: Player, econ: Economy, wish: Wish): Outcome {
  if (wish.kind === 'research') {
    const missing = afford(world, bot, player, econ, TECHS[wish.tech].cost);
    if (missing) return missing;
    return research(world, player.id, wish.tech).ok ? { done: `research ${wish.tech}` } : 'skip';
  }
  if (wish.kind === 'library') {
    const library = libraryOf(world, player.id)!;
    const missing = afford(world, bot, player, econ, costFor('library', library.level + 1));
    if (missing) return missing;
    return upgrade(world, player.id, library.id).ok ? { done: `library ${library.level}` } : 'skip';
  }
  // Grow: upgrade the lowest building of the type or build a new one, the cheaper first;
  // if the cheaper way is out of reach (a material nobody makes yet), the other one.
  const target =
    wish.kind === 'grow'
      ? own(world, player, wish.type)
          .filter((b) => upgradeLock(player, b) === undefined)
          .sort((a, b) => a.level - b.level || a.id - b.id)[0]
      : undefined;
  const options: { cost: Cost; run: () => Outcome }[] = [];
  if (target) {
    const cost = costFor(wish.type, target.level + 1);
    options.push({
      cost,
      run: () => {
        const missing = afford(world, bot, player, econ, cost, bot.reserve);
        if (missing) return missing;
        return upgrade(world, player.id, target.id).ok ? { done: `upgrade ${wish.type} to ${target.level} (${wish.why})` } : 'skip';
      },
    });
  }
  if (!buildLock(world, player, wish.type) && !bot.noSpot.has(wish.type)) {
    const cost = costFor(wish.type, 1);
    options.push({
      cost,
      run: () => {
        const missing = afford(world, bot, player, econ, cost, bot.reserve);
        if (missing) return missing;
        const spot = findSpot(world, bot, wish.type);
        if (!spot) {
          bot.noSpot.add(wish.type);
          return 'skip';
        }
        return build(world, player.id, wish.type, spot[0], spot[1]).ok ? { done: `build ${wish.type} (${wish.why})` } : 'skip';
      },
    });
  }
  options.sort((x, y) => weight(x.cost) - weight(y.cost));
  for (const option of options) {
    const outcome = option.run();
    if (outcome !== 'skip') return outcome;
  }
  return 'skip';
}

/** Once there is a trade post, surplus near the storage limit is sold to the trader. */
function keepTrading(world: World, player: Player): void {
  if (!harborOf(world, player.id) && !caravanOf(world, player.id)) return;
  const keep = Math.floor(storageCapacity(world, player.id) * 0.8);
  setAutoSell(world, player.id, (['wood', 'stone', 'fish', 'bread'] as const).map((resource) => ({ resource, keep, max: 0 })));
}

// --- Places -------------------------------------------------------------------------------

const terrainCount = (world: World, x: number, y: number, r: number, test: (t: string | undefined) => boolean) => {
  let n = 0;
  for (let dy = -r; dy <= r; dy++) {
    for (let dx = -r; dx <= r; dx++) {
      const cx = x + dx;
      const cy = y + dy;
      if (cx >= 0 && cy >= 0 && cx < world.width && cy < world.height && test(world.tiles[cy * world.width + cx])) n++;
    }
  }
  return n;
};

/** A start with forest, a mountain and water close by, not far from the middle of the map. */
function chooseHome(world: World): { x: number; y: number } {
  let best = { x: Math.floor(world.width / 2), y: Math.floor(world.height / 2) };
  let bestScore = -Infinity;
  for (let y = 4; y < world.height - 4; y += 3) {
    for (let x = 4; x < world.width - 4; x += 3) {
      if (!checkPlacement(world, 'house', x, y).ok) continue;
      const forest = Math.min(30, terrainCount(world, x, y, 5, (t) => t === 'forest'));
      const mountain = terrainCount(world, x, y, 6, (t) => t === 'mountain') > 0 ? 15 : 0;
      const water = terrainCount(world, x, y, 6, (t) => t === 'shallow' || t === 'ocean') > 0 ? 15 : 0;
      const grass = Math.min(20, terrainCount(world, x, y, 4, (t) => t === 'grass'));
      const centre = Math.hypot(x - world.width / 2, y - world.height / 2) / 10;
      const score = forest + mountain + water + grass - centre;
      if (score > bestScore) {
        bestScore = score;
        best = { x, y };
      }
    }
  }
  return best;
}

function spotsAround(world: World, bot: Bot): [number, number][] {
  if (bot.spots) return bot.spots;
  const { x: hx, y: hy } = bot.home!;
  const spots: [number, number][] = [];
  for (let y = Math.max(0, hy - SEARCH_RADIUS); y <= Math.min(world.height - FOOTPRINT, hy + SEARCH_RADIUS); y++) {
    for (let x = Math.max(0, hx - SEARCH_RADIUS); x <= Math.min(world.width - FOOTPRINT, hx + SEARCH_RADIUS); x++) spots.push([x, y]);
  }
  const d = ([x, y]: [number, number]) => Math.hypot(x - hx, y - hy);
  spots.sort((a, b) => d(a) - d(b) || a[1] - b[1] || a[0] - b[0]);
  return (bot.spots = spots);
}

const onForest = (world: World, x: number, y: number) =>
  [0, 1].some((dy) => [0, 1].some((dx) => world.tiles[(y + dy) * world.width + x + dx] === 'forest'));

/**
 * Where a new building goes: a woodcutter where most wood is in reach, everything else at the
 * nearest place that fits, keeping off the forest while there is other ground.
 */
function findSpot(world: World, bot: Bot, type: BuildingType): [number, number] | undefined {
  const spots = spotsAround(world, bot);
  if (type === 'woodcutter') {
    let best: [number, number] | undefined;
    let bestWood = -1;
    let seen = 0;
    for (const [x, y] of spots) {
      if (!checkPlacement(world, type, x, y).ok) continue;
      const fake = { type, x, y } as Building;
      const wood = workArea(world, fake).reduce((sum, a) => sum + woodAt(world, a.cell), 0);
      if (wood > bestWood) {
        bestWood = wood;
        best = [x, y];
      }
      if (++seen >= 80) break;
    }
    return best;
  }
  let fallback: [number, number] | undefined;
  for (const [x, y] of spots) {
    if (!checkPlacement(world, type, x, y).ok) continue;
    if (type === 'harbor' || !onForest(world, x, y)) return [x, y];
    fallback ??= [x, y];
  }
  return fallback;
}
