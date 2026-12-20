import { describe, expect, it } from 'vitest';
import {
  CARAVAN_LEVELS,
  EMPTY_STOCK,
  FOREST_REGROWTH_MS,
  PLANTING_MS,
  SLOW_GATHER_MS,
  TRADER_AWAY_MS,
  TRADER_DOCKED_MS,
  TRADE_GOODS,
  TRADER_FIRST_VISIT_MS,
  addPlayer,
  advance,
  buildingAt,
  checkPlacement,
  costFor,
  demolish,
  reachableWood,
  reforest,
  regrowingCells,
  research,
  setAutoSell,
  setReserve,
  toggleAutoPlant,
  toggleFullCut,
  togglePriority,
  techForLevel,
  traderOffer,
  trade,
  upgradeSavedWorld,
  woodAt,
  workArea,
  type Player,
  type Producer,
  type Terrain,
  type World,
} from '../src/index.ts';
import { buildPaid as build, upgrade } from './helpers.ts';

/** '.' grass, 'f' forest, '~' ocean, '=' shallow, '^' mountain. */
function worldFrom(rows: string[]): World {
  const symbols: Record<string, Terrain> = { '.': 'grass', f: 'forest', '~': 'ocean', '=': 'shallow', '^': 'mountain' };
  return {
    settings: { seed: 0, mapType: 'island', mapSize: 'small', start: 'much', peopleGoal: 0, goldGoal: 0 },
    speed: 1,
    width: rows[0]!.length,
    height: rows.length,
    tiles: rows.flatMap((row) => [...row].map((c) => symbols[c]!)),
    time: 0,
    nextId: 1,
    players: [],
    buildings: [],
    winner: null,
    forest: {},
  };
}

// A woodcutter at (2, 2) covers (2..3, 2..3). Forest at distance 1 (x 4), distance 2 (x 5)
// and beyond its reach (x 6); the mountain wall at x 1 keeps the forest at x 0 out of reach.
const MAP = [
  'f^....f...',
  'f^...ff...',
  'f^..ff....',
  'f^........',
  'f^........',
  '..........',
];

function setup(rows = MAP): { world: World; player: Player; cell: (x: number, y: number) => number } {
  const world = worldFrom(rows);
  const player = addPlayer(world, 'p1', 'Ann', '#fff');
  // These tests are about other rules: the player's territory covers the whole test map.
  player.home = { x: world.width / 2, y: world.height / 2 };
  player.stock = { ...EMPTY_STOCK, wood: 0, stone: 100, money: 100 };
  return { world, player, cell: (x, y) => y * world.width + x };
}

