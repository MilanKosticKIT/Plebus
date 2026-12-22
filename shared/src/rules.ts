import {
  BOTH_FOODS_MULTIPLIER,
  HOUSE_NEEDS,
  CHAPEL_RADIUS,
  MARKET_RADIUS,
  ORE_PER_VEIN,
  TAX_PER_RESIDENT,
  CARAVAN_LEVELS,
  EMPTY_STOCK,
  FOOTPRINT,
  HARBOR_LEVELS,
  FOOD_PER_RESIDENT,
  HOUSE_INTERVAL_MS,
  LIBRARY_RESIDENTS,
  MAP_SIZES,
  PLANTING_COST,
  UPKEEP_INTERVAL_MS,
  FORESTRY_FACTOR,
  TOWN_CHARTER_BONUS,
  deepMiningCost,
  plantingMsFor,
  upkeepFor,
  RECIPES,
  REQUIRED_NEIGHBOR,
  SLOW_GATHER_MS,
  START_AMOUNTS,
  TECHS,
  TRADER_AWAY_MS,
  TRADER_DOCKED_MS,
  TRADER_FIRST_VISIT_MS,
  TRADE_GOODS,
  TRADE_LOG_SIZE,
  caravanTradesLike,
  costFor,
  houseCapacity,
  levelLimitFor,
  buildingCap,
  LIBRARY_MAX_LEVEL,
  libraryForLevel,
  EXPERIENCE_MS,
  LIBRARY_LEVELS,
  maxLevel,
  productionMs,
  startStock,
  techForBuilding,
  techForLevel,
  warehouseCapacity,
} from './config.ts';
import { DIRS, DIR_STEP, berthOrigin, footprintCells, hasBerth } from './footprint.ts';
import { clearForest, fell, growForest, meadowFactor, meadowFullFor, meadowShares, nextTree, plant, plantLock, usesMeadow, workArea } from './forest.ts';
import { generateMap, placeOre } from './mapgen.ts';
import { centreOf, startCheck, territoryLock } from './territory.ts';
import { BUILDING_NAMES, RESOURCE_NAMES, TECH_NAMES } from './names.ts';
import { isWaterTerrain } from './types.ts';
import type {
  AutoSell,
  Building,
  BuildingType,
  Caravan,
  Cost,
  Dir,
  GameSettings,
  Harbor,
  House,
  Library,
  Player,
  Producer,
  Resource,
  Result,
  TechId,
  Terrain,
  TradeRoute,
  Trader,
  World,
} from './types.ts';

const OK: Result = { ok: true };
const fail = (error: string): Result => ({ ok: false, error });

/** The terrain follows from the settings alone, so saves do not need to store it. */
export function generateTiles(settings: GameSettings): Terrain[] {
  const { width, height } = MAP_SIZES[settings.mapSize];
  return generateMap(width, height, settings.seed, settings.mapType);
}

export function createWorld(settings: GameSettings): World {
  const { width, height } = MAP_SIZES[settings.mapSize];
  const world: World = {
    settings,
    speed: 1,
    width,
    height,
    tiles: generateTiles(settings),
    ore: {},
    time: 0,
    nextId: 1,
    players: [],
    buildings: [],
    winner: null,
    forest: {},
    upkeepMs: 0,
  };
  world.ore = placeOre(world.tiles, width, height, settings.seed, settings.mapType);
  return world;
}

export function addPlayer(world: World, id: string, name: string, color: string): Player {
  const player: Player = {
    id,
    name,
    color,
    stock: startStock(world.settings.start),
    research: [],
    libraryLevel: 0,
    libraryOpen: false,
    autoSell: [],
    trades: [],
    reserve: {},
    traders: {},
  };
  world.players.push(player);
  return player;
}

/** Fills in what players of older saves lack: the new goods, research and trade settings. */
export function upgradeSavedPlayer(saved: Player): Player {
  const { trader, route, ...player } = saved;
  const traders: Player['traders'] = { ...player.traders };
  // Saves from before #52: the one trader stays where it is (or was going next).
  const at = trader?.at ?? route ?? 'harbor';
  if (trader && !traders[at]) traders[at] = { ...trader, at };
  return {
    ...player,
    traders,
    stock: { ...EMPTY_STOCK, ...player.stock },
    research: player.research ?? [],
    libraryLevel: player.libraryLevel ?? 0,
    libraryOpen: player.libraryOpen ?? false,
    autoSell: player.autoSell ?? [],
    trades: player.trades ?? [],
    reserve: player.reserve ?? {},
  };
}

function savedBerthDir(world: World, b: Building): Dir {
  const others = world.buildings;
  world.buildings = others.filter((o) => o !== b);
  try {
    return berthDir(world, b.type, b.x, b.y) ?? (b.type === 'harbor' ? harborSea(world, b) : 'w');
  } finally {
    world.buildings = others;
  }
}

/** The side of a harbor where its quay meets the shallow water. */
function harborSea(world: World, b: Building): Dir {
  const shallow = (x: number, y: number) => terrainAt(world, x, y) === 'shallow';
  if (shallow(b.x, b.y + 1) && shallow(b.x + 1, b.y + 1)) return 's';
  if (shallow(b.x, b.y) && shallow(b.x + 1, b.y)) return 'n';
  if (shallow(b.x + 1, b.y) && shallow(b.x + 1, b.y + 1)) return 'e';
  return 'w';
}

/** Brings an older saved world up to date: forest state, and the trader from the harbor to its owner. */
export function upgradeSavedWorld(world: World): World {
  world.forest ??= {};
  world.upkeepMs ??= 0;
  // Saves from before ore veins (#31): the map gets its veins, and every mine a vein beside it.
  if (!world.ore) {
    world.ore = placeOre(world.tiles, world.width, world.height, world.settings.seed, world.settings.mapType);
    for (const b of world.buildings) {
      if (b.type !== 'mine' || oreCells(world, b.x, b.y).length) continue;
      const cell = edgeNeighbors(b.x, b.y).map(([nx, ny]) => ny * world.width + nx).find((c) => world.tiles[c] === 'mountain');
      if (cell !== undefined) world.ore[cell] = ORE_PER_VEIN[1];
    }
  }
  world.players = world.players.map(upgradeSavedPlayer);
  // Saves from before territories: the area starts at the player's first building.
  for (const player of world.players) {
    const first = world.buildings.filter((b) => b.owner === player.id).sort((a, b) => a.id - b.id)[0];
    if (!player.home && first) player.home = centreOf(first);
  }
  for (const b of world.buildings) {
    // Saves from the time of ten levels: higher buildings stay at the new top level.
    b.level = Math.min(b.level, maxLevel(b.type));
    if (b.type === 'house') b.residents = Math.min(b.residents, houseCapacity(b.level));
    // Trade posts from before the berths get one on their best side, as far as the map allows.
    if ((b.type === 'harbor' || b.type === 'caravan') && !b.dir) b.dir = savedBerthDir(world, b);
    if (b.type !== 'harbor' && b.type !== 'caravan') continue;
    const owner = world.players.find((p) => p.id === b.owner);
    // Even older saves kept the trader on the harbor itself.
    if (b.type === 'harbor' && b.trader) {
      if (owner && !owner.traders.harbor) owner.traders.harbor = { ...b.trader, at: 'harbor' };
      delete b.trader;
    }
    // Every trade post has its own trader (#52): the post the old one did not serve gets one.
    if (owner) owner.traders[b.type] ??= newTrader(b.type);
  }
  return world;
}

