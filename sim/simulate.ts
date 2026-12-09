// Balancing simulator: the bot (shared/src/bot.ts) plays the real rules alone, without a
// browser, as fast as the machine allows, and the run records when it reached its
// milestones, what held it back, and a timeline per game minute.
import { createBot, botTurn } from '../shared/src/bot.ts';
import {
  DEFAULT_SETTINGS,
  GOLD_GOALS,
  RESOURCES,
  addPlayer,
  advance,
  createWorld,
  economy,
  population,
  territories,
  type GameSettings,
  type MapType,
  type Resource,
  type StartLevel,
} from '../shared/src/index.ts';

export interface SimOptions {
  seed: number;
  mapType: MapType;
  start: StartLevel;
  /** Game minutes to play. */
  minutes: number;
  /** Simulation step; the server uses 200 ms, 1 s gives the same economy. */
  stepMs?: number;
  /** How often the bot decides. */
  turnMs?: number;
  /** Bots on the map: 1, or 2 for a duel (the report follows the first; `duel` compares both). */
  bots?: number;
}

/** Game minute at which something happened first, or null if it did not within the run. */
export type Milestones = Record<string, number | null>;

export interface TimelineRow {
  minute: number;
  residents: number;
  money: number;
  libraryLevel: number;
  buildings: number;
  /** Highest level of any ordinary building. */
  topLevel: number;
  /** Average level of the ordinary buildings: does the town grow up or out? */
  avgLevel: number;
  stock: Partial<Record<Resource, number>>;
  /** Units per minute produced, from the statistics. */
  produced: Partial<Record<Resource, number>>;
}

export interface SimResult {
  settings: { seed: number; mapType: MapType; start: StartLevel; minutes: number; bots: number };
  /** Two bots only: the second bot and the ore veins at the end (#31). */
  duel?: Record<string, number>;
  milestones: Milestones;
  /** Minutes spent with the problem, summed over buildings (a hungry house for 2 min = 2). */
  bottlenecks: {
    hungryHouses: number;
    blockedProducers: number;
    starvedWorkshops: number;
    /** Buildings whose upkeep could not be paid. */
    unpaidBuildings: number;
    /** Minutes the bot saved up for a good, by good. */
    waitingFor: Partial<Record<Resource, number>>;
  };
  final: TimelineRow;
  /** What the bot did, with the game minute. */
  actions: [number, string][];
  timeline: TimelineRow[];
}

export const RESIDENT_MILESTONES = [50, 100, 250, 500, 1000, 1500] as const;
/** The gold goals of the game, so the report says how long each one takes. */
export const GOLD_MILESTONES = GOLD_GOALS.filter((g) => g > 0);

const ORDINARY = new Set(['woodcutter', 'quarry', 'fishery', 'farm', 'house', 'warehouse', 'sawmill', 'mine', 'smithy', 'papermill', 'brickworks', 'glassworks', 'windowworks']);

const round = (n: number, digits = 1) => Math.round(n * 10 ** digits) / 10 ** digits;
const average = (values: number[]) => (values.length ? values.reduce((a, b) => a + b, 0) / values.length : 0);