describe('woodcutter and forest', () => {
  it('works on free land within two steps; water and mountains block the way', () => {
    const { world, cell } = setup();
    build(world, 'p1', 'woodcutter', 2, 2);
    const area = new Map(workArea(world, world.buildings[0]!).map((a) => [a.cell, a.dist]));
    expect(area.get(cell(4, 2))).toBe(1);
    expect(area.get(cell(5, 2))).toBe(2);
    expect(area.has(cell(6, 2))).toBe(false);
    expect(area.has(cell(0, 2))).toBe(false); // behind the mountains
    expect(area.has(cell(2, 2))).toBe(false); // under the building
  });

  it('fells the nearest forest first and leaves two wood per cell in sustainable mode', () => {
    const { world, player, cell } = setup();
    build(world, 'p1', 'woodcutter', 2, 2);
    advance(world, 10_000);
    expect(player.stock.wood).toBe(1);
    expect(woodAt(world, cell(4, 2))).toBe(7);
    // The nearest cell gives 6, then the woodcutter moves on to the cell behind it.
    for (let i = 0; i < 5; i++) advance(world, 10_000);
    expect(woodAt(world, cell(4, 2))).toBe(2);
    expect(woodAt(world, cell(5, 2))).toBe(8);
    // A minute after the first felling the nearest cell has regrown a wood, which comes first.
    advance(world, 10_000);
    expect(player.stock.wood).toBe(7);
    expect(woodAt(world, cell(4, 2))).toBe(2);
    expect(woodAt(world, cell(5, 2))).toBe(8);
    advance(world, 10_000);
    expect(woodAt(world, cell(5, 2))).toBe(7);
  });

  it('counts the cells it thinned to the limit as growing back, though nothing is left to fell', () => {
    const { world, cell } = setup(['..ff', '....', '....']);
    build(world, 'p1', 'woodcutter', 0, 1);
    const woodcutter = world.buildings[0] as Producer;
    expect(regrowingCells(world, woodcutter)).toBe(0); // full forest does not grow
    // Both forest cells down to the two wood the sustainable mode leaves.
    world.forest[cell(2, 0)] = { wood: 2, growMs: 0 };
    world.forest[cell(3, 0)] = { wood: 2, growMs: 0 };
    expect(reachableWood(world, woodcutter)).toBe(0);
    expect(regrowingCells(world, woodcutter)).toBe(1); // (3, 0) is out of reach
  });

  it('may clear cells completely in full cut', () => {
    const { world, cell } = setup(['..ff', '....', '....']);
    build(world, 'p1', 'woodcutter', 0, 1);
    expect(toggleFullCut(world, 'p1', 1)).toEqual({ ok: true });
    advance(world, 160_000);
    expect(woodAt(world, cell(2, 0))).toBe(0);
    expect(woodAt(world, cell(3, 0))).toBe(8); // three steps away
  });

  it('gathers slowly without usable forest, at any level', () => {
    const { world, player } = setup(['....', '....', '....']);
    build(world, 'p1', 'woodcutter', 0, 0);
    player.libraryLevel = 1;
    player.stock.boards = 4;
    player.stock.wood = 2;
    expect(upgrade(world, 'p1', 1)).toEqual({ ok: true });
    advance(world, SLOW_GATHER_MS - 1);
    expect(player.stock.wood).toBe(0);
    advance(world, 1);
    expect(player.stock.wood).toBe(1);
    expect((world.buildings[0] as Producer).slow).toBe(true);
  });

  it('regrows 1 wood every minute on cells with 1 to 7 wood; felling keeps the running time', () => {
    const { world, cell } = setup(['..f.', '....', '....']);
    build(world, 'p1', 'woodcutter', 0, 1);
    advance(world, 10_000); // 8 → 7, regrowth starts
    expect(woodAt(world, cell(2, 0))).toBe(7);
    togglePauseOf(world);
    advance(world, FOREST_REGROWTH_MS - 10_000);
    expect(woodAt(world, cell(2, 0))).toBe(7);
    advance(world, 10_000);
    expect(woodAt(world, cell(2, 0))).toBe(8);
    expect(world.forest[cell(2, 0)]).toBeUndefined(); // fully grown map forest needs no entry
  });

  it('clears the forest under a new building without wood for the store', () => {
    const { world, player, cell } = setup();
    player.stock.wood = 10;
    expect(build(world, 'p1', 'house', 4, 1)).toEqual({ ok: true });
    expect(player.stock.wood).toBe(10);
    expect(woodAt(world, cell(5, 1))).toBe(0);
    demolish(world, 'p1', 1);
    expect(woodAt(world, cell(5, 1))).toBe(0); // a clearing stays for replanting
  });

  it('plants a young forest of 4 wood for 1 wood and pauses felling meanwhile', () => {
    const { world, player, cell } = setup(['....', '....', '....']);
    build(world, 'p1', 'woodcutter', 0, 0);
    player.stock.wood = 1;
    expect(reforest(world, 'p1', 1, 3, 0)).toEqual({ ok: true });
    expect(player.stock.wood).toBe(0);
    expect(reforest(world, 'p1', 1, 3, 1)).toEqual({ ok: false, error: 'The woodcutter is planting already' });
    advance(world, PLANTING_MS - 1);
    expect(woodAt(world, cell(3, 0))).toBe(0);
    expect(player.stock.wood).toBe(0); // no slow gathering while planting
    advance(world, 1);
    expect(woodAt(world, cell(3, 0))).toBe(4);
    expect(reachableWood(world, world.buildings[0] as Producer)).toBe(2);
  });

  it('plants only free cells in reach', () => {
    const { world, player } = setup(['....~.', '......', '......']);
    build(world, 'p1', 'woodcutter', 0, 0);
    player.stock.wood = 5;
    expect(reforest(world, 'p1', 1, 5, 0).ok).toBe(false); // out of reach
    expect(reforest(world, 'p1', 1, 4, 0)).toEqual({ ok: false, error: "Out of the woodcutter's reach" });
    expect(reforest(world, 'p1', 1, 1, 1)).toEqual({ ok: false, error: "Out of the woodcutter's reach" }); // own footprint
    setReserve(world, 'p1', 'wood', 5); // the reserve does not stop planting
    expect(reforest(world, 'p1', 1, 2, 0)).toEqual({ ok: true });
    player.stock.wood = 0;
    (world.buildings[0] as Producer).plantingMs = 0;
    expect(reforest(world, 'p1', 1, 3, 0)).toEqual({ ok: false, error: 'Not enough wood' });
  });
});