export function logTrade(world: World, player: Player, resource: Resource, amount: number, money: number, auto: boolean): void {
  player.trades.push({ time: world.time, resource, amount, money, auto });
  if (player.trades.length > TRADE_LOG_SIZE) player.trades.splice(0, player.trades.length - TRADE_LOG_SIZE);
}

export function terrainAt(world: World, x: number, y: number): Terrain | undefined {
  if (x < 0 || y < 0 || x >= world.width || y >= world.height) return undefined;
  return world.tiles[y * world.width + x];
}

/** The building on a cell, its berth included. */
export function buildingAt(world: World, x: number, y: number): Building | undefined {
  return world.buildings.find(
    (b) =>
      (x >= b.x && x < b.x + FOOTPRINT && y >= b.y && y < b.y + FOOTPRINT) ||
      (hasBerth(b.type) && footprintCells(b).some(([cx, cy]) => cx === x && cy === y)),
  );
}

/** All residents of a player's houses. */
export function population(world: World, playerId: string): number {
  return world.buildings.reduce((sum, b) => sum + (b.owner === playerId && b.type === 'house' ? b.residents : 0), 0);
}

/** Records the first player who reaches the people or gold goal. */
function checkVictory(world: World): void {
  const { peopleGoal, goldGoal } = world.settings;
  if (world.winner) return;
  for (const player of world.players) {
    const goal =
      peopleGoal > 0 && population(world, player.id) >= peopleGoal
        ? 'people'
        : goldGoal > 0 && player.stock.money >= goldGoal
          ? 'gold'
          : undefined;
    if (goal) {
      world.winner = { playerId: player.id, name: player.name, color: player.color, goal, time: world.time };
      return;
    }
  }
}

/** Storage limit per resource; money has no limit. */
export function storageCapacity(world: World, playerId: string): number {
  return world.buildings
    .filter((b) => b.owner === playerId && b.type === 'warehouse')
    .reduce((sum, b) => sum + warehouseCapacity(b.level), START_AMOUNTS[world.settings.start]);
}

/** Cells that share an edge with the footprint at (x, y). */
function edgeNeighbors(x: number, y: number): [number, number][] {
  const cells: [number, number][] = [];
  for (let i = 0; i < FOOTPRINT; i++) {
    cells.push([x + i, y - 1], [x + i, y + FOOTPRINT], [x - 1, y + i], [x + FOOTPRINT, y + i]);
  }
  return cells;
}

const NEIGHBOR_ERRORS: Partial<Record<BuildingType, string>> = {
  quarry: 'A quarry must touch mountains',
  mine: 'An iron mine must touch an ore vein with iron left',
  fishery: 'A fishery must touch water',
};

/** Per cell: 1 if it is water connected by edges to water at the map border (the open sea). */
const openSeaCache = new WeakMap<Terrain[], Uint8Array>();

function openSea(world: World): Uint8Array {
  const cached = openSeaCache.get(world.tiles);
  if (cached) return cached;
  const { width, height, tiles } = world;
  const sea = new Uint8Array(tiles.length);
  const queue: number[] = [];
  const visit = (i: number) => {
    if (!sea[i] && isWaterTerrain(tiles[i])) {
      sea[i] = 1;
      queue.push(i);
    }
  };
  for (let x = 0; x < width; x++) visit(x), visit((height - 1) * width + x);
  for (let y = 0; y < height; y++) visit(y * width), visit(y * width + width - 1);
  while (queue.length) {
    const i = queue.pop()!;
    const x = i % width;
    if (x > 0) visit(i - 1);
    if (x < width - 1) visit(i + 1);
    if (i >= width) visit(i - width);
    if (i + width < tiles.length) visit(i + width);
  }
  openSeaCache.set(world.tiles, sea);
  return sea;
}

const isLandTerrain = (t: Terrain | undefined) => t === 'grass' || t === 'forest';

/** The 2 × 2 berth at `dir` is inside the map, free, and of the right ground. */
function berthFits(world: World, x: number, y: number, dir: Dir, ground: (t: Terrain | undefined) => boolean): boolean {
  const o = berthOrigin(x, y, dir);
  for (let dy = 0; dy < FOOTPRINT; dy++) {
    for (let dx = 0; dx < FOOTPRINT; dx++) {
      if (!ground(terrainAt(world, o.x + dx, o.y + dy)) || buildingAt(world, o.x + dx, o.y + dy)) return false;
    }
  }
  return true;
}

/**
 * A harbor market stands on the shore: its land half on beach cells, its quay half on the
 * shallow water in front. Beyond the quay lies its berth, 2 × 2 water open to the sea.
 */
function harborPlacement(world: World, x: number, y: number): { dir?: Dir; error?: string } {
  let shore = false;
  let berth = false;
  for (const dir of DIRS) {
    const [dx, dy] = DIR_STEP[dir];
    // The quay row (or column) is the half towards the berth.
    const quay: [number, number][] = [];
    const land: [number, number][] = [];
    for (let j = 0; j < FOOTPRINT; j++) {
      for (let i = 0; i < FOOTPRINT; i++) {
        const along = dx !== 0 ? i : j; // position in the direction of the berth
        const near = (dx || dy) > 0 ? along === FOOTPRINT - 1 : along === 0;
        (near ? quay : land).push([x + i, y + j]);
      }
    }
    if (!land.every(([cx, cy]) => isLandTerrain(terrainAt(world, cx, cy)))) continue;
    if (!quay.every(([cx, cy]) => terrainAt(world, cx, cy) === 'shallow')) continue;
    shore = true;
    if (!berthFits(world, x, y, dir, isWaterTerrain)) continue;
    berth = true;
    const o = berthOrigin(x, y, dir);
    if (openSea(world)[o.y * world.width + o.x]) return { dir };
  }
  if (berth) return { error: 'This water does not reach the open sea' };
  if (shore) return { error: 'The ship needs 2×2 free water in front of the quay' };
  return { error: 'A harbor needs two shore cells and the shallow water in front' };
}

