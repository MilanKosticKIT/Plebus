import { describe, expect, it } from 'vitest';
import {
  EMPTY_STOCK,
  addPlayer,
  advance,
  build,
  buildLock,
  buildingCap,
  costFor,
  createWorld,
  placementHints,
  population,
  demolish,
  productionMs,
  storageCapacity,
  togglePause,
  upkeepPerMinute,
  type House,
  type Producer,
  type Terrain,
  type World,
} from '../src/index.ts';
import { buildPaid, upgrade } from './helpers.ts';

/** Builds a world from rows: '.' grass, 'f' forest, '~' ocean, '=' shallow, '^' mountain. */
function worldFrom(rows: string[]): World {
  const symbols: Record<string, Terrain> = { '.': 'grass', f: 'forest', '~': 'ocean', '=': 'shallow', '^': 'mountain' };
  const tiles = rows.flatMap((row) => [...row].map((c) => symbols[c]!));
  const settings = { seed: 0, mapType: 'island', mapSize: 'small', start: 'little', peopleGoal: 0, goldGoal: 0 } as const;
  return {
    settings: { ...settings },
    speed: 1,
    width: rows[0]!.length,
    height: rows.length,
    tiles,
    time: 0,
    nextId: 1,
    players: [],
    buildings: [],
    winner: null,
    forest: {},
  };
}

const MAP = [
  '^^......~~', //
  '^^......~~',
  '..........',
  '..........',
  '..........',
];

/** MAP with forest right below a woodcutter at (3, 2). */
const WOODS = [...MAP.slice(0, 4), '...ff.....'];

function setup(rows = MAP) {
  const world = worldFrom(rows);
  const player = addPlayer(world, 'p1', 'Ann', '#fff');
  // These tests are about other rules: the player's territory covers the whole test map.
  player.home = { x: world.width / 2, y: world.height / 2 };
  player.stock = { ...EMPTY_STOCK, wood: 1000, stone: 1000, fish: 0, bread: 0, money: 1000 };
  return { world, player };
}

describe('balance from the spreadsheet', () => {
  it('has the documented costs', () => {
    // The first buildings are made of wood (#113).
    expect(costFor('woodcutter', 1)).toEqual({ wood: 10, stone: 2, money: 10 });
    // Upgrades cost flat raw goods (wood halved, as they take boards); the materials grow with the level.
    expect(costFor('woodcutter', 2)).toEqual({ wood: 2, stone: 2, money: 5, boards: 4 });
    expect(costFor('woodcutter', 3)).toEqual({ wood: 2, stone: 2, money: 5, boards: 6, nails: 4 });
    expect(costFor('woodcutter', 5)).toEqual({ wood: 2, stone: 2, money: 5, boards: 10, nails: 8, tiles: 6, windows: 4 });
    expect(costFor('quarry', 1)).toEqual({ wood: 12, money: 10 });
    expect(costFor('fishery', 2)).toEqual({ wood: 3, stone: 2, money: 5, boards: 4 });
    expect(costFor('house', 1)).toEqual({ wood: 12, stone: 3 });
    expect(costFor('warehouse', 1)).toEqual({ wood: 12, stone: 4, money: 10 });
    expect(costFor('warehouse', 2)).toEqual({ wood: 3, stone: 3, money: 5, boards: 4 });
    expect(costFor('house', 4)).toEqual({ wood: 3, stone: 2, boards: 8, nails: 6, tiles: 4 });
    expect(costFor('sawmill', 3)).toEqual({ wood: 3, stone: 3, money: 3, boards: 6, nails: 4 });
  });

  it('makes level times as much as level 1: 10 s at level 1, 2 s at level 5', () => {
    expect(productionMs('woodcutter', 1)).toBe(10_000);
    expect(productionMs('woodcutter', 2)).toBe(5_000);
    expect(productionMs('woodcutter', 3)).toBe(3_333);
    expect(productionMs('woodcutter', 5)).toBe(2_000);
    expect(productionMs('sawmill', 5)).toBe(1_600);
  });
});