export function simulate(options: SimOptions): SimResult {
  const { seed, mapType, start, minutes, stepMs = 1_000, turnMs = 5_000, bots = 1 } = options;
  const settings: GameSettings = { ...DEFAULT_SETTINGS, seed, mapType, start, peopleGoal: 0, goldGoal: 0 };
  const world = createWorld(settings);
  const player = addPlayer(world, 'bot', 'Bot', '#f5a524');
  const bot = createBot('bot');
  // A duel: a second bot on the same map, its main base suggested away from the first.
  const rival = bots > 1 ? addPlayer(world, 'rival', 'Rival', '#3e8ef7') : undefined;
  const rivalBot = rival ? createBot('rival') : undefined;
  let rivalMine: number | null = null;
  let firstMine: number | null = null;

  const milestones: Milestones = {};
  /** House-minutes a need was missing, by need (debug, printed by DEBUG_NEEDS). */
  const missingNeeds: Record<string, number> = {};
  for (const n of RESIDENT_MILESTONES) milestones[`residents${n}`] = null;
  for (let l = 1; l <= 5; l++) milestones[`library${l}`] = null;
  for (const l of [2, 3, 4, 5]) milestones[`level${l}`] = null;
  milestones.tradePost = null;
  milestones.firstWorkshop = null;
  for (const g of GOLD_MILESTONES) milestones[`gold${g}`] = null;
  for (const k of ['orchard', 'market', 'citizens', 'joinery', 'bookbindery', 'patricians']) milestones[k] = null;

  const bottlenecks: SimResult['bottlenecks'] = { hungryHouses: 0, blockedProducers: 0, starvedWorkshops: 0, unpaidBuildings: 0, waitingFor: {} };
  const actions: [number, string][] = [];
  const timeline: TimelineRow[] = [];
  const reach = (key: string, minute: number) => {
    if (milestones[key] === null) milestones[key] = round(minute);
  };

  const row = (): TimelineRow => {
    const econ = economy(world, player.id);
    const mine = world.buildings.filter((b) => b.owner === player.id);
    return {
      minute: round(world.time / 60_000),
      residents: population(world, player.id),
      money: round(player.stock.money),
      libraryLevel: player.libraryLevel,
      buildings: mine.length,
      topLevel: Math.max(0, ...mine.filter((b) => ORDINARY.has(b.type)).map((b) => b.level)),
      avgLevel: round(average(mine.filter((b) => ORDINARY.has(b.type)).map((b) => b.level)), 2),
      stock: Object.fromEntries(RESOURCES.map((r) => [r, round(player.stock[r])])),
      produced: Object.fromEntries(RESOURCES.map((r) => [r, round(econ.flows[r].produced)])),
    };
  };

  const end = minutes * 60_000;
  let nextTurn = 0;
  let nextRow = 0;
  while (world.time <= end) {
    const minute = world.time / 60_000;
    if (world.time >= nextTurn) {
      nextTurn += turnMs;
      const did = botTurn(world, bot);
      if (did) actions.push([round(minute), did]);
      if (rivalBot) botTurn(world, rivalBot);
      if (bot.waitingFor) bottlenecks.waitingFor[bot.waitingFor] = (bottlenecks.waitingFor[bot.waitingFor] ?? 0) + turnMs / 60_000;
    }
    if (world.time >= nextRow) {
      nextRow += 60_000;
      timeline.push(row());
    }

    // Milestones and bottlenecks after this step.
    const residents = population(world, player.id);
    for (const n of RESIDENT_MILESTONES) if (residents >= n) reach(`residents${n}`, minute);
    for (let l = 1; l <= player.libraryLevel; l++) reach(`library${l}`, minute);
    for (const g of GOLD_MILESTONES) if (player.stock.money >= g) reach(`gold${g}`, minute);
    let top = 0;
    for (const b of world.buildings) {
      if (b.type === 'mine') {
        if (b.owner === player.id) firstMine ??= round(minute);
        else rivalMine ??= round(minute);
      }
      if (b.owner !== player.id) continue;
      if (b.type === 'harbor' || b.type === 'caravan') reach('tradePost', minute);
      if (ORDINARY.has(b.type)) top = Math.max(top, b.level);
      if (b.type === 'house' && b.lastMeal === 'hungry') bottlenecks.hungryHouses += stepMs / 60_000;
      if ('blocked' in b && b.blocked) bottlenecks.blockedProducers += stepMs / 60_000;
      if ('starved' in b && b.starved) bottlenecks.starvedWorkshops += stepMs / 60_000;
      if (b.unpaid) bottlenecks.unpaidBuildings += stepMs / 60_000;
      if (b.type === 'market' || b.type === 'orchard' || b.type === 'joinery' || b.type === 'bookbindery') reach(b.type, minute);
      if (b.type === 'house' && (b.needsMet ?? 0) >= 3) reach('citizens', minute);
      if (b.type === 'house') for (const m of b.missing ?? []) missingNeeds[m] = (missingNeeds[m] ?? 0) + stepMs / 60_000;
      if (b.type === 'house' && (b.needsMet ?? 0) >= 5) reach('patricians', minute);
      if (['sawmill', 'mine', 'smithy', 'papermill', 'brickworks', 'glassworks', 'windowworks'].includes(b.type)) reach('firstWorkshop', minute);
    }
    for (const l of [2, 3, 4, 5]) if (top >= l) reach(`level${l}`, minute);

    advance(world, stepMs);
  }

  if (process.env.DEBUG_NEEDS) {
    const levels = world.buildings.filter((b) => b.type === 'house').map((b) => b.level);
    const count = (t: string) => world.buildings.filter((b) => b.type === t).length;
    console.error(JSON.stringify({ missingNeeds, houseLevels: levels.join(''), orchard: count('orchard'), market: count('market'), joinery: count('joinery'), bookbindery: count('bookbindery'), stock: world.players[0]?.stock }));
  }
  bottlenecks.hungryHouses = round(bottlenecks.hungryHouses);
  bottlenecks.blockedProducers = round(bottlenecks.blockedProducers);
  bottlenecks.starvedWorkshops = round(bottlenecks.starvedWorkshops);
  bottlenecks.unpaidBuildings = round(bottlenecks.unpaidBuildings);
  for (const r of Object.keys(bottlenecks.waitingFor) as Resource[]) bottlenecks.waitingFor[r] = round(bottlenecks.waitingFor[r]!);

  let duel: Record<string, number> | undefined;
  if (rival) {
    // Who holds the ore: veins inside each territory, and what is left on the map.
    const land = territories(world);
    const veins = Object.entries(world.ore ?? {}).map(([cell, iron]) => [Number(cell), iron] as const);
    const held = (id: string) => veins.filter(([cell]) => land.get(id)?.has(cell)).length;
    const own = (id: string) => world.buildings.filter((b) => b.owner === id);
    duel = {
      'rival residents at the end': population(world, rival.id),
      'rival buildings at the end': own(rival.id).length,
      'minute of the first mine': firstMine ?? -1,
      'minute of the rival\'s first mine': rivalMine ?? -1,
      'veins on the map': veins.length,
      'veins in the bot\'s land': held(player.id),
      'veins in the rival\'s land': held(rival.id),
      'veins in nobody\'s land': veins.length - held(player.id) - held(rival.id),
      'veins empty': veins.filter(([, iron]) => iron <= 0).length,
      'iron left on the map': veins.reduce((sum, [, iron]) => sum + iron, 0),
      'iron of the bot': round(player.stock.iron),
      'iron of the rival': round(rival.stock.iron),
    };
  }

  return {
    duel,
    settings: { seed, mapType, start, minutes, bots },
    milestones,
    bottlenecks,
    final: row(),
    actions,
    timeline,
  };
}

/** The timeline as CSV: one row per game minute, stock and production per good. */
export function timelineCsv(result: SimResult): string {
  const goods = RESOURCES.filter((r) => r !== 'money');
  const head = ['minute', 'residents', 'money', 'library', 'buildings', 'topLevel', 'avgLevel', ...goods.map((r) => `stock_${r}`), ...goods.map((r) => `per_min_${r}`)];
  const rows = result.timeline.map((t) => [
    t.minute,
    t.residents,
    t.money,
    t.libraryLevel,
    t.buildings,
    t.topLevel,
    t.avgLevel,
    ...goods.map((r) => t.stock[r] ?? 0),
    ...goods.map((r) => t.produced[r] ?? 0),
  ]);
  return [head, ...rows].map((r) => r.join(',')).join('\n') + '\n';
}