describe('replanting (library 3)', () => {
  it('needs the research', () => {
    const { world, player } = setup();
    build(world, 'p1', 'woodcutter', 2, 2);
    expect(toggleAutoPlant(world, 'p1', 1)).toEqual({ ok: false, error: 'Research Replanting in the library' });
    player.research.push('replanting');
    expect(toggleAutoPlant(world, 'p1', 1)).toEqual({ ok: true });
    expect((world.buildings[0] as Producer).autoPlant).toBe(true);
  });

  it('plants the nearest clearing once nothing is left to fell, and fells again when it has grown', () => {
    const { world, player, cell } = setup(['..f.', '....', '....']);
    build(world, 'p1', 'woodcutter', 0, 1);
    player.research.push('replanting');
    toggleAutoPlant(world, 'p1', 1);
    player.stock.wood = 0;
    // Felling down to the sustainable 2 wood: six units, then nothing is left to fell.
    advance(world, 60_000);
    expect(woodAt(world, cell(2, 0))).toBe(2);
    expect(player.stock.wood).toBe(6);
    advance(world, 200);
    const woodcutter = world.buildings[0] as Producer;
    expect(woodcutter.plantingMs).toBeGreaterThan(0);
    expect(player.stock.wood).toBe(5); // 1 wood for the planting
    // The nearest free clearing: a cell next to the footprint, not the forest cell.
    const planted = Object.keys(world.forest).map(Number).filter((c) => world.forest[c]!.plantMs !== undefined);
    expect(planted).toHaveLength(1);
    expect(planted[0]).not.toBe(cell(2, 0));
    advance(world, PLANTING_MS);
    expect(woodAt(world, planted[0]!)).toBe(4);
  });

  it('plants a felled cell as soon as it is bare, while other forest is still there (#53)', () => {
    const { world, player, cell } = setup(['.ff.', '....', '....']);
    build(world, 'p1', 'woodcutter', 0, 1);
    player.research.push('replanting');
    toggleAutoPlant(world, 'p1', 1);
    toggleFullCut(world, 'p1', 1);
    player.stock.wood = 0;
    // Felling the nearer forest cell bare, then it is planted at once, not open meadow.
    for (let i = 0; i < 200 && !(world.buildings[0] as Producer).plantingMs; i++) advance(world, 500);
    const planted = Object.keys(world.forest).map(Number).filter((c) => world.forest[c]!.plantMs !== undefined);
    expect(planted).toEqual([cell(1, 0)]);
    expect(woodAt(world, cell(2, 0))).toBeGreaterThan(0);
  });

  it('does not plant when switched off, or without wood', () => {
    const { world, player } = setup(['....', '....', '....']);
    build(world, 'p1', 'woodcutter', 0, 0);
    player.research.push('replanting');
    player.stock.wood = 3;
    advance(world, 1_000);
    expect((world.buildings[0] as Producer).plantingMs).toBeFalsy();
    toggleAutoPlant(world, 'p1', 1);
    player.stock.wood = 0;
    advance(world, 1_000);
    expect((world.buildings[0] as Producer).plantingMs).toBeFalsy();
    player.stock.wood = 3;
    advance(world, 1_000);
    expect((world.buildings[0] as Producer).plantingMs).toBeGreaterThan(0);
    expect(player.stock.wood).toBe(2);
  });
});

function togglePauseOf(world: World): void {
  (world.buildings[0] as Producer).paused = true;
}

// --- Reserves, priority, caravan post ------------------------------------------------

const TOWN = [
  '^^..........',
  '^^..........',
  '............',
  '............',
  '............',
  '............',
  '============',
  '~~~~~~~~~~~~',
  '~~~~~~~~~~~~',
];

function town(libraryLevel: number) {
  const world = worldFrom(TOWN);
  const player = addPlayer(world, 'p1', 'Ann', '#fff');
  // These tests are about other rules: the player's territory covers the whole test map.
  player.home = { x: world.width / 2, y: world.height / 2 };
  player.stock = { ...EMPTY_STOCK, wood: 1000, stone: 1000, money: 20000, boards: 500, nails: 500, tiles: 500, windows: 500, paper: 100 };
  player.libraryOpen = true;
  build(world, 'p1', 'library', 2, 0);
  for (let l = 1; l < libraryLevel; l++) upgrade(world, 'p1', 1);
  return { world, player };
}

