// Forestry: every forest cell holds wood that woodcutters fell and that grows back.
// The map's forest cells start fully grown; World.forest only stores cells that changed
// (felled, cleared by a building, regrowing, planted), so a save stays small.
import {
  FOOTPRINT,
  FOREST_REGROWTH_MS,
  MEADOW_FULL,
  MEADOW_FULL_ROTATION,
  FOREST_WOOD,
  SUSTAINABLE_WOOD_LEFT,
  WOODCUTTER_RANGE,
  YOUNG_FOREST_WOOD,
} from './config.ts';
import { footprintCells } from './footprint.ts';
import type { Building, BuildingType, Producer, TechId, Terrain, World } from './types.ts';

/** Grass and forest can be walked across and planted; water and mountains cannot. */
const isLand = (t: Terrain | undefined) => t === 'grass' || t === 'forest';

export function woodAt(world: World, cell: number): number {
  const entry = world.forest[cell];
  if (entry) return entry.wood;
  return world.tiles[cell] === 'forest' ? FOREST_WOOD : 0;
}

export const isPlanting = (world: World, cell: number) => world.forest[cell]?.plantMs !== undefined;

/** Cells under buildings and their berths. */
function coveredCells(world: World): Set<number> {
  const covered = new Set<number>();
  for (const b of world.buildings) for (const [x, y] of footprintCells(b)) covered.add(y * world.width + x);
  return covered;
}

export interface AreaCell {
  cell: number;
  /** Steps across cell edges from the footprint (1 or 2). */
  dist: number;
}

/**
 * The cells a woodcutter works on: free land cells (no building on them) up to
 * WOODCUTTER_RANGE steps from its footprint. Water and mountains block the way.
 */
export function workArea(world: World, b: Building): AreaCell[] {
  const { width, height, tiles } = world;
  const dist = new Map<number, number>();
  const queue: number[] = [];
  for (let dy = 0; dy < FOOTPRINT; dy++) {
    for (let dx = 0; dx < FOOTPRINT; dx++) {
      const cell = (b.y + dy) * width + b.x + dx;
      dist.set(cell, 0);
      queue.push(cell);
    }
  }
  while (queue.length) {
    const cell = queue.shift()!;
    const d = dist.get(cell)!;
    if (d >= WOODCUTTER_RANGE) continue;
    const x = cell % width;
    const y = Math.floor(cell / width);
    for (const [nx, ny] of [[x - 1, y], [x + 1, y], [x, y - 1], [x, y + 1]] as const) {
      if (nx < 0 || ny < 0 || nx >= width || ny >= height) continue;
      const next = ny * width + nx;
      if (dist.has(next) || !isLand(tiles[next])) continue;
      dist.set(next, d + 1);
      queue.push(next);
    }
  }
  const covered = coveredCells(world);
  return [...dist]
    .filter(([cell, d]) => d > 0 && !covered.has(cell))
    .map(([cell, d]) => ({ cell, dist: d }));
}

/** The cell the woodcutter fells next: nearest first, then the one with more wood. */
export function nextTree(world: World, woodcutter: Producer): number | undefined {
  const keep = woodcutter.fullCut ? 0 : SUSTAINABLE_WOOD_LEFT;
  let best: { cell: number; dist: number; wood: number } | undefined;
  for (const { cell, dist } of workArea(world, woodcutter)) {
    if (isPlanting(world, cell)) continue;
    const wood = woodAt(world, cell);
    if (wood <= keep) continue;
    if (!best || dist < best.dist || (dist === best.dist && (wood > best.wood || (wood === best.wood && cell < best.cell)))) {
      best = { cell, dist, wood };
    }
  }
  return best?.cell;
}

/** Wood the woodcutter may still fell in its area, in its current mode. */
export function reachableWood(world: World, woodcutter: Producer): number {
  const keep = woodcutter.fullCut ? 0 : SUSTAINABLE_WOOD_LEFT;
  return workArea(world, woodcutter).reduce((sum, { cell }) => sum + Math.max(0, woodAt(world, cell) - keep), 0);
}

/**
 * Cells in the woodcutter's area that grow back on their own (1 to 7 wood, or planted): each
 * brings 1 wood per FOREST_REGROWTH_MS. A woodcutter that fells faster than this has thinned its
 * forest to the limit and waits for regrowth, though the cells still show trees.
 */
export function regrowingCells(world: World, woodcutter: Producer): number {
  return workArea(world, woodcutter).filter(({ cell }) => {
    const wood = woodAt(world, cell);
    return isPlanting(world, cell) || (wood >= 1 && wood < FOREST_WOOD);
  }).length;
}

/**
 * What a woodcutter at (x, y) would reach, before it is built: its cells, the wood it could
 * fell there in sustainable mode, and how much of that the player's other woodcutters
 * already reach (they share those trees).
 */
export function woodcutterForecast(world: World, playerId: string, x: number, y: number): { cells: number[]; wood: number; shared: number } {
  const area = workArea(world, { x, y } as Building);
  const others = new Set(
    world.buildings
      .filter((b) => b.type === 'woodcutter' && b.owner === playerId)
      .flatMap((b) => workArea(world, b).map((a) => a.cell)),
  );
  let wood = 0;
  let shared = 0;
  for (const { cell } of area) {
    const fellable = Math.max(0, woodAt(world, cell) - SUSTAINABLE_WOOD_LEFT);
    wood += fellable;
    if (others.has(cell)) shared += fellable;
  }
  return { cells: area.map((a) => a.cell), wood, shared };
}

