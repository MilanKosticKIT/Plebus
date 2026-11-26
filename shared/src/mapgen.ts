import type { Terrain } from './types.ts';

/** Small deterministic PRNG (mulberry32). */
function rng(seed: number): () => number {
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

/**
 * Generates an island: ocean around the edges with some lakes, grassland,
 * and mountain ranges. The same seed always gives the same map.
 */
export function generateMap(width: number, height: number, seed: number): Terrain[] {
  const random = rng(seed);
  const elevation = fractalNoise(width, height, 12, random);
  const ridges = fractalNoise(width, height, 10, random);
  const tiles: Terrain[] = [];
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const i = y * width + x;
      // 0 in the centre, 1 at the border: pushes the edges below sea level.
      const dx = Math.abs(x - (width - 1) / 2) / (width / 2);
      const dy = Math.abs(y - (height - 1) / 2) / (height / 2);
      const edge = Math.max(dx, dy) ** 4;
      const e = elevation[i]! - edge * 0.5;
      const ridge = 1 - Math.abs(ridges[i]! * 2 - 1);
      if (e < 0.3) tiles.push('ocean');
      else if (ridge > 0.92 && e > 0.4) tiles.push('mountain');
      else tiles.push('grass');
    }
  }
  return tiles;
}
