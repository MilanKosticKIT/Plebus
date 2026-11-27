import {
  BOTH_FOODS_MULTIPLIER,
  FOOTPRINT,
  HOUSE_INTERVAL_MS,
  MAX_LEVEL,
  MONEY_PER_RESIDENT,
  PRODUCES,
  MAP_SIZES,
  REQUIRED_NEIGHBOR,
  START_AMOUNTS,
  costFor,
  houseCapacity,
  productionMs,
  startStock,
  warehouseCapacity,
} from './config.ts';
import { generateMap } from './mapgen.ts';
import { isWaterTerrain } from './types.ts';
import type {
  Building,
  BuildingType,
  Cost,
  GameSettings,
  House,
  Player,
  Producer,
  Resource,
  Result,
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
  const player: Player = { id, name, color, stock: startStock(world.settings.start) };
  world.players.push(player);
  return player;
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

/** Checks the map only (terrain, neighbours, overlap), not costs or ownership. */
export function checkPlacement(world: World, type: BuildingType, x: number, y: number): Result {
  for (let dy = 0; dy < FOOTPRINT; dy++) {
    for (let dx = 0; dx < FOOTPRINT; dx++) {
      const terrain = terrainAt(world, x + dx, y + dy);
      if (terrain === undefined) return fail('Outside the map');
      if (terrain !== 'grass' && terrain !== 'forest') return fail('Buildings need grassland or forest');
      if (buildingAt(world, x + dx, y + dy)) return fail('Space is taken');
    }
  }
  const needed = REQUIRED_NEIGHBOR[type];
  if (needed && !edgeNeighbors(x, y).some(([nx, ny]) => {
    const terrain = terrainAt(world, nx, ny);
    return needed === 'water' ? isWaterTerrain(terrain) : terrain === needed;
  })) {
    return fail(needed === 'mountain' ? 'A quarry must touch mountains' : 'A fishery must touch water');
  }
  return OK;
}

function canAfford(player: Player, cost: Cost): boolean {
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
  const placement = checkPlacement(world, type, x, y);
  if (!placement.ok) return placement;
  const cost = costFor(type, 1);
  if (!canAfford(player, cost)) return fail('Not enough resources');
  pay(player, cost);
  const base = { id: world.nextId++, owner: playerId, x, y, level: 1 };
  if (type === 'house') {
    world.buildings.push({ ...base, type, residents: 1, timerMs: 0, lastMeal: 'none' });
  } else if (type === 'warehouse') {
    world.buildings.push({ ...base, type });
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
  if (building.level >= MAX_LEVEL) return fail('Already at the highest level');
  const cost = costFor(building.type, building.level + 1);
  if (!canAfford(player, cost)) return fail('Not enough resources');
  pay(player, cost);
  building.level++;
  return OK;
}

export function togglePause(world: World, playerId: string, buildingId: number): Result {
  const building = findOwnBuilding(world, playerId, buildingId);
  if ('ok' in building) return building;
  if (building.type === 'house' || building.type === 'warehouse') return fail('Only producers can be paused');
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
  const duration = productionMs(producer.level);
  const resource = PRODUCES[producer.type];
  const capacity = storageCapacity(world, player.id);
  producer.progressMs += dt;
  while (producer.progressMs >= duration) {
    if (player.stock[resource] >= capacity) {
      producer.blocked = true;
      producer.progressMs = duration;
      return;
    }
    player.stock[resource]++;
    producer.progressMs -= duration;
  }
  producer.blocked = false;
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
    else if (building.type !== 'warehouse') runProducer(world, player, building, dt);
  }
  checkVictory(world);
}
