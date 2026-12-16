// The pure layout of the wild patches (fields.ts), without Pixi: where the patches lie and
// where each clump and animal of a patch cell stands. fields.ts turns it into sprites; the
// iPhone app's core (apple/core) sends it to SpriteKit as plain data.
import type { Terrain } from '../../shared/src/index.ts';

export type PatchKind = 'wheat' | 'flowers' | 'pasture';

export const KINDS: PatchKind[] = ['wheat', 'flowers', 'pasture'];

const TILE = 32;
export const WILD_ATLAS_CELL = 160;
/** The season atlases, in this order; each patch takes one. */
export const SEASONS = ['medieval-wilds', 'medieval-wilds-sunny', 'medieval-wilds-lush', 'medieval-wilds-late-summer'];
export const PLANT_ROWS: Record<PatchKind, number> = { wheat: 0, flowers: 1, pasture: 2 };

/** The animals, from small and common to big and rare; `size` is the drawn size of their cell in px. */
export const SPECIES = [
  { name: 'roe deer', size: 36, weight: 5 },
  { name: 'hare', size: 28, weight: 5 },
  { name: 'fox', size: 32, weight: 3 },
  { name: 'wolf', size: 36, weight: 1 },
  { name: 'brown bear', size: 42, weight: 1 },
  { name: 'red deer', size: 44, weight: 2 },
  { name: 'wild boar', size: 36, weight: 2 },
] as const;
/** The four animals of the main atlas belong to these species (grazing roe, roe buck, hare, fox). */
export const ATLAS_ANIMALS = [0, 0, 1, 2];

/** A stable small number per value, so every cell keeps its own look between redraws. */
export function hash(n: number): number {
  let h = Math.imul(n ^ 0x9e3779b9, 0x85ebca6b);
  h ^= h >>> 13;
  h = Math.imul(h, 0xc2b2ae35);
  return (h ^ (h >>> 16)) >>> 0;
}

/** Whether a patch cell has a wild animal on it: often on pastures, rarely elsewhere. */
export const hasAnimal = (h: number, kind: PatchKind = 'pasture') => h % (kind === 'pasture' ? 6 : 37) === 0;

/** A species by weight, from a hash: roe deer and hares often, bears and wolves seldom. */
export function speciesFor(h: number, kind: PatchKind): number {
  // Away from pastures only the small and shy ones: roe deer, hares, foxes.
  const pool = kind === 'pasture' ? SPECIES.map((_, i) => i) : [0, 1, 2];
  const total = pool.reduce((sum, i) => sum + SPECIES[i]!.weight, 0);
  let pick = h % total;
  for (const i of pool) {
    pick -= SPECIES[i]!.weight;
    if (pick < 0) return i;
  }
  return 0;
}

export type WildItem =
  | { what: 'plant'; season: number; index: number; x: number; y: number; size: number; flipX: boolean }
  | { what: 'animal'; species: number; pose: number; x: number; y: number; size: number; flipX: boolean };

/**
 * What one patch cell shows, top-left corner at (px, py): a clump or two of its kind, an animal
 * now and then. `seasons` is how many season atlases there are, `poses(species)` how many
 * pictures a species has. Positions are the sprites' anchors, (0.5, 152/160) of the picture.
 */
export function wildLayout(
  kind: PatchKind,
  px: number,
  py: number,
  cell: number,
  edge: boolean,
  seasons: number,
  poses: (species: number) => number,
): WildItem[] {
  const items: WildItem[] = [];
  const h = hash(cell);
  // Neighbouring cells share a season, so a patch looks of one piece.
  const season = hash(Math.floor(px / TILE / 10) * 7919 + Math.floor(py / TILE / 10)) % seasons;
  const jitterX = ((h >>> 4) % 9) - 4;
  // Two clumps inside a patch, one at its edge, anywhere in the cell so no rows show; the back
  // one first, so the front one overlaps it.
  const spots = Array.from({ length: edge ? 1 : 2 }, (_, i) => hash(h + i * 101))
    .map((g) => ({ g, fx: 0.1 + ((g >>> 4) % 81) / 100, fy: 0.35 + ((g >>> 11) % 66) / 100 }))
    .sort((a, b) => a.fy - b.fy);
  for (const { g, fx, fy } of spots) {
    const size = (edge ? 32 : 40) + (g % 8);
    items.push({ what: 'plant', season, index: g % 4, x: px + TILE * fx, y: py + TILE * fy, size, flipX: (g >>> 16) % 2 === 0 });
  }
  if (!hasAnimal(h, kind)) return items;
  const species = speciesFor(h >>> 5, kind);
  const count = poses(species);
  if (!count) return items;
  items.push({
    what: 'animal',
    species,
    pose: (h >>> 20) % count,
    x: px + TILE / 2 - jitterX,
    y: py + TILE - 3,
    size: SPECIES[species]!.size,
    flipX: (h >>> 23) % 2 === 0,
  });
  return items;
}

/** One patch per this many meadow cells, roughly. */
const CELLS_PER_PATCH = 160;

/** Scatters patches over the meadow of a map; the same map always gets the same patches. */
export function scatterPatches(width: number, height: number, tiles: Terrain[]): Map<number, PatchKind> {
  const patches = new Map<number, PatchKind>();
  const grass: number[] = [];
  for (let cell = 0; cell < tiles.length; cell++) if (tiles[cell] === 'grass') grass.push(cell);
  if (!grass.length) return patches;
  const seed = hash(width * 7919 + height * 104729 + grass.length);
  const count = Math.max(1, Math.round(grass.length / CELLS_PER_PATCH));
  for (let i = 0; i < count; i++) {
    const h = hash(seed + i * 977);
    const centre = grass[h % grass.length]!;
    const kind = KINDS[(h >>> 8) % KINDS.length]!;
    const cx = centre % width;
    const cy = Math.floor(centre / width);
    // An uneven blob: radius 1.6-3.6 cells, its edge wobbling per cell.
    const radius = 2.4 + ((h >>> 12) % 26) / 10;
    const r = Math.ceil(radius + 1);
    for (let dy = -r; dy <= r; dy++) {
      for (let dx = -r; dx <= r; dx++) {
        const x = cx + dx;
        const y = cy + dy;
        if (x < 0 || y < 0 || x >= width || y >= height) continue;
        const cell = y * width + x;
        if (tiles[cell] !== 'grass' || patches.has(cell)) continue;
        const wobble = ((hash(cell ^ seed) % 100) / 100) * 1.2 - 0.6;
        if (Math.hypot(dx, dy * 1.15) <= radius + wobble) patches.set(cell, kind);
      }
    }
  }
  return patches;
}