/** A caravan post keeps 2 × 2 free land beside it for the wagon, preferably to the west. */
const CARAVAN_SIDES: readonly Dir[] = ['w', 's', 'n', 'e'];

function caravanPlacement(world: World, x: number, y: number): { dir?: Dir; error?: string } {
  const dir = CARAVAN_SIDES.find((d) => berthFits(world, x, y, d, isLandTerrain));
  return dir ? { dir } : { error: 'The wagon needs 2×2 free land beside the post' };
}

/** Where the berth of a harbor market or caravan post at (x, y) would lie, if it fits. */
export function berthDir(world: World, type: BuildingType, x: number, y: number): Dir | undefined {
  if (type === 'harbor') return harborPlacement(world, x, y).dir;
  if (type === 'caravan') return caravanPlacement(world, x, y).dir;
  return undefined;
}

/**
 * Cells around a spot that decide whether a building fits there, for the placing preview:
 * a fishery's water or a quarry's mountains next to it (ok), or, when nothing there fits, the
 * whole ring where it is looked for (not ok). Harbor and caravan post show their berth
 * themselves when it fits; when not, their ring. Other buildings: none.
 * `deepMining`: see checkPlacement.
 */
export function placementHints(world: World, type: BuildingType, x: number, y: number, deepMining = false): { x: number; y: number; ok: boolean }[] {
  const ring = edgeNeighbors(x, y).filter(([nx, ny]) => terrainAt(world, nx, ny) !== undefined);
  const needed = REQUIRED_NEIGHBOR[type];
  if (needed) {
    const found = ring.filter(([nx, ny]) => neighborFits(world, needed, nx, ny, deepMining));
    return found.length ? found.map(([cx, cy]) => ({ x: cx, y: cy, ok: true })) : ring.map(([cx, cy]) => ({ x: cx, y: cy, ok: false }));
  }
  if (hasBerth(type) && !berthDir(world, type, x, y)) return ring.map(([cx, cy]) => ({ x: cx, y: cy, ok: false }));
  return [];
}

/** Whether the cell is what a building needs next to it: water, mountains, or an ore vein (with iron, or any with `deepMining`). */
function neighborFits(world: World, needed: 'mountain' | 'water' | 'ore', x: number, y: number, deepMining: boolean): boolean {
  const terrain = terrainAt(world, x, y);
  if (needed === 'water') return isWaterTerrain(terrain);
  if (needed === 'ore') {
    const iron = world.ore?.[y * world.width + x];
    return terrain === 'mountain' && iron !== undefined && (iron > 0 || deepMining);
  }
  return terrain === needed;
}

/** The ore veins with iron left next to a building at (x, y): the cells a mine there digs. */
export function oreCells(world: World, x: number, y: number): number[] {
  return edgeNeighbors(x, y)
    .map(([nx, ny]) => ny * world.width + nx)
    .filter((cell) => cell >= 0 && cell < world.tiles.length && (world.ore?.[cell] ?? 0) > 0);
}

/** Iron left in the veins next to a building at (x, y). */
export function ironInReach(world: World, x: number, y: number): number {
  return oreCells(world, x, y).reduce((sum, cell) => sum + world.ore![cell]!, 0);
}

// --- Deep mining (#61) ----------------------------------------------------------------------

/** Empty ore veins next to a building at (x, y): the ones a mine there can dig deeper. */
export function emptyVeins(world: World, x: number, y: number): number[] {
  return edgeNeighbors(x, y)
    .map(([nx, ny]) => ny * world.width + nx)
    .filter((cell) => cell >= 0 && cell < world.tiles.length && world.ore?.[cell] === 0);
}

export type DeepMiningOffer = { cell: number; digs: number; cost: number } | { lock: string };

/**
 * What digging deeper at this mine would cost, or why it cannot: it needs the research, and
 * all veins next to the mine must be empty. With several empty ones it digs the cheapest. The
 * count belongs to the vein, so every mine at it pays the same.
 */
export function deepMiningOffer(world: World, player: Player, mine: Pick<Building, 'x' | 'y'>): DeepMiningOffer {
  if (!player.research.includes('deepMining')) return { lock: `Research ${TECH_NAMES.deepMining} in the library` };
  if (ironInReach(world, mine.x, mine.y) > 0) return { lock: 'Its ore veins still have iron' };
  const digsAt = (cell: number) => world.oreDigs?.[cell] ?? 0;
  const cell = emptyVeins(world, mine.x, mine.y).sort((a, b) => digsAt(a) - digsAt(b) || a - b)[0];
  if (cell === undefined) return { lock: 'No ore vein next to it' };
  return { cell, digs: digsAt(cell), cost: deepMiningCost(digsAt(cell)) };
}

/** Iron a vein gets from digging deeper: like a new vein, the same for the same game, vein and time. */
export function deepVeinIron(seed: number, cell: number, digs: number): number {
  let h = (seed ^ Math.imul(cell + 1, 0x9e3779b1) ^ Math.imul(digs + 1, 0x85ebca6b)) >>> 0;
  h = Math.imul(h ^ (h >>> 16), 0x85ebca6b) >>> 0;
  h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35) >>> 0;
  h = (h ^ (h >>> 16)) >>> 0;
  const [lo, hi] = ORE_PER_VEIN;
  return lo + 10 * (h % ((hi - lo) / 10 + 1));
}

/** The mine digs an empty vein next to it deeper (#61): money for iron in the vein again. */
export function digDeeper(world: World, playerId: string, buildingId: number): Result {
  const player = findPlayer(world, playerId);
  if (!player) return fail('Unknown player');
  const mine = findOwnBuilding(world, playerId, buildingId);
  if ('ok' in mine) return mine;
  if (mine.type !== 'mine') return fail('Only iron mines dig for ore');
  const offer = deepMiningOffer(world, player, mine);
  if ('lock' in offer) return fail(offer.lock);
  if (player.stock.money < offer.cost) return fail(`Digging deeper costs ${offer.cost} money`);
  player.stock.money -= offer.cost;
  world.ore![offer.cell] = deepVeinIron(world.settings.seed, offer.cell, offer.digs);
  (world.oreDigs ??= {})[offer.cell] = offer.digs + 1;
  delete mine.noOre;
  return OK;
}