describe('start settings', () => {
  it.each([
    ['little', 50, 150],
    ['middle', 75, 225],
    ['much', 100, 300],
  ] as const)('gives %s players %i wood, stone and storage and %i money', (start, amount, money) => {
    const world = createWorld({ seed: 1, mapType: 'land', mapSize: 'small', start, peopleGoal: 0, goldGoal: 0 });
    const player = addPlayer(world, 'p1', 'Ann', '#fff');
    // These tests are about other rules: the player's territory covers the whole test map.
    player.home = { x: world.width / 2, y: world.height / 2 };
    expect(player.stock).toEqual({ ...EMPTY_STOCK, wood: amount, stone: amount, fish: 5, bread: 5, money });
    expect(storageCapacity(world, 'p1')).toBe(amount);
  });

  it('creates the map size from the settings', () => {
    const world = createWorld({ seed: 1, mapType: 'island', mapSize: 'medium', start: 'little', peopleGoal: 0, goldGoal: 0 });
    expect([world.width, world.height]).toEqual([192, 120]);
    expect(world.tiles).toHaveLength(192 * 120);
  });
});

describe('placement', () => {
  it('allows a 2x2 building on free grassland and charges the cost', () => {
    const { world, player } = setup();
    expect(build(world, 'p1', 'woodcutter', 3, 2)).toEqual({ ok: true });
    expect(player.stock.wood).toBe(1000 - 10);
    expect(player.stock.stone).toBe(1000 - 2);
    expect(player.stock.money).toBe(1000 - 10);
  });

  it('allows construction on forest and mixed forest and grass footprints', () => {
    const { world } = setup(['ff.f', 'fff.']);
    expect(build(world, 'p1', 'woodcutter', 0, 0)).toEqual({ ok: true });
    expect(build(world, 'p1', 'house', 2, 0)).toEqual({ ok: true });
  });

  it('rejects mountains, ocean, the map border and overlaps', () => {
    const { world } = setup();
    expect(build(world, 'p1', 'woodcutter', 1, 1).ok).toBe(false); // touches mountain cell
    expect(build(world, 'p1', 'woodcutter', 7, 0).ok).toBe(false); // touches ocean cell
    expect(build(world, 'p1', 'woodcutter', 9, 3).ok).toBe(false); // outside on the right
    expect(build(world, 'p1', 'house', 3, 2).ok).toBe(true);
    expect(build(world, 'p1', 'house', 4, 3)).toEqual({ ok: false, error: 'Space is taken' });
  });

  it('needs a quarry to share an edge with mountains', () => {
    const { world } = setup();
    expect(build(world, 'p1', 'quarry', 2, 0)).toEqual({ ok: true }); // left edge touches (1,0)
    expect(build(world, 'p1', 'quarry', 2, 2)).toEqual({ ok: false, error: 'A quarry must touch mountains' }); // corner only
  });

  it.each(['~', '='])('needs a fishery to share an edge with water (%s)', (water) => {
    const { world } = setup(MAP.map((row) => row.replaceAll('~', water)));
    expect(build(world, 'p1', 'house', 7, 0).ok).toBe(false);
    expect(build(world, 'p1', 'fishery', 6, 0)).toEqual({ ok: true });
    expect(build(world, 'p1', 'fishery', 3, 3)).toEqual({ ok: false, error: 'A fishery must touch water' });
  });

  it('caps buildings per type, more with every library level', () => {
    const { world, player } = setup();
    expect(buildingCap('woodcutter', 0)).toBe(3);
    expect(buildingCap('woodcutter', 5)).toBe(28);
    expect(buildingCap('quarry', 5)).toBe(8);
    expect(buildingCap('house', 5)).toBe(38);
    expect(buildingCap('fishery', 2)).toBe(16);
    expect(buildingCap('library', 5)).toBeUndefined();
    for (let i = 0; i < 3; i++) {
      world.buildings.push({ id: 100 + i, owner: 'p1', x: 0, y: 0, level: 1, type: 'quarry', paused: false, progressMs: 0, blocked: false });
    }
    expect(buildLock(world, player, 'quarry')).toBe('Quarry limit: 3; more with library level 1. Upgrade the ones you have');
    expect(buildLock(world, player, 'woodcutter')).toBeUndefined();
    player.libraryLevel = 1;
    expect(buildLock(world, player, 'quarry')).toBeUndefined();
  });

  it('shows which neighbours a fishery or quarry finds while placing', () => {
    const { world } = setup();
    const cells = (hints: { x: number; y: number; ok: boolean }[]) => hints.map(({ x, y, ok }) => `${x},${y}${ok ? '' : '!'}`).sort();
    expect(cells(placementHints(world, 'fishery', 6, 0))).toEqual(['8,0', '8,1']);
    expect(cells(placementHints(world, 'quarry', 2, 0))).toEqual(['1,0', '1,1']);
    // No water anywhere next to it: the ring inside the map, marked missing.
    expect(cells(placementHints(world, 'fishery', 3, 3))).toEqual(['2,3!', '2,4!', '3,2!', '4,2!', '5,3!', '5,4!']);
    expect(placementHints(world, 'house', 3, 3)).toEqual([]);
  });

  it('rejects building without enough resources', () => {
    const { world, player } = setup();
    player.stock.money = 9;
    expect(build(world, 'p1', 'woodcutter', 3, 2)).toEqual({ ok: false, error: 'Not enough resources' });
    expect(player.stock.money).toBe(9);
  });
});

