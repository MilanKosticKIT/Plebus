// A computer player: a simple, greedy and deterministic strategy that plays through the
// same rules as people (build, upgrade, research). The balancing simulator (sim/) lets it
// play alone at high speed and measures when it gets where; later computer opponents
// (#19) can build on it. Same map, same seed, same decisions.
import {
  FOOD_PER_RESIDENT,
  FOOTPRINT,
  HOUSE_INTERVAL_MS,
  HOUSE_NEEDS,
  TRADE_GOODS,
  RECIPES,
  TECHS,
  costFor,
  houseCapacity,
  productionMs,
  MEADOW_FULL,
} from './config.ts';
import { economy, type Economy } from './economy.ts';
import { meadowFactor, meadowForecast, meadowFullFor, plantLock, reachableWood, usesMeadow, woodAt, workArea } from './forest.ts';
import { startCheck, suggestStart, territories, territoryGainCells, territoryLock } from './territory.ts';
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
  needsMainBase,
  marketInReach,
  marketReach,
  reforest,
  TRADE_ROUTES,
  trade,
} from './rules.ts';
import { isWaterTerrain, type BotLevel, type Building, type BuildingType, type Cost, type House, type Player, type Producer, type ProducerType, type Resource, type TechId, type World } from './types.ts';

/** The order the bot researches in: building materials first, trade alongside. */
const RESEARCH_PLAN: readonly TechId[] = [
  'sawmill',
  'coastalTrade',
  'caravanPost',
  'mine',
  'smithy',
  'papermill',
  'orchard',
  'market',
  'quay',
  'caravanRoutes',
  'brickworks',
  'storageQuay',
  'caravanserai',
  'glassworks',
  'windowworks',
  'joinery',
  'bookbindery',
  'sheepfarm',
  'weavery',
  'chapel',
  'tradingPost',
  'tradeLeague',
  'replanting',
  'townCharter',
  'threeFieldRotation',
  'guildLaw',
  'landSurvey',
  'forestry',
  'merchantGuild',
  'caravanGuild',
];

/** Research the bot finishes before it upgrades the library further. */
const MUST_RESEARCH = new Set<TechId>([
  'sawmill',
  'mine',
  'smithy',
  'papermill',
  'orchard',
  'market',
  'brickworks',
  'glassworks',
  'windowworks',
  'joinery',
  'bookbindery',
  'sheepfarm',
  'weavery',
  'chapel',
  'replanting',
]);

/** What a house needs before the bot upgrades it to a level (HOUSE_NEEDS): the buildings behind it. */
const NEEDS_BUILDINGS: Record<number, BuildingType[]> = { 3: ['market', 'orchard'], 4: ['chapel', 'weavery', 'sheepfarm'], 5: ['joinery', 'bookbindery'] };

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

/** How a level of computer opponent plays (#19); `hard` is the simulator's bot as it is. */
export interface BotProfile {
  /** Game time between two decisions. */
  turnMs: number;
  /** Food per minute kept above what all beds eat. */
  foodMargin: number;
  /** Highest level of every building, the library too (and with it the research). */
  maxLevel: number;
  /** none: no trade post, no trading; sell: sells surplus; full: also buys with spare money. */
  trade: 'none' | 'sell' | 'full';
}

export const BOT_PROFILES: Record<BotLevel, BotProfile> = {
  easy: { turnMs: 20_000, foodMargin: 0, maxLevel: 2, trade: 'none' },
  medium: { turnMs: 10_000, foodMargin: 1, maxLevel: 3, trade: 'sell' },
  hard: { turnMs: 5_000, foodMargin: FOOD_MARGIN, maxLevel: Infinity, trade: 'full' },
};