/**
 * Checks the map only (terrain, neighbours, overlap), not costs, unlocks or ownership.
 * With `deepMining` a mine may also stand at an empty vein, to dig it deeper (#61): otherwise
 * demolishing an empty mine would lose the vein for good.
 */
export function checkPlacement(world: World, type: BuildingType, x: number, y: number, deepMining = false): Result {
  for (let dy = 0; dy < FOOTPRINT; dy++) {
    for (let dx = 0; dx < FOOTPRINT; dx++) {
      const terrain = terrainAt(world, x + dx, y + dy);
      if (terrain === undefined) return fail('Outside the map');
      if (buildingAt(world, x + dx, y + dy)) return fail('Space is taken');
      if (type !== 'harbor' && terrain !== 'grass' && terrain !== 'forest') return fail('Buildings need grassland or forest');
    }
  }
  if (hasBerth(type)) {
    const { error } = type === 'harbor' ? harborPlacement(world, x, y) : caravanPlacement(world, x, y);
    return error ? fail(error) : OK;
  }
  const needed = REQUIRED_NEIGHBOR[type];
  if (needed && !edgeNeighbors(x, y).some(([nx, ny]) => neighborFits(world, needed, nx, ny, deepMining))) {
    return fail(NEIGHBOR_ERRORS[type]!);
  }
  return OK;
}

export const isProducer = (b: Building): b is Producer => Object.hasOwn(RECIPES, b.type);

const ownBuildings = (world: World, playerId: string, type: BuildingType) =>
  world.buildings.filter((b) => b.owner === playerId && b.type === type);

export const libraryOf = (world: World, playerId: string) =>
  ownBuildings(world, playerId, 'library')[0] as Library | undefined;

export const harborOf = (world: World, playerId: string) =>
  ownBuildings(world, playerId, 'harbor')[0] as Harbor | undefined;

export const caravanOf = (world: World, playerId: string) =>
  ownBuildings(world, playerId, 'caravan')[0] as Caravan | undefined;

/** The harbor market or caravan post at the end of a route. */
export const tradePostOf = (world: World, playerId: string, route: TradeRoute) =>
  route === 'harbor' ? harborOf(world, playerId) : caravanOf(world, playerId);

export const TRADE_ROUTES: readonly TradeRoute[] = ['harbor', 'caravan'];

/** A trader on its way to a new trade post; the first visit comes soon. */
export const newTrader = (route: TradeRoute): Trader => ({ docked: false, at: route, timerMs: TRADER_FIRST_VISIT_MS, stock: {}, budget: 0 });

/** Whether a trade post of this level deals in a good. */
export function tradesIn(route: TradeRoute, level: number, resource: Resource): boolean {
  const good = TRADE_GOODS[resource];
  return good !== undefined && good.harbor <= (route === 'harbor' ? level : caravanTradesLike(level));
}

/** Units of each good and the budget the trader brings to a post of this level. */
export function traderOffer(route: TradeRoute, level: number): { stock: Partial<Record<Resource, number>>; budget: number } {
  const spec = route === 'harbor' ? HARBOR_LEVELS[level]! : CARAVAN_LEVELS[level]!;
  const stock: Partial<Record<Resource, number>> = {};
  for (const [r, good] of Object.entries(TRADE_GOODS) as [Resource, NonNullable<(typeof TRADE_GOODS)[Resource]>][]) {
    if (!tradesIn(route, level, r)) continue;
    stock[r] = (route === 'harbor' ? good.supply : Math.floor(good.supply / 2)) + spec.extraSupply;
  }
  return { stock, budget: spec.budget };
}


/** Why this player cannot build this type yet (research, residents, one per player), or undefined. */
/** A player without a main base yet: their first building must be it (a free warehouse). */
export const needsMainBase = (player: Player) => !player.home;

/** What building this costs the player: the main base is free. */
export function buildCost(player: Player, type: BuildingType): Cost {
  return needsMainBase(player) && type === 'warehouse' ? {} : costFor(type, 1);
}

export function buildLock(world: World, player: Player, type: BuildingType): string | undefined {
  if (needsMainBase(player) && type !== 'warehouse') return 'Place your main base first: a free warehouse (Storage)';
  if (type === 'library') {
    if (!player.libraryOpen && population(world, player.id) < LIBRARY_RESIDENTS) return `Needs ${LIBRARY_RESIDENTS} residents`;
    if (libraryOf(world, player.id)) return 'You already have a library';
    return undefined;
  }
  const tech = techForBuilding(type);
  if (tech && !player.research.includes(tech)) return `Research ${TECH_NAMES[tech]} in the library`;
  if (type === 'harbor' && harborOf(world, player.id)) return 'You already have a harbor market';
  if (type === 'caravan' && caravanOf(world, player.id)) return 'You already have a caravan post';
  const cap = buildingCap(type, player.libraryLevel);
  if (cap !== undefined && ownBuildings(world, player.id, type).length >= cap) {
    const more = player.libraryLevel < LIBRARY_MAX_LEVEL ? `; more with library level ${player.libraryLevel + 1}` : '';
    return `${BUILDING_NAMES[type]} limit: ${cap}${more}. Upgrade the ones you have`;
  }
  return undefined;
}

/** Experience of a producer at its level, 0 to 1 (#113); other buildings and old saves: 1. */
export function experience(building: Building): number {
  if (!('progressMs' in building)) return 1;
  return Math.min(1, (building.workedMs ?? EXPERIENCE_MS) / EXPERIENCE_MS);
}

/** Why this building cannot go up a level, or undefined. Costs are not checked here. */
export function upgradeLock(world: World, player: Player, building: Building): string | undefined {
  const next = building.level + 1;
  if (building.level >= maxLevel(building.type)) return 'Already at the highest level';
  if (building.type === 'library') {
    const residents = LIBRARY_LEVELS[next]!.residents;
    return population(world, player.id) < residents ? `Needs ${residents} residents` : undefined;
  }
  if (building.type === 'harbor' || building.type === 'caravan') {
    const tech = techForLevel(building.type, next);
    return player.research.includes(tech) ? undefined : `Research ${TECH_NAMES[tech]} in the library`;
  }
  if (next > levelLimitFor(building.type, player.libraryLevel)) return `Needs library level ${libraryForLevel(building.type, next)}`;
  const xp = experience(building);
  if (xp < 1) {
    const left = Math.ceil(((1 - xp) * EXPERIENCE_MS) / 1000);
    return `Needs experience: ${Math.floor(left / 60)}:${String(left % 60).padStart(2, '0')} min more work at this level`;
  }
  return undefined;
}