describe('storage reserves', () => {
  it('does not hold back workshops: the reserve only protects against selling', () => {
    const { world, player } = town(2);
    research(world, 'p1', 'sawmill');
    build(world, 'p1', 'sawmill', 4, 2);
    player.stock.wood = 5;
    player.stock.boards = 0;
    expect(setReserve(world, 'p1', 'wood', 50)).toEqual({ ok: true });
    advance(world, 8_000);
    expect(player.stock).toMatchObject({ wood: 3, boards: 1 });
  });

  it('auto-sells only above the higher of reserve and market minimum', () => {
    const { world, player } = town(1);
    research(world, 'p1', 'coastalTrade');
    build(world, 'p1', 'harbor', 4, 5);
    Object.assign(player.stock, { stone: 30, money: 0 });
    setReserve(world, 'p1', 'stone', 20);
    setAutoSell(world, 'p1', [{ resource: 'stone', keep: 10, max: 0 }]);
    advance(world, TRADER_FIRST_VISIT_MS);
    expect(player.stock.stone).toBe(20);
  });

  it('lets manual building use the reserve', () => {
    const { world, player } = town(1);
    player.stock.wood = 12;
    setReserve(world, 'p1', 'wood', 100);
    expect(build(world, 'p1', 'quarry', 0, 2)).toEqual({ ok: true });
  });
});

describe('workshop priority', () => {
  it('serves the workshop with priority first when an ingredient is short', () => {
    const { world, player } = town(3);
    research(world, 'p1', 'sawmill');
    research(world, 'p1', 'papermill');
    build(world, 'p1', 'sawmill', 4, 2);
    build(world, 'p1', 'papermill', 6, 2);
    expect(togglePriority(world, 'p1', 3)).toEqual({ ok: true });
    Object.assign(player.stock, { wood: 2, boards: 0, paper: 0 });
    advance(world, 12_000);
    expect(player.stock).toMatchObject({ paper: 1, boards: 0 });
    expect(togglePriority(world, 'p1', 1).ok).toBe(false); // the library is no workshop
  });
});

describe('caravan post', () => {
  it('is researched at library 1 and trades inland with half the supply', () => {
    const { world, player } = town(1);
    expect(build(world, 'p1', 'caravan', 4, 2)).toEqual({ ok: false, error: 'Research Caravan post in the library' });
    research(world, 'p1', 'caravanPost');
    expect(build(world, 'p1', 'caravan', 4, 2)).toEqual({ ok: true });
    expect(build(world, 'p1', 'caravan', 6, 2)).toEqual({ ok: false, error: 'You already have a caravan post' });
    // The wagon's 2×2 space lies west of the post and is reserved.
    expect(world.buildings[1]).toMatchObject({ type: 'caravan', dir: 'w' });
    expect(buildingAt(world, 2, 3)).toBe(world.buildings[1]);
    expect(checkPlacement(world, 'house', 2, 2)).toEqual({ ok: false, error: 'Space is taken' });
    advance(world, TRADER_FIRST_VISIT_MS);
    expect(player.traders.caravan).toMatchObject({ docked: true, at: 'caravan', budget: 65, stock: { wood: 10, boards: 5 } });
    expect(player.traders.caravan!.stock.iron).toBeUndefined();
    player.stock.boards = 0;
    expect(trade(world, 'p1', 'boards', 1)).toEqual({ ok: true });
    expect(upgrade(world, 'p1', 2)).toEqual({ ok: false, error: 'Research Caravan routes in the library' });
  });

  it('goes up to level 5 like every building and then trades every good', () => {
    expect(costFor('caravan', 5)).toEqual(CARAVAN_LEVELS[5]!.cost);
    expect(techForLevel('caravan', 5)).toBe('caravanGuild');
    const offer = traderOffer('caravan', 5);
    expect(offer.budget).toBe(CARAVAN_LEVELS[5]!.budget);
    expect(Object.keys(offer.stock).sort()).toEqual(Object.keys(traderOffer('harbor', 5).stock).sort());
  });

  it('has its own trader next to the harbor market: both get visits, each on its own rhythm (#52)', () => {
    const { world, player } = town(2);
    research(world, 'p1', 'caravanPost');
    research(world, 'p1', 'coastalTrade');
    build(world, 'p1', 'caravan', 4, 2);
    advance(world, 10_000);
    build(world, 'p1', 'harbor', 4, 5);
    advance(world, TRADER_FIRST_VISIT_MS - 10_000);
    expect(player.traders.caravan).toMatchObject({ docked: true, budget: 65 });
    expect(player.traders.harbor!.docked).toBe(false);
    advance(world, 10_000);
    expect(player.traders.harbor).toMatchObject({ docked: true, budget: 120 });
    // Trading with both, each by its route; without one the harbor's trader serves first.
    player.stock.wood = 5;
    expect(trade(world, 'p1', 'wood', -1, 'caravan')).toEqual({ ok: true });
    expect(player.traders.caravan!.budget).toBe(65 - TRADE_GOODS.wood!.sell);
    expect(trade(world, 'p1', 'wood', -1)).toEqual({ ok: true });
    expect(player.traders.harbor!.budget).toBe(120 - TRADE_GOODS.wood!.sell);
  });

  it('loses its trader when demolished; a new post brings a new one', () => {
    const { world, player } = town(1);
    research(world, 'p1', 'caravanPost');
    build(world, 'p1', 'caravan', 4, 2);
    expect(player.traders.caravan).toBeDefined();
    expect(demolish(world, 'p1', world.buildings[1]!.id)).toEqual({ ok: true });
    advance(world, 1000);
    expect(player.traders.caravan).toBeUndefined();
  });

  it('pays more with every level (#52)', () => {
    expect([1, 2, 3, 4, 5].map((l) => traderOffer('harbor', l).budget)).toEqual([120, 180, 270, 400, 600]);
    expect([1, 2, 3, 4, 5].map((l) => traderOffer('caravan', l).budget)).toEqual([65, 100, 150, 225, 340]);
  });
});

