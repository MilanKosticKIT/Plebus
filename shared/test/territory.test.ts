import { describe, expect, it } from 'vitest';
import {
  TERRITORY_START_RADIUS,
  addPlayer,
  build,
  checkPlacement,
  demolish,
  startCheck,
  suggestStart,
  territories,
  territoryGain,
  upgradeSavedWorld,
  type Terrain,
  type World,
} from '../src/index.ts';

/**
 * A meadow of 60 × 40 cells with two good starts: forest and mountains top left (around
 * 10, 10) and bottom right (around 48, 30). The middle is bare meadow.
 */
function meadow(): World {
  const width = 60;
  const height = 40;
  const tiles: Terrain[] = [];
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      let t: Terrain = 'grass';
      if ((x >= 4 && x <= 8 && y >= 4 && y <= 8) || (x >= 52 && x <= 56 && y >= 30 && y <= 34)) t = 'forest';
      if ((x >= 14 && x <= 15 && y >= 4 && y <= 5) || (x >= 44 && x <= 45 && y >= 34 && y <= 35)) t = 'mountain';
      tiles.push(t);
    }
  }
  return {
    settings: { seed: 0, mapType: 'land', mapSize: 'small', start: 'much', peopleGoal: 0, goldGoal: 0 },
    speed: 1,
    width,
    height,
    tiles,
    time: 0,
    nextId: 1,
    players: [],
    buildings: [],
    winner: null,
    forest: {},
  };
}

function setup() {
  const world = meadow();
  const a = addPlayer(world, 'a', 'Anna', '#e5484d');
  const b = addPlayer(world, 'b', 'Ben', '#3e8ef7');
  for (const p of [a, b]) Object.assign(p.stock, { wood: 1000, stone: 1000, money: 1000 });
  return { world, a, b };
}

describe('main base', () => {
  it('comes first, is free and needs forest and mountains in its area', () => {
    const { world, a } = setup();
    expect(build(world, 'a', 'house', 10, 10)).toEqual({ ok: false, error: 'Place your main base first: a free warehouse (Storage)' });
    expect(startCheck(world, 30, 20).error).toBe('The main base needs forest and mountains in its area');
    expect(build(world, 'a', 'warehouse', 30, 20).ok).toBe(false);
    const money = a.stock.money;
    expect(build(world, 'a', 'warehouse', 10, 10)).toEqual({ ok: true });
    expect(a.stock.money).toBe(money); // free
    expect(a.home).toEqual({ x: 11, y: 11 });
    expect(world.buildings[0]).toMatchObject({ type: 'warehouse', main: true });
    expect(demolish(world, 'a', world.buildings[0]!.id)).toEqual({ ok: false, error: 'The main base cannot be demolished' });
  });

  it('is suggested where forest and mountains are, away from the other players', () => {
    const { world } = setup();
    const fits = (x: number, y: number) => checkPlacement(world, 'warehouse', x, y).ok;
    const first = suggestStart(world, 'a', fits)!;
    expect(startCheck(world, first.x, first.y).error).toBeUndefined();
    build(world, 'a', 'warehouse', first.x, first.y);
    const second = suggestStart(world, 'b', fits)!;
    expect(Math.hypot(second.x - first.x, second.y - first.y)).toBeGreaterThan(2 * TERRITORY_START_RADIUS);
  });
});

describe('territory', () => {
  it('lets a player build only inside it', () => {
    const { world } = setup();
    build(world, 'a', 'warehouse', 10, 10);
    expect(territories(world).get('a')!.size).toBeGreaterThan(400); // about π · 12²
    expect(build(world, 'a', 'house', 14, 10)).toEqual({ ok: true });
    expect(build(world, 'a', 'house', 10 + TERRITORY_START_RADIUS + 2, 10)).toEqual({
      ok: false,
      error: 'Outside your territory. A warehouse near its edge extends it',
    });
  });

  it('grows with every warehouse', () => {
    const { world } = setup();
    build(world, 'a', 'warehouse', 10, 10);
    const before = territories(world).get('a')!.size;
    const gain = territoryGain(world, 'a', 20, 10);
    expect(gain).toBeGreaterThan(50);
    expect(build(world, 'a', 'warehouse', 20, 10)).toEqual({ ok: true });
    expect(territories(world).get('a')!.size).toBe(before + gain);
    expect(build(world, 'a', 'house', 27, 10)).toEqual({ ok: true }); // beyond the start circle
  });

  it("keeps players out of each other's land", () => {
    const { world } = setup();
    build(world, 'a', 'warehouse', 10, 10);
    expect(build(world, 'b', 'warehouse', 15, 12)).toEqual({ ok: false, error: 'This land belongs to Anna' });
    expect(build(world, 'b', 'warehouse', 48, 30)).toEqual({ ok: true });
  });

  it('gives old saves a home at the first building', () => {
    const { world } = setup();
    build(world, 'a', 'warehouse', 10, 10);
    build(world, 'a', 'house', 14, 10);
    delete world.players[0]!.home;
    upgradeSavedWorld(world);
    expect(world.players.find((p) => p.id === 'a')!.home).toEqual({ x: 11, y: 11 });
  });
});