describe('production', () => {
  it('produces one unit per cycle and goes faster after an upgrade', () => {
    const { world, player } = setup(WOODS);
    player.stock.wood = 0;
    buildPaid(world, 'p1', 'woodcutter', 3, 2);
    advance(world, 9_999);
    expect(player.stock.wood).toBe(0);
    advance(world, 1);
    expect(player.stock.wood).toBe(1);
    player.libraryLevel = 1; // without a library buildings stay at level 1
    player.stock.boards = 4;
    player.stock.wood += 2;
    expect(upgrade(world, 'p1', 1)).toEqual({ ok: true });
    advance(world, 5_000);
    expect(player.stock.wood).toBe(2);
  });

  it('stops while paused and continues where it left off', () => {
    const { world, player } = setup(WOODS);
    player.stock.wood = 0;
    buildPaid(world, 'p1', 'woodcutter', 3, 2);
    advance(world, 6_000);
    togglePause(world, 'p1', 1);
    advance(world, 60_000);
    expect(player.stock.wood).toBe(0);
    togglePause(world, 'p1', 1);
    advance(world, 4_000);
    expect(player.stock.wood).toBe(1);
  });

  it('blocks when storage is full and a warehouse adds capacity', () => {
    const { world, player } = setup(WOODS);
    player.stock.wood = 50; // base storage = start amount, 50 for "little"
    buildPaid(world, 'p1', 'woodcutter', 3, 2);
    advance(world, 20_000);
    expect(player.stock.wood).toBe(50);
    expect((world.buildings[0] as Producer).blocked).toBe(true);
    build(world, 'p1', 'warehouse', 6, 2);
    expect(storageCapacity(world, 'p1')).toBe(60);
    advance(world, 0); // the waiting unit is delivered (wood was 50 - 12 for the warehouse)
    expect(player.stock.wood).toBe(39);
  });

  it('does not limit money by storage', () => {
    const { world, player } = setup();
    expect(player.stock.money).toBeGreaterThan(storageCapacity(world, 'p1'));
  });
});

