// The NPC village (#24): a few real buildings (houses, a market, a farm, a fishery when it lies
// by the water) in a neutral colour, owned by nobody who plays (VILLAGE_ID). It does not grow
// and does not produce; its area belongs to it, so nobody builds there. Every map puts it
// elsewhere (the seed decides), sometimes by the water. Its trader and quests come with #24/#25.
import { FOOTPRINT, VILLAGE_ID, VILLAGE_RADIUS } from './config.ts';
import { clearForest } from './forest.ts';
import { rng } from './mapgen.ts';
import { checkPlacement } from './rules.ts';
import { territories } from './territory.ts';
import type { Building, BuildingType, World } from './types.ts';

export const VILLAGE_COLOR = '#c9b48a';
export const VILLAGE_NAMES: readonly string[] = ['Lindenau', 'Birkenfeld', 'Eichstetten', 'Mühlbach', 'Rosenthal', 'Steinach', 'Wiesental', 'Hollerbach'];
/** Residents of each village house (it does not grow). */
export const VILLAGE_HOUSE_RESIDENTS = 8;
/** Level of the village's buildings. */
export const VILLAGE_LEVEL = 2;

/** Spots for houses around the market, two cells apart from it. */
const HOUSE_SPOTS: [number, number][] = [
  [-3, -3], [3, -3], [-3, 3], [3, 3], [0, -3], [0, 3], [-3, 0], [3, 0],
];

interface Plan {
  type: BuildingType;
  x: number;
  y: number;
}

/** Every 2×2 spot within `r` cells of (x, y), nearest first. */
function spotsNear(x: number, y: number, r: number): [number, number][] {
  const spots: [number, number][] = [];
  for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) spots.push([x + dx, y + dy]);
  return spots.sort((a, b) => Math.hypot(a[0] - x, a[1] - y) - Math.hypot(b[0] - x, b[1] - y));
}

/** A spot that fits the map, keeps clear of the plans so far and of other areas. */
function fits(world: World, plans: Plan[], taken: Set<number>, type: BuildingType, x: number, y: number): boolean {
  if (!checkPlacement(world, type, x, y).ok) return false;
  for (let dy = 0; dy < FOOTPRINT; dy++) for (let dx = 0; dx < FOOTPRINT; dx++) if (taken.has((y + dy) * world.width + x + dx)) return false;
  // One free cell between buildings, so the village does not look like a block.
  return plans.every((p) => Math.abs(p.x - x) >= FOOTPRINT + 1 || Math.abs(p.y - y) >= FOOTPRINT + 1);
}

/** The village's buildings around a market at (x, y), or undefined if too few fit. */
function planAt(world: World, taken: Set<number>, x: number, y: number, byWater: boolean): Plan[] | undefined {
  const plans: Plan[] = [];
  if (!fits(world, plans, taken, 'market', x, y)) return undefined;
  plans.push({ type: 'market', x, y });
  if (byWater) {
    const spot = spotsNear(x, y, 6).find(([sx, sy]) => fits(world, plans, taken, 'fishery', sx, sy));
    if (!spot) return undefined;
    plans.push({ type: 'fishery', x: spot[0], y: spot[1] });
  }
  for (const [dx, dy] of HOUSE_SPOTS) {
    if (plans.filter((p) => p.type === 'house').length >= 4) break;
    if (fits(world, plans, taken, 'house', x + dx, y + dy)) plans.push({ type: 'house', x: x + dx, y: y + dy });
  }
  if (plans.filter((p) => p.type === 'house').length < 3) return undefined;
  const farm = spotsNear(x, y, 6).find(([sx, sy]) => fits(world, plans, taken, 'farm', sx, sy));
  if (!farm) return undefined;
  plans.push({ type: 'farm', x: farm[0], y: farm[1] });
  return plans;
}

/**
 * Puts the village on the map, at a place the seed picks: by the water on about half of the
 * maps that have some. Keeps out of every player's area (for saves from before the village).
 * Sets world.village to null when nothing fits, so it is not tried again.
 */
export function placeVillage(world: World): void {
  if (world.village !== undefined) return;
  const random = rng(world.settings.seed ^ 0x51ab1e);
  const taken = new Set<number>();
  for (const cells of territories(world).values()) for (const cell of cells) taken.add(cell);
  const margin = VILLAGE_RADIUS + 1;
  const candidates: [number, number][] = [];
  for (let y = margin; y < world.height - margin - FOOTPRINT; y++) {
    for (let x = margin; x < world.width - margin - FOOTPRINT; x++) candidates.push([x, y]);
  }
  for (let i = candidates.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [candidates[i], candidates[j]] = [candidates[j]!, candidates[i]!];
  }
  const wantWater = random() < 0.5;
  for (const byWater of wantWater ? [true, false] : [false, true]) {
    for (const [x, y] of candidates) {
      const plans = planAt(world, taken, x, y, byWater);
      if (!plans) continue;
      for (const p of plans) addBuilding(world, p);
      world.village = { name: VILLAGE_NAMES[world.settings.seed % VILLAGE_NAMES.length]!, x: x + FOOTPRINT / 2, y: y + FOOTPRINT / 2 };
      return;
    }
  }
  world.village = null;
}

function addBuilding(world: World, plan: Plan): void {
  const base = { id: world.nextId++, owner: VILLAGE_ID, x: plan.x, y: plan.y, level: VILLAGE_LEVEL };
  let building: Building;
  if (plan.type === 'house') building = { ...base, type: 'house', residents: VILLAGE_HOUSE_RESIDENTS, timerMs: 0, lastMeal: 'both-kinds' };
  else if (plan.type === 'market') building = { ...base, type: 'market' };
  else building = { ...base, type: plan.type as 'farm' | 'fishery', paused: false, progressMs: 0, blocked: false };
  world.buildings.push(building);
  clearForest(world, building);
}

export const isVillage = (b: Pick<Building, 'owner'>) => b.owner === VILLAGE_ID;