describe('old saves', () => {
  it('give trade posts a berth on a side that fits', () => {
    const world = worldFrom(TOWN);
    world.players = [{ id: 'p1', name: 'Old', color: '#000', stock: { wood: 1 } } as unknown as Player];
    world.buildings = [
      { id: 1, owner: 'p1', x: 4, y: 5, level: 1, type: 'harbor' },
      { id: 2, owner: 'p1', x: 6, y: 2, level: 1, type: 'caravan' },
    ];
    upgradeSavedWorld(world);
    expect(world.buildings.map((b) => (b as { dir?: string }).dir)).toEqual(['s', 'w']);
  });

  it('move the trader from the harbor to its owner, and give the caravan post its own (#52)', () => {
    const { forest: _forest, ...rest } = worldFrom(TOWN);
    const world = rest as World;
    world.players = [{ id: 'p1', name: 'Old', color: '#000', stock: { wood: 1 } } as unknown as Player];
    world.buildings = [
      {
        id: 1, owner: 'p1', x: 4, y: 5, level: 2, type: 'harbor',
        trader: { docked: true, timerMs: 5000, stock: { wood: 3 }, budget: 50 },
      },
      { id: 2, owner: 'p1', x: 6, y: 2, level: 1, type: 'caravan' },
    ];
    const upgraded = upgradeSavedWorld(world as World);
    expect(upgraded.forest).toEqual({});
    expect(upgraded.players[0]!.traders.harbor).toMatchObject({ docked: true, at: 'harbor', budget: 50 });
    expect(upgraded.players[0]!.traders.caravan).toMatchObject({ docked: false, at: 'caravan' });
    expect(upgraded.players[0]).not.toHaveProperty('route');
    expect(upgraded.buildings[0]).not.toHaveProperty('trader');
  });

  it('keep the one trader of 1.6 at its post and give the other post one (#52)', () => {
    const world = worldFrom(TOWN);
    const old = { docked: true, at: 'caravan', timerMs: 5000, stock: { wood: 3 }, budget: 40 };
    world.players = [{ id: 'p1', name: 'Old', color: '#000', stock: { wood: 1 }, trader: old, route: 'harbor' } as unknown as Player];
    world.buildings = [
      { id: 1, owner: 'p1', x: 4, y: 5, level: 1, type: 'harbor' },
      { id: 2, owner: 'p1', x: 6, y: 2, level: 1, type: 'caravan' },
    ];
    const [player] = upgradeSavedWorld(world).players;
    expect(player!.traders.caravan).toMatchObject({ docked: true, budget: 40 });
    expect(player!.traders.harbor).toMatchObject({ docked: false, at: 'harbor' });
    expect(player).not.toHaveProperty('trader');
  });
});
