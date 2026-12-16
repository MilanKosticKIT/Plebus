import { describe, expect, it } from 'vitest';
import {
  VILLAGE_ID,
  VILLAGE_RADIUS,
  addPlayer,
  advance,
  build,
  checkPlacement,
  createWorld,
  placeVillage,
  suggestStart,
  territories,
  territoryLock,
  type GameSettings,
  type House,
  type MapType,
} from '../src/index.ts';

const settings = (seed: number, mapType: MapType = 'coast'): GameSettings => ({ seed, mapType, mapSize: 'small', start: 'much', peopleGoal: 0, goldGoal: 0 });

function withVillage(seed: number, mapType?: MapType) {
  const world = createWorld(settings(seed, mapType));
  placeVillage(world);
  return world;
}

describe('NPC village (#24)', () => {
  it('stands on every map as real buildings of nobody who plays: houses, a market and a farm', () => {
    for (const mapType of ['island', 'coast', 'lakes', 'land'] as const) {
      for (const seed of [1, 2, 3]) {
        const world = withVillage(seed, mapType);
        expect(world.village, `${mapType} ${seed}`).toBeTruthy();
        const types = world.buildings.filter((b) => b.owner === VILLAGE_ID).map((b) => b.type);
        expect(types.filter((t) => t === 'house').length).toBeGreaterThanOrEqual(3);
        expect(types).toContain('market');
        expect(types).toContain('farm');
      }
    }
  });

  it('stands somewhere else on every map, by the water on some of them', () => {
    const villages = Array.from({ length: 12 }, (_, i) => withVillage(i + 1));
    const places = new Set(villages.map((w) => `${Math.round(w.village!.x / 10)},${Math.round(w.village!.y / 10)}`));
    expect(places.size).toBeGreaterThan(6);
    const byWater = villages.filter((w) => w.buildings.some((b) => b.owner === VILLAGE_ID && b.type === 'fishery'));
    expect(byWater.length).toBeGreaterThan(0);
    expect(byWater.length).toBeLessThan(villages.length);
  });

  it('is the same for the same seed', () => {
    const a = withVillage(7);
    const b = withVillage(7);
    expect(b.village).toEqual(a.village);
    expect(b.buildings).toEqual(a.buildings);
  });

  it('owns its area: nobody builds or starts there', () => {
    const world = withVillage(4, 'land');
    const area = territories(world).get(VILLAGE_ID)!;
    expect(area.size).toBeGreaterThan(VILLAGE_RADIUS * VILLAGE_RADIUS);
    addPlayer(world, 'ann', 'Ann', '#e5484d');
    const v = world.village!;
    expect(territoryLock(world, 'ann', Math.floor(v.x) + 2, Math.floor(v.y))).toBe(`This land belongs to the village of ${v.name}`);
    const start = suggestStart(world, 'ann', (x, y) => checkPlacement(world, 'warehouse', x, y).ok)!;
    expect(Math.hypot(start.x - v.x, start.y - v.y)).toBeGreaterThan(VILLAGE_RADIUS);
    expect(build(world, 'ann', 'warehouse', start.x, start.y)).toEqual({ ok: true });
  });

  it('does not grow or produce, and nobody can change it', () => {
    const world = withVillage(5, 'land');
    const before = JSON.stringify(world.buildings);
    advance(world, 10 * 60_000);
    expect(JSON.stringify(world.buildings)).toBe(before);
    const house = world.buildings.find((b) => b.owner === VILLAGE_ID && b.type === 'house') as House;
    expect(house.residents).toBe(8);
  });

  it('comes to saves from before it, outside the areas of those who play there already', () => {
    const world = createWorld(settings(4, 'land'));
    addPlayer(world, 'ann', 'Ann', '#e5484d');
    const start = suggestStart(world, 'ann', (x, y) => checkPlacement(world, 'warehouse', x, y).ok)!;
    build(world, 'ann', 'warehouse', start.x, start.y);
    const annArea = territories(world).get('ann')!;
    placeVillage(world);
    expect(world.village).toBeTruthy();
    for (const b of world.buildings.filter((b) => b.owner === VILLAGE_ID)) expect(annArea.has(b.y * world.width + b.x)).toBe(false);
    // Placed once: a second call changes nothing.
    const count = world.buildings.length;
    placeVillage(world);
    expect(world.buildings.length).toBe(count);
  });
});