/** Why this player cannot research this yet (library level, earlier research), or undefined. */
export function researchLock(world: World, player: Player, tech: TechId): string | undefined {
  const spec = TECHS[tech];
  if (player.research.includes(tech)) return 'Already researched';
  const library = libraryOf(world, player.id);
  if (!library) return 'Build a library first';
  if (library.level < spec.library) return `Needs library level ${spec.library}`;
  if (spec.requires && !player.research.includes(spec.requires)) return `Research ${TECH_NAMES[spec.requires]} first`;
  return undefined;
}

export function canAfford(player: Player, cost: Cost): boolean {
  return Object.entries(cost).every(([r, amount]) => player.stock[r as Resource] >= (amount ?? 0));
}

function pay(player: Player, cost: Cost): void {
  for (const [r, amount] of Object.entries(cost)) player.stock[r as Resource] -= amount ?? 0;
}

function findPlayer(world: World, playerId: string): Player | undefined {
  return world.players.find((p) => p.id === playerId);
}

function findOwnBuilding(world: World, playerId: string, buildingId: number): Building | Result {
  const building = world.buildings.find((b) => b.id === buildingId);
  if (!building) return fail('Building not found');
  if (building.owner !== playerId) return fail('Not your building');
  return building;
}

export function build(world: World, playerId: string, type: BuildingType, x: number, y: number): Result {
  const player = findPlayer(world, playerId);
  if (!player) return fail('Unknown player');
  const lock = buildLock(world, player, type);
  if (lock) return fail(lock);
  const placement = checkPlacement(world, type, x, y, player.research.includes('deepMining'));
  if (!placement.ok) return placement;
  const outside = territoryLock(world, playerId, x, y);
  if (outside) return fail(outside);
  const main = needsMainBase(player);
  if (main) {
    const start = startCheck(world, x, y);
    if (start.error) return fail(start.error);
  }
  const cost = buildCost(player, type);
  if (!canAfford(player, cost)) return fail('Not enough resources');
  pay(player, cost);
  // The main base is the middle of the player's territory.
  if (main) player.home = centreOf({ x, y });
  const base = { id: world.nextId++, owner: playerId, x, y, level: 1 };
  if (type === 'house') {
    world.buildings.push({ ...base, type, residents: 1, timerMs: 0, lastMeal: 'none' });
  } else if (type === 'warehouse') {
    world.buildings.push(main ? { ...base, type, main } : { ...base, type });
  } else if (type === 'library' || type === 'market' || type === 'chapel') {
    world.buildings.push({ ...base, type });
    if (type === 'library') player.libraryLevel = Math.max(player.libraryLevel, 1);
  } else if (type === 'harbor' || type === 'caravan') {
    // Every trade post brings its own trader (#52).
    player.traders[type] ??= newTrader(type);
    world.buildings.push({ ...base, type, dir: berthDir(world, type, x, y) });
  } else {
    world.buildings.push({ ...base, type, paused: false, progressMs: 0, workedMs: 0, blocked: false });
  }
  clearForest(world, world.buildings.at(-1)!);
  return OK;
}

/** `free`: the village's master builder does it (#24), once, at full reputation. */
export function upgrade(world: World, playerId: string, buildingId: number, free = false): Result {
  const player = findPlayer(world, playerId);
  if (!player) return fail('Unknown player');
  const building = findOwnBuilding(world, playerId, buildingId);
  if ('ok' in building) return building;
  const lock = upgradeLock(world, player, building);
  if (lock) return fail(lock);
  if (free) {
    if (player.masterBuilder !== 'ready') return fail('The master builder is not with you');
    player.masterBuilder = 'used';
  } else {
    const cost = costFor(building.type, building.level + 1);
    if (!canAfford(player, cost)) return fail('Not enough resources');
    pay(player, cost);
  }
  building.level++;
  // Experience starts again at the new level (#113).
  if ('progressMs' in building) building.workedMs = 0;
  if (building.type === 'library') player.libraryLevel = Math.max(player.libraryLevel, building.level);
  return OK;
}

/** Research is finished as soon as it is paid. */
export function research(world: World, playerId: string, tech: TechId): Result {
  const player = findPlayer(world, playerId);
  if (!player) return fail('Unknown player');
  const lock = researchLock(world, player, tech);
  if (lock) return fail(lock);
  const cost = TECHS[tech].cost;
  if (!canAfford(player, cost)) return fail('Not enough resources');
  pay(player, cost);
  player.research.push(tech);
  return OK;
}

/** A docked trader and its post: at `route`, or without one the first docked (harbor first). */
function dockedPost(
  world: World,
  player: Player,
  route?: TradeRoute,
): { trader: Trader; post: Harbor | Caravan; route: TradeRoute } | undefined {
  for (const r of route ? [route] : TRADE_ROUTES) {
    const trader = player.traders[r];
    const post = tradePostOf(world, player.id, r);
    if (trader?.docked && post) return { trader, post, route: r };
  }
  return undefined;
}

/**
 * Buys from (amount > 0) or sells to (amount < 0) the trader at the player's harbor market or
 * caravan post: at `route`, or without one at whichever has its trader there.
 */
export function trade(world: World, playerId: string, resource: Resource, amount: number, at?: TradeRoute): Result {
  const player = findPlayer(world, playerId);
  if (!player) return fail('Unknown player');
  if (!harborOf(world, playerId) && !caravanOf(world, playerId)) return fail('Build a harbor market or caravan post first');
  const docked = dockedPost(world, player, at);
  if (!docked) return fail('The trader is not here');
  const { trader, post, route } = docked;
  const good = TRADE_GOODS[resource];
  if (!good || !tradesIn(route, post.level, resource)) {
    return fail(`The trader does not deal in ${RESOURCE_NAMES[resource].toLowerCase()} here`);
  }
  if (!Number.isInteger(amount) || amount === 0) return fail('Choose an amount');
  if (amount > 0) {
    const left = trader.stock[resource] ?? 0;
    if (amount > left) return fail(left ? `The trader has only ${left} left` : 'The trader has sold out');
    if (player.stock.money < amount * good.buy) return fail('Not enough money');
    if (player.stock[resource] + amount > storageCapacity(world, playerId)) return fail('Not enough storage');
    player.stock.money -= amount * good.buy;
    player.stock[resource] += amount;
    trader.stock[resource] = left - amount;
    logTrade(world, player, resource, amount, -amount * good.buy, false);
  } else {
    const n = -amount;
    if (player.stock[resource] < n) return fail('You do not have that many');
    if (n * good.sell > trader.budget) return fail(`The trader has only ${trader.budget} money left`);
    player.stock[resource] -= n;
    player.stock.money += n * good.sell;
    trader.budget -= n * good.sell;
    logTrade(world, player, resource, -n, n * good.sell, false);
  }
  return OK;
}

