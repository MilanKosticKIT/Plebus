import {
  BOTH_FOODS_MULTIPLIER,
  EMPTY_STOCK,
  FOOTPRINT,
  HARBOR_LEVELS,
  HOUSE_INTERVAL_MS,
  LIBRARY_RESIDENTS,
  MONEY_PER_RESIDENT,
  MAP_SIZES,
  RECIPES,
  REQUIRED_NEIGHBOR,
  START_AMOUNTS,
  TECHS,
  TRADER_AWAY_MS,
  TRADER_DOCKED_MS,
  TRADER_FIRST_VISIT_MS,
  TRADE_GOODS,
  TRADE_LOG_SIZE,
  costFor,
  houseCapacity,
  levelLimit,
  libraryFor,
  maxLevel,
  productionMs,
  startStock,
  techForBuilding,
  techForHarbor,
  warehouseCapacity,
} from './config.ts';
import { generateMap } from './mapgen.ts';
import { RESOURCE_NAMES, TECH_NAMES } from './names.ts';
import { isWaterTerrain } from './types.ts';
import type {
  AutoSell,
  Building,
  BuildingType,
  Cost,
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
  return {
    settings,
    speed: 1,
    width,
    height,
    tiles: generateTiles(settings),
    time: 0,
    nextId: 1,
    players: [],
    buildings: [],
    winner: null,
  };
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
  };
  world.players.push(player);
  return player;
}

/** Fills in what players of older saves lack: the new goods, research and trade settings. */
export function upgradeSavedPlayer(player: Player): Player {
  return {
    ...player,
    stock: { ...EMPTY_STOCK, ...player.stock },
    research: player.research ?? [],
    libraryLevel: player.libraryLevel ?? 0,
    libraryOpen: player.libraryOpen ?? false,
    autoSell: player.autoSell ?? [],
    trades: player.trades ?? [],
  };
}

function logTrade(world: World, player: Player, resource: Resource, amount: number, money: number, auto: boolean): void {
  player.trades.push({ time: world.time, resource, amount, money, auto });
  if (player.trades.length > TRADE_LOG_SIZE) player.trades.splice(0, player.trades.length - TRADE_LOG_SIZE);
}

export function terrainAt(world: World, x: number, y: number): Terrain | undefined {
  if (x < 0 || y < 0 || x >= world.width || y >= world.height) return undefined;
  return world.tiles[y * world.width + x];
}

