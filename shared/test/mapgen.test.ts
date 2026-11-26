import { describe, expect, it } from 'vitest';
import { generateMap } from '../src/index.ts';

describe('map generator', () => {
  it('gives the same map for the same seed', () => {
    expect(generateMap(64, 40, 7)).toEqual(generateMap(64, 40, 7));
    expect(generateMap(64, 40, 7)).not.toEqual(generateMap(64, 40, 8));
  });

  it.each([1, 42, 1234, 99999])('has a playable mix of terrain for seed %i', (seed) => {
    const tiles = generateMap(64, 40, seed);
    const share = (t: string) => tiles.filter((x) => x === t).length / tiles.length;
    expect(share('grass')).toBeGreaterThan(0.4);
    expect(share('ocean')).toBeGreaterThan(0.2);
    expect(share('mountain')).toBeGreaterThan(0.04);
  });

  it('surrounds the island with ocean', () => {
    const w = 64;
    const h = 40;
    const tiles = generateMap(w, h, 42);
    const border = [0, w - 1].flatMap((x) => Array.from({ length: h }, (_, y) => tiles[y * w + x]));
    expect(border.filter((t) => t === 'ocean').length / border.length).toBeGreaterThan(0.8);
  });
});
