import { describe, expect, it } from 'vitest';
import { MAP_SIZES, ORE_PER_VEIN, ORE_VEINS_PER_1000_CELLS, createWorld, generateMap, isWaterTerrain, type MapType, type Terrain } from '../src/index.ts';

const W = 128;
const H = 80;
const share = (tiles: string[], t: string) => tiles.filter((x) => x === t).length / tiles.length;
const waterShare = (tiles: Terrain[]) => tiles.filter(isWaterTerrain).length / tiles.length;

describe('map generator', () => {
  it('gives the same map for the same seed and type', () => {
    expect(generateMap(W, H, 7, 'island')).toEqual(generateMap(W, H, 7, 'island'));
    expect(generateMap(W, H, 7, 'island')).not.toEqual(generateMap(W, H, 8, 'island'));
    expect(generateMap(W, H, 7, 'island')).not.toEqual(generateMap(W, H, 7, 'lakes'));
  });

  // [type, min buildable land, min water, max water, min mountain]
  it.each([
    ['island', 0.35, 0.3, 0.6, 0.03],
    ['coast', 0.5, 0.2, 0.45, 0.04],
    ['lakes', 0.55, 0.1, 0.35, 0.04],
    ['land', 0.75, 0.005, 0.08, 0.04],
  ] as [MapType, number, number, number, number][])(
    'has a playable mix of terrain for %s maps',
    (type, minBuildable, minWater, maxWater, minMountain) => {
      for (const seed of [1, 42, 777, 5829]) {
        const tiles = generateMap(W, H, seed, type);
        expect(share(tiles, 'grass') + share(tiles, 'forest')).toBeGreaterThan(minBuildable);
        expect(share(tiles, 'forest')).toBeGreaterThan(0.03);
        expect(waterShare(tiles)).toBeGreaterThan(minWater);
        expect(waterShare(tiles)).toBeLessThan(maxWater);
        expect(share(tiles, 'mountain')).toBeGreaterThan(minMountain);
      }
    },
  );

  it('marks water next to land as shallow on every map type', () => {
    for (const type of ['island', 'coast', 'lakes', 'land'] as const) {
      const tiles = generateMap(W, H, 42, type);
      expect(tiles).toContain('shallow');
      expect(tiles).toContain('ocean');
      const mislabeled = tiles.filter((tile, i) => {
        if (!isWaterTerrain(tile)) return false;
        const x = i % W;
        const neighbors = [x > 0 ? tiles[i - 1] : undefined, x < W - 1 ? tiles[i + 1] : undefined,
          tiles[i - W], tiles[i + W]];
        const touchesLand = neighbors.some((neighbor) => neighbor !== undefined && !isWaterTerrain(neighbor));
        return (tile === 'shallow') !== touchesLand;
      });
      expect(mislabeled).toEqual([]);
    }
  });

  it('surrounds an island with water, but not a lakes map', () => {
    const border = (tiles: Terrain[]) =>
      [0, W - 1].flatMap((x) => Array.from({ length: H }, (_, y) => tiles[y * W + x]!));
    expect(waterShare(border(generateMap(W, H, 42, 'island')))).toBeGreaterThan(0.8);
    expect(waterShare(border(generateMap(W, H, 42, 'lakes')))).toBeLessThan(0.5);
  });
});

describe('ore veins (#31)', () => {
  it.each(['island', 'coast', 'lakes', 'land'] as const)('a %s map has its veins on mountains next to land', (mapType) => {
    for (const seed of [1, 2, 3]) {
      const world = createWorld({ seed, mapType, mapSize: 'medium', start: 'middle', peopleGoal: 0, goldGoal: 0 });
      const veins = Object.entries(world.ore!).map(([cell, iron]) => [Number(cell), iron] as const);
      const { width, height } = MAP_SIZES.medium;
      const expected = (ORE_VEINS_PER_1000_CELLS[mapType] * width * height) / 1000;
      expect(veins.length).toBeLessThanOrEqual(Math.round(expected * 1.2));
      // Maps with few mountains next to land may hold fewer, spread apart.
      expect(veins.length).toBeGreaterThanOrEqual(Math.round(expected * 0.5));
      for (const [cell, iron] of veins) {
        expect(world.tiles[cell]).toBe('mountain');
        expect(iron).toBeGreaterThanOrEqual(ORE_PER_VEIN[0]);
        expect(iron).toBeLessThanOrEqual(ORE_PER_VEIN[1]);
      }
    }
  });
});
