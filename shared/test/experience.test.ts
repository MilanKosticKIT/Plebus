// Experience before an upgrade, researched buildings one level lower, residents for every
// library level (#113).
import { describe, expect, it } from 'vitest';
import {
  EMPTY_STOCK,
  EXPERIENCE_MS,
  LIBRARY_LEVELS,
  addPlayer,
  advance,
  build,
  experience,
  levelLimitFor,
  libraryForLevel,
  upgrade,
  type House,
  type Producer,
  type World,
} from '../src/index.ts';

function setup() {
  const world: World = {
    settings: { seed: 0, mapType: 'island', mapSize: 'small', start: 'much', peopleGoal: 0, goldGoal: 0 },
    speed: 1,
    width: 12,
    height: 8,
    tiles: Array(12 * 8).fill('grass'),
    time: 0,
    nextId: 1,
    players: [],
    buildings: [],
    winner: null,
    forest: {},
  };
  const player = addPlayer(world, 'p1', 'Ann', '#fff');
  player.home = { x: 6, y: 4 };
  player.stock = { ...EMPTY_STOCK, wood: 1000, stone: 1000, money: 20000, boards: 500, nails: 500, tiles: 500, windows: 500, paper: 100 };
  return { world, player };
}

/** A house off the map holding this many residents. */
function residents(world: World, n: number): House {
  const house: House = { id: 999, owner: 'p1', type: 'house', x: -10, y: -10, level: 1, residents: n, timerMs: 0, lastMeal: 'none' };
  world.buildings.push(house);
  return house;
}

describe('experience (#113)', () => {
  it('lets a producer go up only after it worked long enough at its level', () => {
    const { world, player } = setup();
    player.libraryLevel = 2;
    build(world, 'p1', 'farm', 0, 0);
    const farm = world.buildings[0] as Producer;
    expect(experience(farm)).toBe(0);
    expect(upgrade(world, 'p1', farm.id).ok).toBe(false);
    advance(world, EXPERIENCE_MS / 2);
    expect(experience(farm)).toBeCloseTo(0.5, 1);
    expect(upgrade(world, 'p1', farm.id)).toEqual({ ok: false, error: 'Needs experience: 1:30 min more work at this level' });
    advance(world, EXPERIENCE_MS / 2);
    expect(experience(farm)).toBe(1);
    expect(upgrade(world, 'p1', farm.id)).toEqual({ ok: true });
    // A new level starts without experience again.
    expect(experience(farm)).toBe(0);
    expect(upgrade(world, 'p1', farm.id).ok).toBe(false);
  });

  it('does not count time a producer stands still', () => {
    const { world } = setup();
    build(world, 'p1', 'farm', 0, 0);
    const farm = world.buildings[0] as Producer;
    farm.paused = true;
    advance(world, EXPERIENCE_MS);
    expect(experience(farm)).toBe(0);
  });

  it('counts producers from older saves as experienced, and other buildings need none', () => {
    const { world, player } = setup();
    player.libraryLevel = 1;
    build(world, 'p1', 'farm', 0, 0);
    build(world, 'p1', 'house', 4, 0);
    delete (world.buildings[0] as Producer).workedMs;
    expect(upgrade(world, 'p1', 1)).toEqual({ ok: true });
    expect(upgrade(world, 'p1', 2)).toEqual({ ok: true });
  });
});

describe('researched buildings one level lower (#113)', () => {
  it('stay one level below the basic ones until the last library level', () => {
    expect([0, 1, 2, 3, 4, 5].map((l) => levelLimitFor('farm', l))).toEqual([1, 2, 3, 4, 5, 5]);
    expect([0, 1, 2, 3, 4, 5].map((l) => levelLimitFor('mine', l))).toEqual([1, 1, 2, 3, 4, 5]);
    expect([0, 1, 2, 3, 4, 5].map((l) => levelLimitFor('glassworks', l))).toEqual([1, 1, 2, 3, 4, 5]);
    expect([2, 3, 4, 5].map((l) => libraryForLevel('mine', l))).toEqual([2, 3, 4, 5]);
    expect([2, 3, 4, 5].map((l) => libraryForLevel('farm', l))).toEqual([1, 2, 3, 4]);
  });

  it('a freshly unlocked mine stays at level 1 at library 2 until it has experience, then goes to 2', () => {
    const { world, player } = setup();
    player.libraryLevel = 1;
    player.research.push('mine');
    world.ore = Array(12 * 8).fill(0);
    world.tiles[0] = 'mountain';
    world.ore[0] = 500;
    build(world, 'p1', 'mine', 1, 0);
    const mine = world.buildings[0] as Producer;
    mine.workedMs = EXPERIENCE_MS;
    expect(upgrade(world, 'p1', mine.id)).toEqual({ ok: false, error: 'Needs library level 2' });
    player.libraryLevel = 2;
    expect(upgrade(world, 'p1', mine.id)).toEqual({ ok: true });
    mine.workedMs = EXPERIENCE_MS;
    expect(upgrade(world, 'p1', mine.id)).toEqual({ ok: false, error: 'Needs library level 3' });
  });
});

describe('library residents (#113)', () => {
  it('needs the residents of every level at the time of the upgrade', () => {
    const { world, player } = setup();
    player.libraryOpen = true;
    build(world, 'p1', 'library', 0, 0);
    const house = residents(world, LIBRARY_LEVELS[2]!.residents - 1);
    expect(upgrade(world, 'p1', 1)).toEqual({ ok: false, error: `Needs ${LIBRARY_LEVELS[2]!.residents} residents` });
    house.residents++;
    expect(upgrade(world, 'p1', 1)).toEqual({ ok: true });
    expect(upgrade(world, 'p1', 1)).toEqual({ ok: false, error: `Needs ${LIBRARY_LEVELS[3]!.residents} residents` });
  });
});
