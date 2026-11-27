// Which cells a building takes. Every building is 2 × 2; the harbor market and the caravan
// post also keep a 2 × 2 berth beside them, where the ship or the wagon waits (4 × 2 in all).
import { FOOTPRINT } from './config.ts';
import type { BuildingType, Dir } from './types.ts';

export const DIRS: readonly Dir[] = ['s', 'n', 'e', 'w'];
export const DIR_STEP: Record<Dir, [number, number]> = { n: [0, -1], e: [1, 0], s: [0, 1], w: [-1, 0] };

export const hasBerth = (type: BuildingType) => type === 'harbor' || type === 'caravan';

/** Top-left cell of the berth beside a 2 × 2 building at (x, y) in direction `dir`. */
export function berthOrigin(x: number, y: number, dir: Dir): { x: number; y: number } {
  const [dx, dy] = DIR_STEP[dir];
  return { x: x + dx * FOOTPRINT, y: y + dy * FOOTPRINT };
}

const square = (x: number, y: number): [number, number][] => {
  const cells: [number, number][] = [];
  for (let dy = 0; dy < FOOTPRINT; dy++) for (let dx = 0; dx < FOOTPRINT; dx++) cells.push([x + dx, y + dy]);
  return cells;
};

/** The building's own 2 × 2 cells. */
export const buildingCells = (b: { x: number; y: number }) => square(b.x, b.y);

/** The berth's cells, for a harbor market or caravan post. */
export function berthCells(b: { x: number; y: number; type: BuildingType; dir?: Dir }): [number, number][] {
  if (!hasBerth(b.type) || !b.dir) return [];
  const o = berthOrigin(b.x, b.y, b.dir);
  return square(o.x, o.y);
}

/** Every cell the building takes: its own and its berth. */
export const footprintCells = (b: { x: number; y: number; type: BuildingType; dir?: Dir }) => [
  ...buildingCells(b),
  ...berthCells(b),
];
