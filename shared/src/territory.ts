// Territory: a player builds only inside their own area (config: TERRITORY_*). It is a circle
// around the player's first building (Player.home) plus one around every warehouse of theirs.
// Areas of different players may overlap on the map; nobody builds where another player's
// area reaches, so the first to claim a place keeps it.
import { FOOTPRINT, START_MIN_MOUNTAINS, START_MIN_WOOD, SUSTAINABLE_WOOD_LEFT, TERRITORY_START_RADIUS, TERRITORY_WAREHOUSE_RADIUS } from './config.ts';
import { woodAt } from './forest.ts';
import { BUILDING_NAMES } from './names.ts';
import { isWaterTerrain, type Building, type World } from './types.ts';

/** Cells within `radius` of the centre (cx, cy), measured from cell centres. */
function circle(world: World, cx: number, cy: number, radius: number, into: Set<number>): void {
  for (let y = Math.max(0, Math.floor(cy - radius)); y <= Math.min(world.height - 1, Math.ceil(cy + radius)); y++) {
    for (let x = Math.max(0, Math.floor(cx - radius)); x <= Math.min(world.width - 1, Math.ceil(cx + radius)); x++) {
      if (Math.hypot(x + 0.5 - cx, y + 0.5 - cy) <= radius) into.add(y * world.width + x);
    }
  }
}

/** The centre of a building, in cell units. */
export const centreOf = (b: Pick<Building, 'x' | 'y'>) => ({ x: b.x + FOOTPRINT / 2, y: b.y + FOOTPRINT / 2 });

// Territories change only when buildings come or go; placing checks them for every cell the
// pointer touches and the bot for hundreds of spots, so they are kept until then.
const cache = new WeakMap<World, { key: string; areas: Map<string, Set<number>> }>();

/** Every player's territory as a set of cell indices; players without a building have none. */
export function territories(world: World): Map<string, Set<number>> {
  const key = `${world.nextId}:${world.buildings.length}:${world.players.map((p) => `${p.id}@${p.home?.x},${p.home?.y}`).join('|')}`;
  const hit = cache.get(world);
  if (hit && hit.key === key) return hit.areas;
  const areas = new Map<string, Set<number>>();
  for (const player of world.players) {
    if (!player.home) continue;
    const cells = new Set<number>();
    circle(world, player.home.x, player.home.y, TERRITORY_START_RADIUS, cells);
    for (const b of world.buildings) {
      if (b.owner !== player.id || b.type !== 'warehouse') continue;
      const c = centreOf(b);
      circle(world, c.x, c.y, TERRITORY_WAREHOUSE_RADIUS, cells);
    }
    areas.set(player.id, cells);
  }
  cache.set(world, { key, areas });
  return areas;
}

/**
 * Why this player may not build at (x, y) because of territory, or undefined. A player
 * without territory yet (no building) may start anywhere outside the others' areas.
 */
export function territoryLock(world: World, playerId: string, x: number, y: number): string | undefined {
  const areas = territories(world);
  const own = areas.get(playerId);
  for (let dy = 0; dy < FOOTPRINT; dy++) {
    for (let dx = 0; dx < FOOTPRINT; dx++) {
      const cell = (y + dy) * world.width + x + dx;
      for (const [id, cells] of areas) {
        if (id === playerId || !cells.has(cell)) continue;
        const other = world.players.find((p) => p.id === id);
        return `This land belongs to ${other?.name ?? 'another player'}`;
      }
      if (own && !own.has(cell)) return `Outside your territory. A ${BUILDING_NAMES.warehouse.toLowerCase()} near its edge extends it`;
    }
  }
  return undefined;
}

/** The cells a warehouse at (x, y) would add to the player's territory. */
export function territoryGainCells(world: World, playerId: string, x: number, y: number): number[] {
  const own = territories(world).get(playerId);
  const added = new Set<number>();
  circle(world, x + FOOTPRINT / 2, y + FOOTPRINT / 2, TERRITORY_WAREHOUSE_RADIUS, added);
  return [...added].filter((cell) => !own?.has(cell));
}

/** How many cells a warehouse at (x, y) would add to the player's territory. */
export const territoryGain = (world: World, playerId: string, x: number, y: number) => territoryGainCells(world, playerId, x, y).length;

/** The cells of the starting territory a main base at (x, y) would have. */
export function startArea(world: World, x: number, y: number): number[] {
  const cells = new Set<number>();
  circle(world, x + FOOTPRINT / 2, y + FOOTPRINT / 2, TERRITORY_START_RADIUS, cells);
  return [...cells];
}

export interface StartCheck {
  /** Wood the starting territory holds to fell, leaving the sustainable rest. */
  wood: number;
  mountains: number;
  water: number;
  /** Why the main base cannot start here, or undefined. */
  error?: string;
}

/** What the starting territory of a main base at (x, y) holds, and whether that is enough. */
export function startCheck(world: World, x: number, y: number): StartCheck {
  let wood = 0;
  let mountains = 0;
  let water = 0;
  for (const cell of startArea(world, x, y)) {
    wood += Math.max(0, woodAt(world, cell) - SUSTAINABLE_WOOD_LEFT);
    if (world.tiles[cell] === 'mountain') mountains++;
    if (isWaterTerrain(world.tiles[cell])) water++;
  }
  const missing = [wood < START_MIN_WOOD && 'forest', mountains < START_MIN_MOUNTAINS && 'mountains'].filter(Boolean);
  return { wood, mountains, water, error: missing.length ? `The main base needs ${missing.join(' and ')} in its area` : undefined };
}

/**
 * A good place for a player's main base: enough forest and mountains, some water and much
 * buildable land in the starting territory, outside every other player's area and as far from
 * it as possible. `fits` checks the map (terrain, overlap); returns undefined if nothing fits.
 */
export function suggestStart(world: World, playerId: string, fits: (x: number, y: number) => boolean): { x: number; y: number } | undefined {
  const others = [...territories(world)].filter(([id]) => id !== playerId).flatMap(([, cells]) => [...cells]);
  const taken = new Set(others);
  let best: { x: number; y: number } | undefined;
  let bestScore = -Infinity;
  for (let y = 2; y < world.height - FOOTPRINT - 2; y += 2) {
    for (let x = 2; x < world.width - FOOTPRINT - 2; x += 2) {
      if (!fits(x, y) || territoryLock(world, playerId, x, y)) continue;
      const area = startArea(world, x, y);
      if (area.some((cell) => taken.has(cell))) continue;
      const check = startCheck(world, x, y);
      if (check.error) continue;
      const land = area.filter((cell) => world.tiles[cell] === 'grass').length;
      const score = Math.min(check.wood, 400) / 4 + Math.min(check.mountains, 25) * 2 + (check.water > 0 ? 40 : 0) + Math.min(check.water, 30) + land / 2;
      if (score > bestScore) {
        bestScore = score;
        best = { x, y };
      }
    }
  }
  return best;
}