export interface Bot {
  playerId: string;
  /** How strong it plays; the simulator's bot is `hard`. */
  level: BotLevel;
  /** Where the town starts; buildings go as close to it as they fit. */
  home?: { x: number; y: number };
  /** Spots around home, nearest first; made once. */
  spots?: [number, number][];
  /** Types the bot found no place for, so it does not search again every turn. */
  noSpot: Set<BuildingType>;
  /** Warehouses when noSpot was last cleared: a new one brings new territory to look in. */
  noSpotWarehouses?: number;
  /** Game time when noSpot was last cleared. */
  noSpotAt?: number;
  /** Fewer than KEEP_FREE_SPOTS free spots in the territory: no more copies, upgrades instead. */
  lowRoom?: boolean;
  /** The good the bot saved up for in its last turn, if it waited. */
  waitingFor?: Resource;
  /** Turns in a row the bot has been saving up for each good. */
  waits: Partial<Record<Resource, number>>;
  /** Building materials kept for the next library level; other wishes may not spend them. */
  reserve?: Cost;
}

export const createBot = (playerId: string, level: BotLevel = 'hard'): Bot => ({ playerId, level, noSpot: new Set(), waits: {} });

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
  // Home is the main base: the suggested start, or where it stands in a loaded game.
  bot.home ??= player.home
    ? { x: Math.floor(player.home.x) - 1, y: Math.floor(player.home.y) - 1 }
    : (suggestStart(world, player.id, (x, y) => checkPlacement(world, 'warehouse', x, y).ok, true) ?? chooseHome(world));
  plantTrees(world, player);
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
  if (!library || upgradeLock(world, player, library) !== undefined) return {};
  const ready = [...MUST_RESEARCH].every((t) => TECHS[t].library > library.level || player.research.includes(t));
  if (!ready) return {};
  return Object.fromEntries(
    (Object.entries(costFor('library', library.level + 1)) as [Resource, number][]).filter(([r]) => isMaterial(r)),
  );
}

function decide(world: World, bot: Bot, player: Player, econ: Economy, waited: Resource | undefined): string | undefined {
  const profile = BOT_PROFILES[bot.level];
  if (profile.trade === 'full') buyWithSpareMoney(world, player);
  const warehouses = own(world, player, 'warehouse').length;
  // Look again with a new warehouse (new land), and every NO_SPOT_RETRY_MS anyway: felled
  // forest and demolished buildings free cells too.
  if (bot.noSpotWarehouses !== warehouses || world.time - (bot.noSpotAt ?? 0) >= NO_SPOT_RETRY_MS) {
    bot.noSpot.clear();
    bot.noSpotWarehouses = warehouses;
    bot.noSpotAt = world.time;
  }
  // Room for every workshop and needs building it has not built yet, researched or not.
  const keep = Math.max(KEEP_FREE_SPOTS, [...WORKSHOPS, ...Object.values(NEEDS_BUILDINGS).flat()].filter((t) => !own(world, player, t).length).length + 2);
  bot.lowRoom = freeSpots(world, bot.playerId, keep) < keep;
  const list = wishes(world, player, econ, profile);
  // No room left in the territory for something it wants: a warehouse at the edge, first.
  // A market or chapel without a spot lacks one near the houses, not land: more territory
  // does not help (before, every failed try built another warehouse, 70+ per game).
  // Running out of room counts as cramped too: grow the territory while a warehouse still fits.
  const cramped = bot.lowRoom || [...bot.noSpot].some((t) => !['harbor', 'caravan', 'warehouse', 'market', 'chapel'].includes(t));
  if (cramped && !bot.noSpot.has('warehouse')) list.splice(Math.min(list.length, firstWishes(list)), 0, { kind: 'build', type: 'warehouse', why: 'territory' });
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
      if (profile.trade !== 'none') keepTrading(world, player);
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
    // Orchards and sheep farms only as fast as their meadow allows (#42).
    .reduce((sum, b) => sum + (60_000 / productionMs(type, b.level)) * RECIPES[type].amount * ('meadow' in b && b.meadow !== undefined ? meadowFactor(b.meadow, meadowFullFor(player.research)) : 1), 0);
}

const own = (world: World, player: Player, type: BuildingType) =>
  world.buildings.filter((b) => b.owner === player.id && b.type === type);

