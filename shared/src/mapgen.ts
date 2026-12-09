import { ORE_PER_VEIN, ORE_SPACING, ORE_VEINS_MIN, ORE_VEINS_PER_1000_CELLS } from './config.ts';
import type { MapType, Terrain } from './types.ts';

/** Small deterministic PRNG (mulberry32). */
export function rng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Value noise on a grid of `cell` size, smoothly interpolated, in [0, 1). */
function valueNoise(width: number, height: number, cell: number, random: () => number): number[] {
  const gw = Math.ceil(width / cell) + 2;
  const gh = Math.ceil(height / cell) + 2;
  const grid = Array.from({ length: gw * gh }, random);
  const at = (gx: number, gy: number) => grid[gy * gw + gx] ?? 0;
  const smooth = (t: number) => t * t * (3 - 2 * t);
  const out: number[] = [];
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const fx = x / cell;
      const fy = y / cell;
      const gx = Math.floor(fx);
      const gy = Math.floor(fy);
      const tx = smooth(fx - gx);
      const ty = smooth(fy - gy);
      const top = at(gx, gy) * (1 - tx) + at(gx + 1, gy) * tx;
      const bottom = at(gx, gy + 1) * (1 - tx) + at(gx + 1, gy + 1) * tx;
      out.push(top * (1 - ty) + bottom * ty);
    }
  }
  return out;
}

function fractalNoise(width: number, height: number, baseCell: number, random: () => number): number[] {
  const octaves = [
    { cell: baseCell, weight: 0.6 },
    { cell: baseCell / 2, weight: 0.27 },
    { cell: baseCell / 4, weight: 0.13 },
  ];
  const layers = octaves.map((o) => valueNoise(width, height, o.cell, random));
  return layers[0]!.map((_, i) => octaves.reduce((sum, o, k) => sum + o.weight * layers[k]![i]!, 0));
}

/** Water level per map type: everything lower than this is water. */
const WATER_LEVEL: Record<MapType, number> = { island: 0.3, coast: 0.3, lakes: 0.36, land: 0.23 };

/**
 * How much the terrain sinks towards the map edges (0 = not at all, 1 = at the edge).
 * island: all edges; coast: one side, chosen by the seed; lakes and land: none.
 */
function edgeFalloff(type: MapType, x: number, y: number, width: number, height: number, side: number): number {
  const dx = Math.abs(x - (width - 1) / 2) / (width / 2);
  const dy = Math.abs(y - (height - 1) / 2) / (height / 2);
  if (type === 'island') return Math.max(dx, dy) ** 4 * 0.5;
  if (type !== 'coast') return 0;
  // Distance from the chosen side: 0 at that edge, 1 at the opposite edge.
  const d = [y / height, 1 - x / width, 1 - y / height, x / width][side]!;
  return Math.max(0, 1 - d * 2.2) ** 2 * 0.8;
}

/**
 * Generates the terrain for a map type: grassland with forests and mountain ranges and,
 * depending on the type, ocean around it, a coast on one side, lakes or small ponds.
 * The same arguments always give the same map.
 */
export function generateMap(width: number, height: number, seed: number, type: MapType): Terrain[] {
  const random = rng(seed);
  // Bigger maps get bigger landforms instead of only more small ones.
  const scale = Math.sqrt(width / 64);
  const elevation = fractalNoise(width, height, 12 * scale, random);
  const ridges = fractalNoise(width, height, 10 * scale, random);
  const side = Math.floor(random() * 4);
  // Sample after the coast direction so existing seeds keep their water and mountains.
  const woodland = fractalNoise(width, height, 8 * scale, random);
  const water = WATER_LEVEL[type];
  const tiles: Terrain[] = [];
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const i = y * width + x;
      const e = elevation[i]! - edgeFalloff(type, x, y, width, height, side);
      const ridge = 1 - Math.abs(ridges[i]! * 2 - 1);
      if (e < water) tiles.push('ocean');
      else if (ridge > 0.92 && e > Math.max(water + 0.1, 0.42)) tiles.push('mountain');
      else if (woodland[i]! > 0.59) tiles.push('forest');
      else tiles.push('grass');
    }
  }
  // The first water cell along an edge of the coast is shallow, including around lakes and ponds.
  return tiles.map((tile, i) => {
    if (tile !== 'ocean') return tile;
    const x = i % width;
    const touchesLand = (x > 0 && tiles[i - 1] !== 'ocean')
      || (x < width - 1 && tiles[i + 1] !== 'ocean')
      || (i >= width && tiles[i - width] !== 'ocean')
      || (i + width < tiles.length && tiles[i + width] !== 'ocean');
    return touchesLand ? 'shallow' : tile;
  });
}

/**
 * Ore veins for a map (#31): mountain cells next to grass or forest, spread apart, with their
 * iron. A separate random stream, so the terrain of a seed stays the same.
 */
export function placeOre(tiles: readonly Terrain[], width: number, height: number, seed: number, type: MapType): Record<number, number> {
  const random = rng(seed ^ 0x0e0e0e0e);
  const land = (t: Terrain | undefined) => t === 'grass' || t === 'forest';
  const candidates: number[] = [];
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      if (tiles[y * width + x] !== 'mountain') continue;
      const next = [x > 0 && tiles[y * width + x - 1], x < width - 1 && tiles[y * width + x + 1], y > 0 && tiles[(y - 1) * width + x], y < height - 1 && tiles[(y + 1) * width + x]];
      if (next.some((t) => t && land(t))) candidates.push(y * width + x);
    }
  }
  // Shuffle, then take cells far enough from the veins taken so far.
  for (let i = candidates.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [candidates[i], candidates[j]] = [candidates[j]!, candidates[i]!];
  }
  const count = Math.max(ORE_VEINS_MIN, Math.round(((ORE_VEINS_PER_1000_CELLS[type] * width * height) / 1000) * (0.8 + 0.4 * random())));
  const ore: Record<number, number> = {};
  const taken: number[] = [];
  for (const cell of candidates) {
    if (taken.length >= count) break;
    const far = taken.every((t) => Math.hypot((t % width) - (cell % width), Math.floor(t / width) - Math.floor(cell / width)) >= ORE_SPACING);
    if (!far) continue;
    taken.push(cell);
    const [lo, hi] = ORE_PER_VEIN;
    ore[cell] = lo + 10 * Math.floor(random() * ((hi - lo) / 10 + 1));
  }
  return ore;
}