describe('houses', () => {
  function houseWorld(fish: number, bread: number) {
    const { world, player } = setup();
    build(world, 'p1', 'house', 3, 2);
    player.stock = { ...EMPTY_STOCK, wood: 0, stone: 0, fish, bread, money: 0 };
    return { world, player, house: world.buildings[0] as House };
  }

  it('eats half a food and pays half a money per resident every 30 s, and grows by one', () => {
    const { world, player, house } = houseWorld(5, 0);
    advance(world, 30_000);
    // Half a fish is owed for the next meal.
    expect(player.stock).toMatchObject({ fish: 5, money: 0.5 });
    expect(house.residents).toBe(2);
    advance(world, 60_000);
    // 2.5 residents' meals: 1.5 fish, then 2 more; money 1 + 1.5.
    expect(player.stock).toMatchObject({ fish: 2, money: 3 });
    expect(house.residents).toBe(4);
    expect(house.lastMeal).toBe('one-kind');
  });

  it('pays 1.5x when fed with both fish and bread', () => {
    const { world, player, house } = houseWorld(10, 10);
    house.residents = 4;
    advance(world, 30_000);
    expect(player.stock).toMatchObject({ fish: 9, bread: 9, money: 3 });
    expect(house.lastMeal).toBe('both-kinds');
  });

  it('eats as much per minute as before and alternates an odd unit between fish and bread', () => {
    const { world, player, house } = houseWorld(100, 100);
    house.residents = 10;
    advance(world, 30_000);
    expect(player.stock).toMatchObject({ fish: 97, bread: 98 });
    advance(world, 30_000);
    expect(player.stock).toMatchObject({ fish: 95, bread: 95, money: 15 });
    expect(house.lastMeal).toBe('both-kinds');
  });

  it('counts a one-unit meal as both kinds only when both are in store', () => {
    const { world, player, house } = houseWorld(5, 0);
    house.residents = 2;
    house.level = 2;
    advance(world, 30_000);
    expect(player.stock).toMatchObject({ fish: 4, money: 1 });
    expect(house.lastMeal).toBe('one-kind');
  });

  it('eats nothing, pays nothing and does not grow when food is short', () => {
    const { world, player, house } = houseWorld(1, 1);
    house.residents = 6;
    advance(world, 30_000);
    expect(player.stock).toMatchObject({ fish: 1, bread: 1, money: 0 });
    expect(house.residents).toBe(6);
    expect(house.lastMeal).toBe('hungry');
  });

  it('stops growing at 10 residents per level', () => {
    const { world, house } = houseWorld(1000, 1000);
    house.residents = 10;
    advance(world, 30_000);
    expect(house.residents).toBe(10);
    upgrade(world, 'p1', house.id); // fails: no wood/stone, so still level 1
    expect(house.level).toBe(1);
  });
});

describe('upkeep', () => {
  it('costs every building its upkeep per level every 30 s, houses nothing', () => {
    const { world, player } = setup(WOODS);
    build(world, 'p1', 'woodcutter', 3, 2);
    expect(upkeepPerMinute('house', 3)).toBe(0); // residents pay instead
    player.stock.money = 10;
    advance(world, 29_999);
    expect(player.stock.money).toBe(10);
    advance(world, 1);
    expect(player.stock.money).toBe(9.5); // woodcutter level 1: 1 per minute
    player.libraryLevel = 1;
    player.stock.boards = costFor('woodcutter', 2).boards!;
    player.stock.money = 10 + costFor('woodcutter', 2).money!;
    upgrade(world, 'p1', 1);
    advance(world, 30_000);
    expect(player.stock.money).toBe(9.1); // level 2: 1.8 per minute, not twice as much
  });

  it('gets cheaper per unit at higher levels', () => {
    expect([1, 2, 3, 4, 5].map((l) => upkeepPerMinute('woodcutter', l))).toEqual([1, 1.8, 2.5, 3.1, 3.6]);
    expect(upkeepPerMinute('library', 5)).toBe(18);
  });

  it('stops a producer it cannot pay until money is there again; paused ones cost nothing', () => {
    const { world, player } = setup(WOODS);
    build(world, 'p1', 'woodcutter', 3, 2);
    player.stock.money = 0;
    player.stock.wood = 0;
    advance(world, 30_000);
    const woodcutter = world.buildings[0] as Producer;
    expect(woodcutter.unpaid).toBe(true);
    const wood = player.stock.wood;
    advance(world, 20_000);
    expect(player.stock.wood).toBe(wood); // stands still
    player.stock.money = 5;
    advance(world, 10_000);
    expect(woodcutter.unpaid).toBeUndefined();
    expect(player.stock.money).toBe(4.5);
    togglePause(world, 'p1', woodcutter.id);
    advance(world, 30_000);
    expect(player.stock.money).toBe(4.5);
  });
});