/** Whether the buildings behind a house level's needs stand (NEEDS_BUILDINGS). */
function needsReady(world: World, player: Player, level: number): boolean {
  return Object.entries(NEEDS_BUILDINGS).every(([l, types]) => Number(l) > level || types.every((t) => own(world, player, t).length > 0));
}

/** Units per minute the houses of a level that needs this good would use when full. */
function needDemand(houses: House[], resource: Resource): number {
  const meals = 60_000 / HOUSE_INTERVAL_MS;
  let sum = 0;
  for (const h of houses) {
    for (const [level, need] of Object.entries(HOUSE_NEEDS)) {
      const rate = need.goods[resource];
      if (rate && h.level >= Number(level)) sum += houseCapacity(h.level) * rate * meals;
    }
  }
  return sum;
}

/** The bot's list for this moment, most urgent first. */
function wishes(world: World, player: Player, econ: Economy, profile: BotProfile): Wish[] {
  // Nothing goes before the main base.
  if (needsMainBase(player)) return [{ kind: 'build', type: 'warehouse', why: 'main' }];
  const list: Wish[] = [];
  // A mine at empty veins does not count: the bot builds one at another vein.
  const has = (type: BuildingType) => own(world, player, type).some((b) => !('noOre' in b && b.noOre));
  // A town needs these before anything else.
  for (const type of ['woodcutter', 'quarry', 'fishery', 'farm', 'house'] as const) {
    if (!has(type)) list.push({ kind: 'build', type, why: 'first' });
  }

  // Food for every bed, before the beds fill up.
  const houses = own(world, player, 'house') as House[];
  const beds = houses.reduce((n, h) => n + houseCapacity(h.level), 0);
  // Beds that fill: a house that lacks a need does not grow, its free beds do not count.
  const growingBeds = houses.reduce((n, h) => n + (h.missing?.length ? h.residents : houseCapacity(h.level)), 0);
  const perResident = FOOD_PER_RESIDENT * (60_000 / HOUSE_INTERVAL_MS);
  const fish = capacityOf(world, player, 'fishery');
  const bread = capacityOf(world, player, 'farm');
  const food = fish + bread;
  const fed = beds * perResident + profile.foodMargin;
  if (food < fed) {
    const type = fish <= bread ? 'fishery' : 'farm';
    list.push({ kind: 'grow', type, why: 'food' });
  }

  // The library as soon as it opens, then research and library levels.
  if (!libraryOf(world, player.id) && !buildLock(world, player, 'library')) list.push({ kind: 'build', type: 'library', why: 'library' });
  const tech = RESEARCH_PLAN.find((t) => !researchLock(world, player, t));
  if (tech) list.push({ kind: 'research', tech });
  const library = libraryOf(world, player.id);
  if (library && library.level < profile.maxLevel && upgradeLock(world, player, library) === undefined) {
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

  // Needs (1.3): makers for what the houses drink and read, a market for houses that lack one.
  for (const [type, resource, level] of [
    ['orchard', 'cider', 3],
    ['weavery', 'cloth', 4],
    ['joinery', 'furniture', 5],
    ['bookbindery', 'books', 5],
  ] as const) {
    if (buildLock(world, player, type)) continue;
    const wanted = houses.some((h) => h.level >= level - 1);
    if (!wanted) continue;
    // The first one before any house needs it (houses wait for it to move up), more as they use it.
    if (!has(type)) list.push({ kind: 'build', type, why: resource });
    else if (capacityOf(world, player, type) < needDemand(houses, resource)) list.push({ kind: 'grow', type, why: resource });
  }
  if (!buildLock(world, player, 'market') && houses.some((h) => h.missing?.includes('market') || (h.level >= 2 && !marketInReach(world, player.id, h.x, h.y)))) {
    list.push({ kind: 'build', type: 'market', why: 'needs' });
  }
  if (!buildLock(world, player, 'chapel') && houses.some((h) => h.missing?.includes('chapel') || (h.level >= 3 && !marketInReach(world, player.id, h.x, h.y, 'chapel')))) {
    list.push({ kind: 'build', type: 'chapel', why: 'needs' });
  }
  // Wool for the weaving mill: the first sheep farm with it, more when it waits for wool.
  if (has('weavery') && !buildLock(world, player, 'sheepfarm')) {
    if (!has('sheepfarm')) list.push({ kind: 'build', type: 'sheepfarm', why: 'wool' });
    else if (short('sheepfarm')) list.push({ kind: 'grow', type: 'sheepfarm', why: 'wool' });
  }
  for (const type of ['sawmill', 'smithy', 'papermill'] as const) {
    if (has(type) && (has('joinery') || has('bookbindery')) && short(type)) list.push({ kind: 'grow', type, why: RECIPES[type].output });
  }

  // A trade post: the harbor if the coast allows, else the caravan post.
  if (profile.trade !== 'none' && !harborOf(world, player.id) && !caravanOf(world, player.id)) {
    if (!buildLock(world, player, 'harbor')) list.push({ kind: 'build', type: 'harbor', why: 'trade' });
    if (!buildLock(world, player, 'caravan')) list.push({ kind: 'build', type: 'caravan', why: 'trade' });
  }

  // Grow: more beds once few are free and the food for all of them is there, so several
  // houses fill at the same time (each gains one resident per meal).
  const residents = houses.reduce((n, h) => n + h.residents, 0);
  if (growingBeds - residents < Math.max(10, residents / 5) && food >= fed) list.push({ kind: 'grow', type: 'house', why: 'residents' });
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
          .filter((b) => b.level < BOT_PROFILES[bot.level].maxLevel && upgradeLock(world, player, b) === undefined && (b.type !== 'house' || needsReady(world, player, b.level + 1)))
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
  // Little room left: copies only as upgrades; the first of a type is still built (#36).
  const copy = own(world, player, wish.type).length > 0;
  if (!buildLock(world, player, wish.type) && !bot.noSpot.has(wish.type) && !(copy && bot.lowRoom && wish.type !== 'warehouse')) {
    const cost = costFor(wish.type, 1);
    options.push({
      cost,
      run: () => {
        const missing = afford(world, bot, player, econ, cost, bot.reserve);
        if (missing) return missing;
        const spot = findSpot(world, bot, wish.type, wish.why);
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
/** Money the bot keeps; above it, it buys what its building materials are made of. */
const MONEY_KEPT = 3000;

/**
 * While the trader is docked, spare money buys wood, boards and paper (what the needs
 * workshops and upgrades compete for), up to the free storage.
 */
function buyWithSpareMoney(world: World, player: Player): void {
  for (const route of TRADE_ROUTES) {
    const trader = player.traders[route];
    if (!trader?.docked) continue;
    for (const resource of ['wood', 'boards', 'paper'] as const) {
      const price = TRADE_GOODS[resource]?.buy;
      if (!price) continue;
      const room = storageCapacity(world, player.id) - player.stock[resource];
      const amount = Math.min(trader.stock[resource] ?? 0, room, Math.floor((player.stock.money - MONEY_KEPT) / price));
      if (amount > 0) trade(world, player.id, resource, amount, route);
    }
  }
}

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
  // The whole map, nearest first; the territory decides what is in reach.
  for (let y = 0; y <= world.height - FOOTPRINT; y++) {
    for (let x = 0; x <= world.width - FOOTPRINT; x++) spots.push([x, y]);
  }
  const d = ([x, y]: [number, number]) => Math.hypot(x - hx, y - hy);
  spots.sort((a, b) => d(a) - d(b) || a[1] - b[1] || a[0] - b[0]);
  return (bot.spots = spots);
}

/** Free spots the bot keeps at least, more while workshops are still missing (a full island, #36). */
const KEEP_FREE_SPOTS = 4;

/** Free 2 × 2 spots wholly inside the player's territory, not overlapping, counted up to `enough`. */
function freeSpots(world: World, playerId: string, enough: number): number {
  const land = territories(world).get(playerId);
  if (!land) return 0;
  const taken = new Set<number>();
  const w = world.width;
  let n = 0;
  for (const cell of [...land].sort((a, b) => a - b)) {
    const cells = [cell, cell + 1, cell + w, cell + w + 1];
    if (cells.some((c) => taken.has(c) || !land.has(c))) continue;
    if (!checkPlacement(world, 'house', cell % w, Math.floor(cell / w)).ok) continue;
    for (const c of cells) taken.add(c);
    if (++n >= enough) break;
  }
  return n;
}

/** How often the bot looks again for room for buildings it found none for. */
const NO_SPOT_RETRY_MS = 120_000;

/** A woodcutter needs at least this much wood in reach, else the bot grows its territory to a forest. */
const MIN_WOOD_IN_REACH = 16;
/** Open cells a woodcutter on bare land needs to plant its own forest. */
const MIN_LAND_TO_PLANT = 12;

/**
 * Woodcutters with little forest left plant a tree each (1 wood, one at a time per
 * woodcutter), so a woodcutter on bare land grows its own forest.
 */
function plantTrees(world: World, player: Player): void {
  if (player.stock.wood < 5) return;
  for (const b of world.buildings) {
    if (b.owner !== player.id || b.type !== 'woodcutter' || (b as Producer).plantingMs) continue;
    if (reachableWood(world, b as Producer) >= 2 * MIN_WOOD_IN_REACH) continue;
    const cell = workArea(world, b).find((a) => !plantLock(world, a.cell))?.cell;
    if (cell !== undefined) reforest(world, player.id, b.id, cell % world.width, Math.floor(cell / world.width));
  }
}

/** What the buildings the bot found no place for need nearby, in the order it goes for them. */
const NEEDS: [BuildingType, (world: World, cell: number) => boolean][] = [
  ['fishery', (world, cell) => isWaterTerrain(world.tiles[cell])],
  ['quarry', (world, cell) => world.tiles[cell] === 'mountain'],
  ['woodcutter', (world, cell) => woodAt(world, cell) > 2],
  ['mine', (world, cell) => (world.ore?.[cell] ?? 0) > 0],
  ['harbor', (world, cell) => world.tiles[cell] === 'shallow'],
];

/** Steps from every cell to the nearest cell that passes `test` (breadth first over the map). */
function distanceTo(world: World, test: (cell: number) => boolean): Int32Array {
  const { width, height } = world;
  const dist = new Int32Array(width * height).fill(-1);
  const queue: number[] = [];
  for (let cell = 0; cell < dist.length; cell++) {
    if (test(cell)) {
      dist[cell] = 0;
      queue.push(cell);
    }
  }
  for (let i = 0; i < queue.length; i++) {
    const cell = queue[i]!;
    const x = cell % width;
    for (const next of [cell - width, cell + width, x > 0 ? cell - 1 : -1, x < width - 1 ? cell + 1 : -1]) {
      if (next < 0 || next >= dist.length || dist[next] !== -1) continue;
      dist[next] = dist[cell]! + 1;
      queue.push(next);
    }
  }
  return dist;
}

/**
 * Where a warehouse grows the territory: towards what the bot lacks room for (water for a
 * fishery, mountains for a quarry or mine, forest for a woodcutter, shore for the harbor).
 * The best spot brings most of that into the territory; if none reaches it yet, the one
 * closest to it, so the next warehouse can. Without such a need: the most new land.
 */
function expansionSpot(world: World, bot: Bot, fits: (x: number, y: number) => boolean): [number, number] | undefined {
  const need = NEEDS.find(([type]) => bot.noSpot.has(type));
  const dist = need ? distanceTo(world, (cell) => need[1](world, cell)) : undefined;
  let best: [number, number] | undefined;
  let bestScore = -Infinity;
  for (const [x, y] of spotsAround(world, bot)) {
    if (!fits(x, y)) continue;
    const gained = territoryGainCells(world, bot.playerId, x, y);
    if (!gained.length) continue;
    let score = gained.length / 10;
    if (need && dist) {
      const found = gained.filter((cell) => need[1](world, cell)).length;
      const centre = (y + 1) * world.width + x + 1;
      score += found * 100 - (dist[centre]! < 0 ? 1000 : dist[centre]!);
    }
    if (score > bestScore) {
      bestScore = score;
      best = [x, y];
    }
  }
  return best;
}

const onForest = (world: World, x: number, y: number) =>
  [0, 1].some((dy) => [0, 1].some((dx) => world.tiles[(y + dy) * world.width + x + dx] === 'forest'));

/**
 * Where a new building goes: a woodcutter where most wood is in reach, everything else at the
 * nearest place that fits, keeping off the forest while there is other ground.
 */
function findSpot(world: World, bot: Bot, type: BuildingType, why = ''): [number, number] | undefined {
  const own = territories(world).get(bot.playerId);
  // The territory first: a set lookup rules out most of the map before the placement check.
  const fits = (x: number, y: number) =>
    (!own || own.has(y * world.width + x)) && checkPlacement(world, type, x, y).ok && !territoryLock(world, bot.playerId, x, y);
  const spots = spotsAround(world, bot);
  if (type === 'warehouse' && why === 'territory') return expansionSpot(world, bot, fits);
  if (type === 'warehouse' && why === 'main') {
    const home = bot.home!;
    return fits(home.x, home.y) && !startCheck(world, home.x, home.y).error ? [home.x, home.y] : undefined;
  }
  if (type === 'woodcutter') {
    let best: [number, number] | undefined;
    let bestWood = 0;
    let seen = 0;
    for (const [x, y] of spots) {
      if (!fits(x, y)) continue;
      const fake = { type, x, y } as Building;
      const wood = workArea(world, fake).reduce((sum, a) => sum + woodAt(world, a.cell), 0);
      if (wood > bestWood) {
        bestWood = wood;
        best = [x, y];
      }
      if (++seen >= 400) break;
    }
    if (bestWood >= MIN_WOOD_IN_REACH) return best;
    // No forest in reach: a spot with open land to plant a forest on (plantTrees), if there is one.
    seen = 0;
    let bestLand = 0;
    for (const [x, y] of spots) {
      if (!fits(x, y)) continue;
      const land = workArea(world, { type, x, y } as Building).filter((a) => !plantLock(world, a.cell)).length;
      if (land > bestLand) {
        bestLand = land;
        best = [x, y];
      }
      if (++seen >= 400) break;
    }
    return bestLand >= MIN_LAND_TO_PLANT ? best : undefined;
  }
  if (usesMeadow(type)) {
    // The nearest spot with a full meadow (#42), else the one with the most; none without meadow.
    let best: [number, number] | undefined;
    let bestMeadow = 0;
    let seen = 0;
    for (const [x, y] of spots) {
      if (!fits(x, y)) continue;
      const meadow = Math.min(MEADOW_FULL, meadowForecast(world, x, y).meadow);
      if (meadow > bestMeadow) {
        bestMeadow = meadow;
        best = [x, y];
      }
      if (meadow >= MEADOW_FULL || ++seen >= 400) break;
    }
    return best;
  }
  if (type === 'market' || type === 'chapel') {
    let best: [number, number] | undefined;
    let most = 0;
    let seen = 0;
    for (const [x, y] of spots) {
      if (!fits(x, y)) continue;
      const served = marketReach(world, bot.playerId, x, y, type).houses.filter((h) => !marketInReach(world, bot.playerId, h.x, h.y, type)).length;
      if (served > most) {
        most = served;
        best = [x, y];
      }
      if (++seen >= 400) break;
    }
    return best;
  }
  let fallback: [number, number] | undefined;
  for (const [x, y] of spots) {
    if (!fits(x, y)) continue;
    if (type === 'harbor' || !onForest(world, x, y)) return [x, y];
    fallback ??= [x, y];
  }
  return fallback;
}