/** Replaces the player's automatic sales; they apply from the trader's next arrival. */
export function setAutoSell(world: World, playerId: string, rules: AutoSell[]): Result {
  const player = findPlayer(world, playerId);
  if (!player) return fail('Unknown player');
  const seen = new Set<Resource>();
  for (const rule of rules) {
    if (!TRADE_GOODS[rule.resource] || seen.has(rule.resource)) return fail('Invalid sale settings');
    seen.add(rule.resource);
  }
  player.autoSell = rules.map(({ resource, keep, max }) => ({ resource, keep, max }));
  return OK;
}

/** Keeps `amount` of a good back from auto-sell: the trader never buys it below that (0 removes it). */
export function setReserve(world: World, playerId: string, resource: Resource, amount: number): Result {
  const player = findPlayer(world, playerId);
  if (!player) return fail('Unknown player');
  if (resource === 'money' || !Number.isInteger(amount) || amount < 0) return fail('Invalid reserve');
  if (amount === 0) delete player.reserve[resource];
  else player.reserve[resource] = amount;
  return OK;
}

/** Workshops: gives the building priority on shared ingredients, or takes it back. */
export function togglePriority(world: World, playerId: string, buildingId: number): Result {
  const building = findOwnBuilding(world, playerId, buildingId);
  if ('ok' in building) return building;
  if (!isProducer(building) || Object.keys(RECIPES[building.type].inputs).length === 0) return fail('Only workshops take priority');
  building.priority = !building.priority;
  return OK;
}

/** Woodcutter: switches between sustainable felling and full cut. */
/** Switches automatic replanting of a woodcutter on or off (needs the Replanting research). */
export function toggleAutoPlant(world: World, playerId: string, buildingId: number): Result {
  const player = findPlayer(world, playerId);
  if (!player) return fail('Unknown player');
  const building = findOwnBuilding(world, playerId, buildingId);
  if ('ok' in building) return building;
  if (building.type !== 'woodcutter') return fail('Only woodcutters plant trees');
  if (!player.research.includes('replanting')) return fail('Research Replanting in the library');
  building.autoPlant = !building.autoPlant;
  return OK;
}

export function toggleFullCut(world: World, playerId: string, buildingId: number): Result {
  const building = findOwnBuilding(world, playerId, buildingId);
  if ('ok' in building) return building;
  if (building.type !== 'woodcutter') return fail('Only woodcutters fell trees');
  building.fullCut = !building.fullCut;
  return OK;
}

/** Why this woodcutter cannot plant on the cell (x, y), or undefined. */
export function reforestLock(world: World, player: Player, woodcutter: Building, x: number, y: number): string | undefined {
  if (woodcutter.type !== 'woodcutter') return 'Only woodcutters plant trees';
  if ((woodcutter as Producer).plantingMs) return 'The woodcutter is planting already';
  const cell = y * world.width + x;
  if (x < 0 || y < 0 || x >= world.width || y >= world.height || !workArea(world, woodcutter).some((a) => a.cell === cell)) {
    return 'Out of the woodcutter\'s reach';
  }
  const lock = plantLock(world, cell);
  if (lock) return lock;
  if (!canAfford(player, PLANTING_COST)) return 'Not enough wood';
  return undefined;
}

/** The woodcutter plants a young forest on a free cell in its reach and stops felling meanwhile. */
export function reforest(world: World, playerId: string, buildingId: number, x: number, y: number): Result {
  const player = findPlayer(world, playerId);
  if (!player) return fail('Unknown player');
  const building = findOwnBuilding(world, playerId, buildingId);
  if ('ok' in building) return building;
  const lock = reforestLock(world, player, building, x, y);
  if (lock) return fail(lock);
  pay(player, PLANTING_COST);
  plant(world, y * world.width + x, plantingMsFor(player.research));
  (building as Producer).plantingMs = plantingMsFor(player.research);
  return OK;
}

export function togglePause(world: World, playerId: string, buildingId: number): Result {
  const building = findOwnBuilding(world, playerId, buildingId);
  if ('ok' in building) return building;
  if (!isProducer(building)) return fail('Only producers can be paused');
  building.paused = !building.paused;
  return OK;
}

export function demolish(world: World, playerId: string, buildingId: number): Result {
  const player = findPlayer(world, playerId);
  if (!player) return fail('Unknown player');
  const building = findOwnBuilding(world, playerId, buildingId);
  if ('ok' in building) return building;
  if (building.type === 'warehouse' && building.main) return fail('The main base cannot be demolished');
  if (building.type === 'warehouse') {
    const remaining = storageCapacity(world, playerId) - warehouseCapacity(building.level);
    const overflow = Object.entries(player.stock).some(([r, n]) => r !== 'money' && n > remaining);
    if (overflow) return fail('Your stock would not fit into the remaining storage');
  }
  world.buildings = world.buildings.filter((b) => b !== building);
  return OK;
}

/** The woodcutter fells in its reach, or gathers slowly without forest; it rests while planting. */
/**
 * Replanting (#53): a woodcutter plants every cell in its reach that forest stood on and that
 * it felled bare, as soon as it is bare, as a player would (1 wood, the woodcutter rests
 * meanwhile). With nothing left to fell at all it also plants open meadow, nearest first.
 */
function autoPlant(world: World, player: Player, producer: Producer): boolean {
  if (!producer.autoPlant || !player.research.includes('replanting')) return false;
  if (!canAfford(player, PLANTING_COST)) return false;
  const free = workArea(world, producer).filter(({ cell }) => plantLock(world, cell) === undefined);
  // A bare clearing: forest stood there (the map's or grown), now without wood.
  const cleared = free.filter(({ cell }) => world.tiles[cell] === 'forest' || world.forest[cell] !== undefined);
  const candidates = cleared.length || nextTree(world, producer) !== undefined ? cleared : free;
  const spot = candidates.sort((a, b) => a.dist - b.dist || a.cell - b.cell)[0];
  if (!spot) return false;
  pay(player, PLANTING_COST);
  plant(world, spot.cell, plantingMsFor(player.research));
  producer.plantingMs = plantingMsFor(player.research);
  producer.progressMs = 0;
  return true;
}