/** Takes one unit of wood from a cell. Felling does not restart its regrowth time. */
export function fell(world: World, cell: number): void {
  const entry = world.forest[cell];
  if (entry) entry.wood--;
  else world.forest[cell] = { wood: woodAt(world, cell) - 1, growMs: 0 };
}

/** A new building clears the cells under it and its berth: no wood for the store, any planting ends. */
export function clearForest(world: World, b: Building): void {
  for (const [x, y] of footprintCells(b)) {
    const cell = y * world.width + x;
    // A clearing on the map's forest needs an entry; meadow without one is empty already.
    if (world.tiles[cell] === 'forest') world.forest[cell] = { wood: 0, growMs: 0 };
    else delete world.forest[cell];
  }
}

/** Why the cell cannot be planted, or undefined. */
export function plantLock(world: World, cell: number): string | undefined {
  if (!isLand(world.tiles[cell])) return 'Trees need grassland';
  if (coveredCells(world).has(cell)) return 'A building stands there';
  if (isPlanting(world, cell)) return 'Already planted';
  if (woodAt(world, cell) > 0) return 'Forest stands there already';
  return undefined;
}

export function plant(world: World, cell: number, ms: number): void {
  world.forest[cell] = { wood: 0, growMs: 0, plantMs: ms };
}

/** Plantings turn into young forest; forest with 1 to 7 wood gains 1 every FOREST_REGROWTH_MS. */
/**
 * `fast`: cells that grow back FORESTRY_FACTOR times as fast (in reach of a woodcutter whose
 * owner researched forestry, #62); plantings have their own, shorter time already.
 */
export function growForest(world: World, dt: number, fast: ReadonlySet<number> = new Set(), factor = 1): void {
  for (const key in world.forest) {
    const cell = Number(key);
    const entry = world.forest[cell]!;
    if (entry.plantMs !== undefined) {
      entry.plantMs -= dt;
      if (entry.plantMs <= 0) world.forest[cell] = { wood: YOUNG_FOREST_WOOD, growMs: 0 };
      continue;
    }
    if (entry.wood < 1 || entry.wood >= FOREST_WOOD) continue;
    entry.growMs += fast.has(cell) ? dt * factor : dt;
    while (entry.growMs >= FOREST_REGROWTH_MS && entry.wood < FOREST_WOOD) {
      entry.growMs -= FOREST_REGROWTH_MS;
      entry.wood++;
    }
    if (entry.wood >= FOREST_WOOD) {
      // Grown back: the map's forest needs no entry, a planted one keeps it.
      if (world.tiles[cell] === 'forest') delete world.forest[cell];
      else entry.growMs = 0;
    }
  }
}

// --- Meadow (#42) ------------------------------------------------------------------------

/** Buildings that work the meadow in their reach. */
export const MEADOW_USERS: readonly BuildingType[] = ['orchard', 'sheepfarm'];
export const usesMeadow = (type: BuildingType) => MEADOW_USERS.includes(type);

/** Free meadow: land without wood, nothing planted (cells under buildings are not in a reach). */
const isMeadow = (world: World, cell: number) => isLand(world.tiles[cell]) && woodAt(world, cell) === 0 && !isPlanting(world, cell);

/** The free meadow cells in the reach of a building at its spot. */
export function meadowCells(world: World, b: Pick<Building, 'x' | 'y'>): number[] {
  return workArea(world, b as Building).filter(({ cell }) => isMeadow(world, cell)).map((a) => a.cell);
}

/** How many meadow-using buildings (of any player) reach each cell. */
function meadowUse(world: World, users: readonly Pick<Building, 'x' | 'y'>[]): Map<number, number> {
  const use = new Map<number, number>();
  for (const b of users) for (const cell of meadowCells(world, b)) use.set(cell, (use.get(cell) ?? 0) + 1);
  return use;
}

/**
 * The meadow each orchard and sheep farm works, by building id: its free cells, a cell shared
 * by k of them counting 1/k each.
 */
export function meadowShares(world: World): Map<number, number> {
  const users = world.buildings.filter((b) => usesMeadow(b.type));
  const use = meadowUse(world, users);
  return new Map(users.map((b) => [b.id, meadowCells(world, b).reduce((sum, cell) => sum + 1 / use.get(cell)!, 0)]));
}

/** Meadow cells a player's orchards and sheep farms need for full speed (three-field rotation, #60). */
export const meadowFullFor = (research: readonly TechId[]) => (research.includes('threeFieldRotation') ? MEADOW_FULL_ROTATION : MEADOW_FULL);

/** Production speed for a meadow share: 1 at `full` cells or more, 0 without meadow. */
export const meadowFactor = (meadow: number, full: number = MEADOW_FULL) => Math.min(1, meadow / full);

/**
 * What an orchard or sheep farm at (x, y) would get, before it is built: the free meadow cells
 * in its reach and its share of them once the buildings already there share theirs.
 */
export function meadowForecast(world: World, x: number, y: number): { cells: number[]; meadow: number } {
  const cells = meadowCells(world, { x, y });
  const use = meadowUse(world, world.buildings.filter((b) => usesMeadow(b.type)));
  return { cells, meadow: cells.reduce((sum, cell) => sum + 1 / ((use.get(cell) ?? 0) + 1), 0) };
}