describe('ownership and demolition', () => {
  it('only lets the owner change a building', () => {
    const { world } = setup();
    addPlayer(world, 'p2', 'Bob', '#000'); // never builds, so no territory
    build(world, 'p1', 'woodcutter', 3, 2);
    expect(upgrade(world, 'p2', 1)).toEqual({ ok: false, error: 'Not your building' });
    expect(togglePause(world, 'p2', 1).ok).toBe(false);
    expect(demolish(world, 'p2', 1).ok).toBe(false);
    expect(demolish(world, 'p1', 1)).toEqual({ ok: true });
    expect(world.buildings).toHaveLength(0);
  });

  it('refuses to demolish a warehouse whose storage is still needed', () => {
    const { world, player } = setup();
    build(world, 'p1', 'warehouse', 3, 2);
    player.stock = { ...EMPTY_STOCK, wood: 55, stone: 0, fish: 0, bread: 0, money: 0 };
    expect(demolish(world, 'p1', 1).ok).toBe(false);
    player.stock.wood = 50;
    expect(demolish(world, 'p1', 1).ok).toBe(true);
  });

  it('stops at the highest level', () => {
    const { world, player } = setup();
    player.libraryLevel = 5;
    Object.assign(player.stock, { boards: 100, nails: 100, tiles: 100, windows: 100 });
    build(world, 'p1', 'woodcutter', 3, 2);
    for (let i = 0; i < 4; i++) expect(upgrade(world, 'p1', 1).ok).toBe(true);
    expect(upgrade(world, 'p1', 1)).toEqual({ ok: false, error: 'Already at the highest level' });
  });
});

describe('victory', () => {
  function race(peopleGoal: number, goldGoal: number) {
    const { world, player } = setup();
    world.settings.peopleGoal = peopleGoal;
    world.settings.goldGoal = goldGoal;
    const bob = addPlayer(world, 'p2', 'Bob', '#000'); // never builds, so no territory
    build(world, 'p1', 'house', 3, 2);
    return { world, ann: player, bob, house: world.buildings[0] as House };
  }

  it('lets the first player who reaches the people goal win, and the game goes on', () => {
    const { world, house } = race(500, 0);
    house.residents = 499;
    advance(world, 1000);
    expect(world.winner).toBeNull();
    house.residents = 500;
    advance(world, 1000);
    expect(world.winner).toEqual({ playerId: 'p1', name: 'Ann', color: '#fff', goal: 'people', time: 2000 });
    expect(population(world, 'p1')).toBe(500);
    advance(world, 1000);
    expect(world.time).toBe(3000);
    expect(world.winner?.time).toBe(2000);
  });

  it('lets the gold goal win on its own and keeps the first winner', () => {
    const { world, ann, bob } = race(1500, 1000);
    ann.stock.money = 999;
    bob.stock.money = 1000;
    advance(world, 1000);
    expect(world.winner).toMatchObject({ playerId: 'p2', goal: 'gold' });
    ann.stock.money = 5000;
    advance(world, 1000);
    expect(world.winner).toMatchObject({ playerId: 'p2' });
  });

  it('never ends an endless game', () => {
    const { world, ann } = race(0, 0);
    ann.stock.money = 1_000_000;
    advance(world, 1000);
    expect(world.winner).toBeNull();
  });
});