function runWoodcutter(world: World, player: Player, producer: Producer, dt: number): void {
  if (producer.plantingMs) {
    producer.plantingMs = Math.max(0, producer.plantingMs - dt);
    return;
  }
  if (autoPlant(world, player, producer)) return;
  const capacity = storageCapacity(world, player.id);
  producer.progressMs += dt;
  for (;;) {
    const tree = nextTree(world, producer);
    producer.slow = tree === undefined;
    const duration = tree === undefined ? SLOW_GATHER_MS : productionMs('woodcutter', producer.level);
    if (producer.progressMs < duration) break;
    // Wood leaves the forest only when it fits into the store.
    if (player.stock.wood + 1 > capacity) {
      producer.blocked = true;
      producer.progressMs = duration;
      return;
    }
    if (tree !== undefined) fell(world, tree);
    player.stock.wood++;
    producer.progressMs -= duration;
    // Slow gathering counts as one batch of felling: a woodcutter learns by felling (#113).
    gainExperience(producer, productionMs('woodcutter', producer.level));
  }
  producer.blocked = false;
}

/** A finished batch counts as its duration of work (#113). */
function gainExperience(producer: Producer, ms: number): void {
  if (producer.workedMs !== undefined && producer.workedMs < EXPERIENCE_MS) producer.workedMs = Math.min(EXPERIENCE_MS, producer.workedMs + ms);
}

function runProducer(world: World, player: Player, producer: Producer, dt: number, meadow: Map<number, number>): void {
  // The meadow in reach is kept up to date even while paused, for the panel (#42).
  const share = meadow.get(producer.id);
  if (share !== undefined) producer.meadow = Math.round(share * 10) / 10;
  if (producer.paused || producer.unpaid) return;
  if (producer.type === 'woodcutter') return runWoodcutter(world, player, producer, dt);
  const recipe = RECIPES[producer.type];
  const duration = productionMs(producer.type, producer.level);
  const capacity = storageCapacity(world, player.id);
  // Orchards and sheep farms work as fast as their share of meadow allows.
  producer.progressMs += share === undefined ? dt : dt * meadowFactor(share, meadowFullFor(player.research));
  while (producer.progressMs >= duration) {
    // A finished batch waits at the end until there is room and the ingredients are there.
    if (player.stock[recipe.output] + recipe.amount > capacity) {
      producer.blocked = true;
      producer.starved = false;
      producer.progressMs = duration;
      return;
    }
    if (!canAfford(player, recipe.inputs)) {
      producer.blocked = false;
      producer.starved = true;
      producer.progressMs = duration;
      return;
    }
    // A mine digs its veins out (#31); with all of them empty it stands still.
    if (producer.type === 'mine') {
      const vein = oreCells(world, producer.x, producer.y)[0];
      if (vein === undefined) {
        producer.noOre = true;
        producer.blocked = false;
        producer.progressMs = duration;
        return;
      }
      world.ore![vein] = Math.max(0, world.ore![vein]! - recipe.amount);
      delete producer.noOre;
    }
    pay(player, recipe.inputs);
    player.stock[recipe.output] += recipe.amount;
    producer.progressMs -= duration;
    gainExperience(producer, duration);
  }
  producer.blocked = false;
  producer.starved = false;
}

/** Sells the player's surplus by the auto-sell rules, in their order, within the trader's budget. */
function autoSell(world: World, player: Player, trader: Trader, route: TradeRoute, level: number): void {
  for (const rule of player.autoSell) {
    const good = TRADE_GOODS[rule.resource];
    if (!good || !tradesIn(route, level, rule.resource)) continue;
    // The higher of the market's minimum and the storage reserve stays.
    let n = player.stock[rule.resource] - Math.max(rule.keep, player.reserve[rule.resource] ?? 0);
    if (rule.max > 0) n = Math.min(n, rule.max);
    n = Math.min(n, Math.floor(trader.budget / good.sell));
    if (n <= 0) continue;
    player.stock[rule.resource] -= n;
    player.stock.money += n * good.sell;
    trader.budget -= n * good.sell;
    logTrade(world, player, rule.resource, -n, n * good.sell, true);
  }
}

/** Each trade post's trader comes and goes on its own fixed rhythm (#52). */
function runTrader(world: World, player: Player, dt: number): void {
  for (const route of TRADE_ROUTES) {
    let t = player.traders[route];
    if (!t) continue;
    const post = tradePostOf(world, player.id, route);
    // The post was demolished: its trader stays away; a new post brings a new one.
    if (!post) {
      delete player.traders[route];
      continue;
    }
    t.timerMs -= dt;
    while (t.timerMs <= 0) {
      t = t.docked
        ? { docked: false, at: route, timerMs: t.timerMs + TRADER_AWAY_MS, stock: {}, budget: 0 }
        : { docked: true, at: route, timerMs: t.timerMs + TRADER_DOCKED_MS, ...traderOffer(route, post.level) };
      player.traders[route] = t;
      if (t.docked) autoSell(world, player, t, route, post.level);
    }
  }
}

/** Services with a reach: houses want one near them (market from level 3, chapel from level 4). */
export type Service = 'market' | 'chapel';

/** Cells a market or chapel serves. */
/** Cells a market or chapel serves; town charter (#59) adds TOWN_CHARTER_BONUS. */
export const reachOf = (service: Service, research: readonly TechId[] = []): number =>
  (service === 'chapel' ? CHAPEL_RADIUS : MARKET_RADIUS) + (research.includes('townCharter') ? TOWN_CHARTER_BONUS : 0);

const researchOf = (world: World, playerId: string): readonly TechId[] => world.players.find((p) => p.id === playerId)?.research ?? [];

/** Whether one of the owner's markets (or chapels) serves a house at (x, y). */
export function marketInReach(world: World, owner: string, x: number, y: number, service: Service = 'market'): boolean {
  const reach = reachOf(service, researchOf(world, owner));
  return world.buildings.some((b) => b.type === service && b.owner === owner && Math.hypot(b.x - x, b.y - y) <= reach);
}

/** What a market at (x, y) would serve: the cells of its reach and the owner's houses in it. */
export function marketReach(world: World, owner: string, x: number, y: number, service: Service = 'market'): { cells: number[]; houses: House[] } {
  const cells: number[] = [];
  const reach = reachOf(service, researchOf(world, owner));
  const r = Math.floor(reach);
  for (let cy = y - r; cy <= y + r + 1; cy++) {
    for (let cx = x - r; cx <= x + r + 1; cx++) {
      if (cx >= 0 && cy >= 0 && cx < world.width && cy < world.height && Math.hypot(cx - x - 0.5, cy - y - 0.5) <= reach) cells.push(cy * world.width + cx);
    }
  }
  const houses = world.buildings.filter((b): b is House => b.type === 'house' && b.owner === owner && Math.hypot(b.x - x, b.y - y) <= reach);
  return { cells, houses };
}