export function buildingAt(world: World, x: number, y: number): Building | undefined {
  return world.buildings.find((b) => x >= b.x && x < b.x + FOOTPRINT && y >= b.y && y < b.y + FOOTPRINT);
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
  mine: 'An iron mine must touch mountains',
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

/** The footprint's two halves: [land cells, water cells] for each way a harbor can face the water. */
const HARBOR_SIDES: [number, number][][][] = [
  [[[0, 0], [1, 0]], [[0, 1], [1, 1]]], // water to the south
  [[[0, 1], [1, 1]], [[0, 0], [1, 0]]], // water to the north
  [[[0, 0], [0, 1]], [[1, 0], [1, 1]]], // water to the east
  [[[1, 0], [1, 1]], [[0, 0], [0, 1]]], // water to the west
];

/** A harbor stands on two beach cells and the two shallow water cells in front of them. */
function checkHarborPlacement(world: World, x: number, y: number): Result {
  const isLand = (t: Terrain | undefined) => t === 'grass' || t === 'forest';
  let shore = false;
  for (const [land, water] of HARBOR_SIDES) {
    if (!land!.every(([dx, dy]) => isLand(terrainAt(world, x + dx, y + dy)))) continue;
    if (!water!.every(([dx, dy]) => terrainAt(world, x + dx, y + dy) === 'shallow')) continue;
    shore = true;
    const [dx, dy] = water![0]!;
    if (openSea(world)[(y + dy) * world.width + x + dx]) return OK;
  }
  return fail(shore ? 'This water does not reach the open sea' : 'A harbor needs two shore cells and the shallow water in front');
}

/** Checks the map only (terrain, neighbours, overlap), not costs, unlocks or ownership. */
export function checkPlacement(world: World, type: BuildingType, x: number, y: number): Result {
  for (let dy = 0; dy < FOOTPRINT; dy++) {
    for (let dx = 0; dx < FOOTPRINT; dx++) {
      const terrain = terrainAt(world, x + dx, y + dy);
      if (terrain === undefined) return fail('Outside the map');
      if (buildingAt(world, x + dx, y + dy)) return fail('Space is taken');
      if (type !== 'harbor' && terrain !== 'grass' && terrain !== 'forest') return fail('Buildings need grassland or forest');
    }
  }
  if (type === 'harbor') return checkHarborPlacement(world, x, y);
  const needed = REQUIRED_NEIGHBOR[type];
  if (needed && !edgeNeighbors(x, y).some(([nx, ny]) => {
    const terrain = terrainAt(world, nx, ny);
    return needed === 'water' ? isWaterTerrain(terrain) : terrain === needed;
  })) {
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

/** Why this player cannot build this type yet (research, residents, one per player), or undefined. */
export function buildLock(world: World, player: Player, type: BuildingType): string | undefined {
  if (type === 'library') {
    if (!player.libraryOpen && population(world, player.id) < LIBRARY_RESIDENTS) return `Needs ${LIBRARY_RESIDENTS} residents`;
    if (libraryOf(world, player.id)) return 'You already have a library';
    return undefined;
  }
  const tech = techForBuilding(type);
  if (tech && !player.research.includes(tech)) return `Research ${TECH_NAMES[tech]} in the library`;
  if (type === 'harbor' && harborOf(world, player.id)) return 'You already have a harbor market';
  return undefined;
}

/** Why this building cannot go up a level, or undefined. Costs are not checked here. */
export function upgradeLock(player: Player, building: Building): string | undefined {
  const next = building.level + 1;
  if (building.level >= maxLevel(building.type)) return 'Already at the highest level';
  if (building.type === 'library') return undefined;
  if (building.type === 'harbor') {
    const tech = techForHarbor(next);
    return player.research.includes(tech) ? undefined : `Research ${TECH_NAMES[tech]} in the library`;
  }
  return next > levelLimit(player.libraryLevel) ? `Needs library level ${libraryFor(next)}` : undefined;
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
  const placement = checkPlacement(world, type, x, y);
  if (!placement.ok) return placement;
  const cost = costFor(type, 1);
  if (!canAfford(player, cost)) return fail('Not enough resources');
  pay(player, cost);
  const base = { id: world.nextId++, owner: playerId, x, y, level: 1 };
  if (type === 'house') {
    world.buildings.push({ ...base, type, residents: 1, timerMs: 0, lastMeal: 'none' });
  } else if (type === 'warehouse' || type === 'library') {
    world.buildings.push({ ...base, type });
    if (type === 'library') player.libraryLevel = Math.max(player.libraryLevel, 1);
  } else if (type === 'harbor') {
    const trader = { docked: false, timerMs: TRADER_FIRST_VISIT_MS, stock: {}, budget: 0 };
    world.buildings.push({ ...base, type, trader });
  } else {
    world.buildings.push({ ...base, type, paused: false, progressMs: 0, blocked: false });
  }
  return OK;
}

export function upgrade(world: World, playerId: string, buildingId: number): Result {
  const player = findPlayer(world, playerId);
  if (!player) return fail('Unknown player');
  const building = findOwnBuilding(world, playerId, buildingId);
  if ('ok' in building) return building;
  const lock = upgradeLock(player, building);
  if (lock) return fail(lock);
  const cost = costFor(building.type, building.level + 1);
  if (!canAfford(player, cost)) return fail('Not enough resources');
  pay(player, cost);
  building.level++;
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

/** Buys from (amount > 0) or sells to (amount < 0) the trader at the player's harbor. */
export function trade(world: World, playerId: string, resource: Resource, amount: number): Result {
  const player = findPlayer(world, playerId);
  if (!player) return fail('Unknown player');
  const harbor = harborOf(world, playerId);
  if (!harbor) return fail('Build a harbor market first');
  const { trader } = harbor;
  if (!trader.docked) return fail('The trader is not in port');
  const good = TRADE_GOODS[resource];
  if (!good || good.harbor > harbor.level) return fail(`The trader does not deal in ${RESOURCE_NAMES[resource].toLowerCase()} here`);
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
  if (building.type === 'warehouse') {
    const remaining = storageCapacity(world, playerId) - warehouseCapacity(building.level);
    const overflow = Object.entries(player.stock).some(([r, n]) => r !== 'money' && n > remaining);
    if (overflow) return fail('Your stock would not fit into the remaining storage');
  }
  world.buildings = world.buildings.filter((b) => b !== building);
  return OK;
}

function runProducer(world: World, player: Player, producer: Producer, dt: number): void {
  if (producer.paused) return;
  const recipe = RECIPES[producer.type];
  const duration = productionMs(producer.type, producer.level);
  const capacity = storageCapacity(world, player.id);
  producer.progressMs += dt;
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
    pay(player, recipe.inputs);
    player.stock[recipe.output] += recipe.amount;
    producer.progressMs -= duration;
  }
  producer.blocked = false;
  producer.starved = false;
}

/** Sells the player's surplus by the auto-sell rules, in their order, within the trader's budget. */
function autoSell(world: World, player: Player, harbor: Harbor): void {
  const { trader } = harbor;
  for (const rule of player.autoSell) {
    const good = TRADE_GOODS[rule.resource];
    if (!good || good.harbor > harbor.level) continue;
    let n = player.stock[rule.resource] - rule.keep;
    if (rule.max > 0) n = Math.min(n, rule.max);
    n = Math.min(n, Math.floor(trader.budget / good.sell));
    if (n <= 0) continue;
    player.stock[rule.resource] -= n;
    player.stock.money += n * good.sell;
    trader.budget -= n * good.sell;
    logTrade(world, player, rule.resource, -n, n * good.sell, true);
  }
}

/** The trader arrives with the supply and budget of the harbor's current level. */
function traderArrives(world: World, player: Player, harbor: Harbor): void {
  const level = HARBOR_LEVELS[harbor.level]!;
  const stock: Partial<Record<Resource, number>> = {};
  for (const [r, good] of Object.entries(TRADE_GOODS) as [Resource, (typeof TRADE_GOODS)[Resource] & {}][]) {
    if (good.harbor <= harbor.level) stock[r] = good.supply + level.extraSupply;
  }
  harbor.trader = { docked: true, timerMs: harbor.trader.timerMs + TRADER_DOCKED_MS, stock, budget: level.budget };
  autoSell(world, player, harbor);
}

function runHarbor(world: World, player: Player, harbor: Harbor, dt: number): void {
  const { trader } = harbor;
  trader.timerMs -= dt;
  while (harbor.trader.timerMs <= 0) {
    if (harbor.trader.docked) {
      harbor.trader = { docked: false, timerMs: harbor.trader.timerMs + TRADER_AWAY_MS, stock: {}, budget: 0 };
    } else {
      traderArrives(world, player, harbor);
    }
  }
}

/**
 * Every interval each resident eats 1 food (fish or bread, split evenly when
 * possible) and pays money; with both kinds the house pays 1.5x. A fed house
 * gains a resident up to its capacity. If there is not enough food for all
 * residents, nothing is eaten, no money is paid and nobody moves in.
 */
function feedHouse(player: Player, house: House): void {
  const n = house.residents;
  const { fish, bread } = player.stock;
  if (fish + bread < n) {
    house.lastMeal = 'hungry';
    return;
  }
  let fishEaten = Math.min(fish, Math.ceil(n / 2));
  let breadEaten = n - fishEaten;
  if (breadEaten > bread) {
    breadEaten = bread;
    fishEaten = n - bread;
  }
  player.stock.fish -= fishEaten;
  player.stock.bread -= breadEaten;
  const bothKinds = fishEaten > 0 && breadEaten > 0;
  house.lastMeal = bothKinds ? 'both-kinds' : 'one-kind';
  player.stock.money += n * MONEY_PER_RESIDENT * (bothKinds ? BOTH_FOODS_MULTIPLIER : 1);
  if (n < houseCapacity(house.level)) house.residents++;
}

function runHouse(player: Player, house: House, dt: number): void {
  house.timerMs += dt;
  while (house.timerMs >= HOUSE_INTERVAL_MS) {
    house.timerMs -= HOUSE_INTERVAL_MS;
    feedHouse(player, house);
  }
}

/** Advances the simulation by `dt` milliseconds of game time. */
export function advance(world: World, dt: number): void {
  world.time += dt;
  for (const building of world.buildings) {
    const player = findPlayer(world, building.owner);
    if (!player) continue;
    if (building.type === 'house') runHouse(player, building, dt);
    else if (building.type === 'harbor') runHarbor(world, player, building, dt);
    else if (isProducer(building)) runProducer(world, player, building, dt);
  }
  for (const player of world.players) {
    if (!player.libraryOpen && population(world, player.id) >= LIBRARY_RESIDENTS) player.libraryOpen = true;
  }
  checkVictory(world);
}