/**
 * Checks the needs of a fed house level by level (HOUSE_NEEDS) and uses up the goods of every
 * level that is met in full. Returns the highest level met; notes what the next one lacks.
 */
function meetNeeds(world: World, player: Player, house: House, bothKinds: boolean): number {
  let met = Math.min(house.level, 2);
  delete house.missing;
  for (let level = 3; level <= house.level; level++) {
    const need = HOUSE_NEEDS[level];
    if (need) {
      const missing: string[] = [];
      if (need.bothFoods && !bothKinds) missing.push('fish and bread');
      if (need.market && !marketInReach(world, house.owner, house.x, house.y)) missing.push('market');
      if (need.chapel && !marketInReach(world, house.owner, house.x, house.y, 'chapel')) missing.push('chapel');
      const take: [Resource, number, number][] = [];
      for (const [resource, rate] of Object.entries(need.goods) as [Resource, number][]) {
        const due = house.residents * rate + (house.goodsOwed?.[resource] ?? 0);
        const whole = Math.floor(due);
        // Some in store, even when this meal's share is still below one unit.
        if (player.stock[resource] < Math.max(whole, 1)) missing.push(resource);
        else take.push([resource, whole, due - whole]);
      }
      if (missing.length) {
        house.missing = missing;
        break;
      }
      for (const [resource, whole, rest] of take) {
        player.stock[resource] -= whole;
        (house.goodsOwed ??= {})[resource] = rest;
      }
    }
    met = level;
  }
  house.needsMet = met;
  return met;
}

/**
 * Every interval each resident eats FOOD_PER_RESIDENT (fish and bread split
 * evenly, an odd unit alternating between them; fractions are carried to the
 * next meal). Then the needs of the house's level are checked (meetNeeds): the
 * house pays the tax of the highest level met (1.5x with both foods up to level
 * 2) and gains a resident up to its capacity only when all its needs are met.
 * If there is not enough food for the meal, nothing is eaten, no money is paid
 * and nobody moves in.
 */
function feedHouse(world: World, player: Player, house: House): void {
  const n = house.residents;
  const { fish, bread } = player.stock;
  const due = n * FOOD_PER_RESIDENT + (house.foodOwed ?? 0);
  const food = Math.floor(due);
  if (fish + bread < food) {
    house.lastMeal = 'hungry';
    return;
  }
  const fishFirst = house.fishNext !== false;
  const fishWanted = fishFirst ? Math.ceil(food / 2) : Math.floor(food / 2);
  let fishEaten = Math.min(fish, fishWanted);
  let breadEaten = food - fishEaten;
  if (breadEaten > bread) {
    breadEaten = bread;
    fishEaten = food - bread;
  }
  player.stock.fish -= fishEaten;
  player.stock.bread -= breadEaten;
  house.foodOwed = due - food;
  if (food % 2 === 1) house.fishNext = !fishFirst;
  // Both kinds: the house got its even share of each (with one unit or none, both had to be in store).
  const bothKinds = fish > 0 && bread > 0 && fishEaten === fishWanted;
  house.lastMeal = bothKinds ? 'both-kinds' : 'one-kind';
  const met = meetNeeds(world, player, house, bothKinds);
  player.stock.money += n * houseTax(met, bothKinds);
  if (met >= house.level && n < houseCapacity(house.level)) house.residents++;
}

/** Money per resident per meal for a house whose needs are met up to this level. */
export function houseTax(met: number, bothKinds: boolean): number {
  return (TAX_PER_RESIDENT[met] ?? 0) * (met <= 2 && bothKinds ? BOTH_FOODS_MULTIPLIER : 1);
}

function runHouse(world: World, player: Player, house: House, dt: number): void {
  house.timerMs += dt;
  while (house.timerMs >= HOUSE_INTERVAL_MS) {
    house.timerMs -= HOUSE_INTERVAL_MS;
    feedHouse(world, player, house);
  }
}

/**
 * Every UPKEEP_INTERVAL_MS each building costs its owner upkeep, in the order they were built.
 * A building the owner cannot pay for is unpaid until the next time; producers stand still
 * meanwhile. Paused producers cost nothing.
 */
function payUpkeep(world: World, players: Map<string, Player>): void {
  const share = UPKEEP_INTERVAL_MS / 60_000;
  for (const b of world.buildings) {
    const player = players.get(b.owner);
    if (!player) continue;
    const cost = isProducer(b) && b.paused ? 0 : upkeepFor(player.research, b.type, b.level) * share;
    if (player.stock.money >= cost) {
      player.stock.money -= cost;
      delete b.unpaid;
    } else {
      b.unpaid = true;
    }
  }
}

/** Forest cells in reach of a woodcutter whose owner researched forestry (#62). */
function forestryCells(world: World, players: Map<string, Player>): Set<number> {
  const cells = new Set<number>();
  for (const b of world.buildings) {
    if (b.type !== 'woodcutter' || !players.get(b.owner)?.research.includes('forestry')) continue;
    for (const { cell } of workArea(world, b)) if (world.forest[cell]) cells.add(cell);
  }
  return cells;
}

/** Advances the simulation by `dt` milliseconds of game time. */
export function advance(world: World, dt: number): void {
  world.time += dt;
  const players = new Map(world.players.map((p) => [p.id, p]));
  growForest(world, dt, forestryCells(world, players), FORESTRY_FACTOR);
  // Feeding the residents comes first.
  for (const b of world.buildings) {
    const player = players.get(b.owner);
    if (player && b.type === 'house') runHouse(world, player, b, dt);
  }
  world.upkeepMs = (world.upkeepMs ?? 0) + dt;
  while (world.upkeepMs >= UPKEEP_INTERVAL_MS) {
    world.upkeepMs -= UPKEEP_INTERVAL_MS;
    payUpkeep(world, players);
  }
  // Workshops with priority go first; the others take turns, a different one first every second.
  const producers = world.buildings.filter(isProducer);
  const first = producers.filter((p) => p.priority);
  const rest = producers.filter((p) => !p.priority);
  const turn = rest.length ? Math.floor(world.time / 1000) % rest.length : 0;
  const meadow = producers.some((p) => usesMeadow(p.type)) ? meadowShares(world) : new Map<number, number>();
  for (const p of [...first, ...rest.slice(turn), ...rest.slice(0, turn)]) {
    const player = players.get(p.owner);
    if (player) runProducer(world, player, p, dt, meadow);
  }
  for (const player of world.players) runTrader(world, player, dt);
  for (const player of world.players) {
    if (!player.libraryOpen && population(world, player.id) >= LIBRARY_RESIDENTS) player.libraryOpen = true;
  }
  checkVictory(world);
}
