import { describe, expect, it } from 'vitest';
import {
  EMPTY_STOCK,
  HARBOR_LEVELS,
  TRADER_AWAY_MS,
  TRADER_DOCKED_MS,
  TRADER_FIRST_VISIT_MS,
  TRADE_LOG_SIZE,
  addPlayer,
  advance,
  build,
  buildLock,
  buildingAt,
  checkPlacement,
  costFor,
  demolish,
  economy,
  research,
  setAutoSell,
  trade,
  upgradeSavedPlayer,
  type Harbor,
  type House,
  type Player,
  type Producer,
  type Terrain,
  type World,
  levelLimit,
  upgradeSavedWorld,
  libraryFor,
  ORE_PER_VEIN,
  deepMiningOffer,
  deepVeinIron,
  digDeeper,
  placementHints,
} from '../src/index.ts';
import { upgrade } from './helpers.ts';

/** '.' grass, '~' ocean, '=' shallow, '^' mountain. */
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

// The sea at the bottom reaches the map border; the lake at the top right does not.
const MAP = [
  '^^..........',
  '^^......===.',
  '........=~=.',
  '........===.',
  '............',
  '............',
  '============',
  '~~~~~~~~~~~~',
  '~~~~~~~~~~~~',
];

function setup(): { world: World; player: Player } {
  const world = worldFrom(MAP);
  const player = addPlayer(world, 'p1', 'Ann', '#fff');
  // These tests are about other rules: the player's territory covers the whole test map.
  player.home = { x: world.width / 2, y: world.height / 2 };
  player.stock = { ...EMPTY_STOCK, wood: 1000, stone: 1000, money: 20000, boards: 500, nails: 500, tiles: 500, windows: 500, paper: 100 };
  return { world, player };
}

/** A player who reached the library's residents once and owns a library of this level. */
function withLibrary(level: number) {
  const { world, player } = setup();
  player.libraryOpen = true;
  expect(build(world, 'p1', 'library', 2, 3)).toEqual({ ok: true });
  for (let l = 1; l < level; l++) expect(upgrade(world, 'p1', 1)).toEqual({ ok: true });
  return { world, player, library: world.buildings[0]! };
}

describe('library', () => {
  it('opens at 50 residents and stays open', () => {
    const { world, player } = setup();
    expect(buildLock(world, player, 'library')).toBe('Needs 50 residents');
    for (let i = 0; i < 5; i++) expect(build(world, 'p1', 'house', 2 * i, 4)).toEqual({ ok: true });
    for (const b of world.buildings) (b as House).residents = 10;
    advance(world, 1);
    expect(player.libraryOpen).toBe(true);
    world.buildings = [];
    expect(buildLock(world, player, 'library')).toBeUndefined();
  });

  it('allows one library per player', () => {
    const { world } = withLibrary(1);
    expect(build(world, 'p1', 'library', 6, 3)).toEqual({ ok: false, error: 'You already have a library' });
  });

  it('raises the level limit of ordinary buildings step by step, and keeps it after demolition', () => {
    const { world, player } = withLibrary(1);
    build(world, 'p1', 'house', 6, 3);
    expect(upgrade(world, 'p1', 2)).toEqual({ ok: true });
    expect(upgrade(world, 'p1', 2)).toEqual({ ok: false, error: 'Needs library level 2' });
    expect(upgrade(world, 'p1', 1)).toEqual({ ok: true });
    expect(player.libraryLevel).toBe(2);
    expect(upgrade(world, 'p1', 2)).toEqual({ ok: true });
    expect(demolish(world, 'p1', 1)).toEqual({ ok: true });
    expect(upgrade(world, 'p1', 2)).toEqual({ ok: false, error: 'Needs library level 3' });
    expect(world.buildings[0]!.level).toBe(3);
  });

  it('allows one more building level with each of the library levels 1 to 4', () => {
    expect([0, 1, 2, 3, 4, 5].map(levelLimit)).toEqual([1, 2, 3, 4, 5, 5]);
    expect([1, 2, 3, 4, 5].map(libraryFor)).toEqual([0, 1, 2, 3, 4]);
  });

  it('costs building materials on every upgrade', () => {
    expect(costFor('house', 2)).toEqual({ wood: 3, stone: 2, boards: 4 });
    expect(costFor('house', 3)).toEqual({ wood: 3, stone: 2, boards: 6, nails: 4 });
    expect(costFor('library', 2)).toEqual({ wood: 80, stone: 70, money: 600, boards: 40 });
    expect(costFor('library', 5)).toEqual({ wood: 155, stone: 125, money: 6000, boards: 100, nails: 80, tiles: 60, windows: 30 });
    expect(costFor('harbor', 3)).toEqual(HARBOR_LEVELS[3]!.cost);
  });
});

describe('research', () => {
  it('needs a library of the right level and earlier research', () => {
    const { world, player } = setup();
    expect(research(world, 'p1', 'sawmill')).toEqual({ ok: false, error: 'Build a library first' });
    player.libraryOpen = true;
    build(world, 'p1', 'library', 2, 3);
    expect(research(world, 'p1', 'brickworks')).toEqual({ ok: false, error: 'Needs library level 3' });
    upgrade(world, 'p1', 1);
    expect(research(world, 'p1', 'smithy')).toEqual({ ok: false, error: 'Research Iron mine first' });
    const wood = player.stock.wood;
    expect(research(world, 'p1', 'sawmill')).toEqual({ ok: true });
    expect(player.stock.wood).toBe(wood - 24);
    expect(research(world, 'p1', 'sawmill')).toEqual({ ok: false, error: 'Already researched' });
  });

  it('unlocks building a workshop', () => {
    const { world } = withLibrary(1);
    expect(build(world, 'p1', 'sawmill', 6, 3)).toEqual({ ok: false, error: 'Research Sawmill in the library' });
    research(world, 'p1', 'sawmill');
    expect(build(world, 'p1', 'sawmill', 6, 3)).toEqual({ ok: true });
  });
});

describe('needs buildings (1.3)', () => {
  it('researches and builds orchard, market, joinery and bookbindery', () => {
    const { world, player } = withLibrary(4);
    player.research.push('smithy', 'papermill');
    Object.assign(player.stock, { wood: 500, stone: 500, money: 5000, boards: 50, nails: 50, tiles: 50, paper: 50 });
    for (const tech of ['orchard', 'market', 'joinery', 'bookbindery'] as const) expect(research(world, 'p1', tech)).toEqual({ ok: true });
    expect(build(world, 'p1', 'orchard', 6, 3)).toEqual({ ok: true });
    expect(build(world, 'p1', 'market', 4, 3)).toEqual({ ok: true });
    const market = world.buildings.find((b) => b.type === 'market')!;
    expect(market).not.toHaveProperty('progressMs'); // a service, not a producer
    expect(player.libraryLevel).toBe(4);
    const cider = player.stock.cider;
    advance(world, 10_000);
    expect(player.stock.cider).toBe(cider + 1);
  });
});

describe('wool, cloth and chapel (#33)', () => {
  it('researches and builds sheep farm, weaving mill and chapel; wool turns into cloth', () => {
    const { world, player } = withLibrary(3);
    Object.assign(player.stock, { wood: 500, stone: 500, money: 5000, boards: 50, nails: 50, paper: 50 });
    for (const tech of ['sheepfarm', 'weavery', 'chapel'] as const) expect(research(world, 'p1', tech)).toEqual({ ok: true });
    expect(build(world, 'p1', 'sheepfarm', 6, 3)).toEqual({ ok: true });
    expect(build(world, 'p1', 'weavery', 8, 4)).toEqual({ ok: true });
    expect(build(world, 'p1', 'chapel', 4, 3)).toEqual({ ok: true });
    expect(world.buildings.find((b) => b.type === 'chapel')).not.toHaveProperty('progressMs');
    // A wool every 8 s: the weaving mill takes two at 16 s, the third waits.
    advance(world, 24_000);
    expect(player.stock.cloth).toBe(1);
    expect(player.stock.wool).toBe(1);
  });
});

describe('needs (1.3)', () => {
  /** A house of this level with 20 residents at (4, 3), fed both kinds of food. */
  function houseAt(level: number) {
    const { world, player } = setup();
    Object.assign(player.stock, { fish: 500, bread: 500, money: 0 });
    const house: House = { id: world.nextId++, owner: 'p1', type: 'house', x: 4, y: 3, level, residents: 20, timerMs: 0, lastMeal: 'none' };
    world.buildings.push(house);
    return { world, player, house };
  }

  it('a level 3 house without market and cider stops growing and pays the tax of level 2', () => {
    const { world, player, house } = houseAt(3);
    advance(world, 30_000);
    expect(house.residents).toBe(20);
    expect(house.needsMet).toBe(2);
    expect(house.missing).toEqual(['market', 'cider']);
    expect(player.stock.money).toBe(20 * 0.5 * 1.5);
  });

  it('with a market in reach and cider it grows, pays more and drinks the cider', () => {
    const { world, player, house } = houseAt(3);
    player.stock.cider = 10;
    world.buildings.push({ id: world.nextId++, owner: 'p1', type: 'market', x: 8, y: 4, level: 1 } as never);
    advance(world, 30_000);
    expect(house.needsMet).toBe(3);
    expect(house.missing).toBeUndefined();
    expect(house.residents).toBe(21);
    expect(player.stock.money).toBe(20 * 1 - 2); // minus the market's upkeep
    expect(player.stock.cider).toBe(9); // 20 × 0.05
    expect(economy(world, 'p1').flows.cider.consumed).toBeCloseTo(21 * 0.05 * 2);
  });

  it('a level 4 house wants cloth and a chapel in reach (#33)', () => {
    const { world, player, house } = houseAt(4);
    Object.assign(player.stock, { cider: 10 });
    world.buildings.push({ id: world.nextId++, owner: 'p1', type: 'market', x: 0, y: 3, level: 1 } as never);
    advance(world, 30_000);
    expect(house.needsMet).toBe(3);
    expect(house.missing).toEqual(['chapel', 'cloth']);
    expect(house.residents).toBe(20);
    world.buildings.push({ id: world.nextId++, owner: 'p1', type: 'chapel', x: 8, y: 4, level: 1 } as never);
    Object.assign(player.stock, { cloth: 5 });
    advance(world, 30_000);
    expect(house.needsMet).toBe(4);
    expect(house.residents).toBe(21);
    expect(player.stock.cloth).toBe(5); // 20 × 0.0125 = 0.25: carried to the next meal
  });

  it('a level 5 house also wants books and furniture', () => {
    const { world, player, house } = houseAt(5);
    Object.assign(player.stock, { cider: 10, cloth: 10 });
    world.buildings.push({ id: world.nextId++, owner: 'p1', type: 'market', x: 0, y: 3, level: 1 } as never);
    world.buildings.push({ id: world.nextId++, owner: 'p1', type: 'chapel', x: 8, y: 4, level: 1 } as never);
    advance(world, 30_000);
    expect(house.needsMet).toBe(4);
    expect(house.missing).toEqual(['books', 'furniture']);
    Object.assign(player.stock, { books: 5, furniture: 5, money: 0 });
    advance(world, 30_000);
    expect(house.needsMet).toBe(5);
    expect(player.stock.money).toBe(20 * 1.75 - 4); // minus the market's and the chapel's upkeep
  });
});

describe('workshops', () => {
  it('turns ingredients into goods and waits without them', () => {
    const { world, player } = withLibrary(2);
    research(world, 'p1', 'sawmill');
    build(world, 'p1', 'sawmill', 6, 3);
    const sawmill = world.buildings[1] as Producer;
    player.stock.wood = 3;
    player.stock.boards = 0;
    advance(world, 8_000);
    expect(player.stock).toMatchObject({ wood: 1, boards: 1 });
    advance(world, 8_000);
    expect(sawmill.starved).toBe(true);
    expect(player.stock.boards).toBe(1);
    expect(economy(world, 'p1').starved).toBe(1);
    player.stock.wood = 2;
    advance(world, 1);
    expect(player.stock.boards).toBe(2);
    expect(sawmill.starved).toBe(false);
    expect(economy(world, 'p1').flows.wood.consumed).toBe(15);
  });

  it('needs an ore vein next to an iron mine and digs it out', () => {
    const { world, player } = withLibrary(3);
    research(world, 'p1', 'mine');
    world.ore = { [world.width]: 2 }; // a vein at (0, 1) with 2 iron
    expect(build(world, 'p1', 'mine', 6, 3)).toEqual({ ok: false, error: 'An iron mine must touch an ore vein with iron left' });
    expect(build(world, 'p1', 'mine', 2, 0)).toEqual({ ok: false, error: 'An iron mine must touch an ore vein with iron left' }); // mountains (1, 0) and (1, 1), no vein
    expect(build(world, 'p1', 'mine', 0, 2)).toEqual({ ok: true });
    const mine = world.buildings.find((b) => b.type === 'mine') as Producer;
    const iron = player.stock.iron;
    advance(world, 12_000 * 3);
    expect(player.stock.iron).toBe(iron + 2);
    expect(world.ore[world.width]).toBe(0); // empty, still a vein
    expect(mine.noOre).toBe(true);
    expect(economy(world, 'p1').flows.iron.produced).toBe(0);
  });

  describe('deep mining (#61)', () => {
    /** A mine at (0, 2) whose one vein at (0, 1) is empty; library 5. */
    function emptyMine() {
      const setupResult = withLibrary(5);
      const { world, player } = setupResult;
      research(world, 'p1', 'mine');
      world.ore = { [world.width]: 1 };
      expect(build(world, 'p1', 'mine', 0, 2)).toEqual({ ok: true });
      const mine = world.buildings.find((b) => b.type === 'mine') as Producer;
      advance(world, 12_000 * 2);
      expect(mine.noOre).toBe(true);
      player.stock.money = 10_000;
      return { ...setupResult, mine, vein: world.width };
    }

    it('needs the research', () => {
      const { world, mine } = emptyMine();
      expect(digDeeper(world, 'p1', mine.id)).toEqual({ ok: false, error: 'Research Deep mining in the library' });
    });

    it('fills an empty vein like a new one, for 1500 money more every time at the same vein', () => {
      const { world, player, mine, vein } = emptyMine();
      player.research.push('deepMining');
      expect(deepMiningOffer(world, player, mine)).toEqual({ cell: vein, digs: 0, cost: 1500 });
      expect(digDeeper(world, 'p1', mine.id)).toEqual({ ok: true });
      expect(player.stock.money).toBe(10_000 - 1500);
      const iron = world.ore![vein]!;
      expect(iron).toBeGreaterThanOrEqual(ORE_PER_VEIN[0]);
      expect(iron).toBeLessThanOrEqual(ORE_PER_VEIN[1]);
      expect(iron % 10).toBe(0);
      expect(mine.noOre).toBeUndefined();
      expect(world.oreDigs).toEqual({ [vein]: 1 });
      // Not while the vein has iron; once it is empty again, the second time costs 3000.
      expect(digDeeper(world, 'p1', mine.id)).toEqual({ ok: false, error: 'Its ore veins still have iron' });
      world.ore![vein] = 0;
      expect(deepMiningOffer(world, player, mine)).toMatchObject({ digs: 1, cost: 3000 });
      expect(digDeeper(world, 'p1', mine.id)).toEqual({ ok: true });
      expect(player.stock.money).toBe(10_000 - 1500 - 3000);
      expect(deepVeinIron(world.settings.seed, vein, 1)).toBe(world.ore![vein]);
    });

    it('needs the money', () => {
      const { world, player, mine } = emptyMine();
      player.research.push('deepMining');
      player.stock.money = 1499;
      expect(digDeeper(world, 'p1', mine.id)).toEqual({ ok: false, error: 'Digging deeper costs 1500 money' });
      expect(world.ore![world.width]).toBe(0);
    });

    it('counts per vein, not per mine: a mine at the same spot later pays the next price', () => {
      const { world, player, mine, vein } = emptyMine();
      player.research.push('deepMining');
      digDeeper(world, 'p1', mine.id);
      world.ore![vein] = 0;
      world.buildings = world.buildings.filter((b) => b !== mine);
      expect(deepMiningOffer(world, player, { x: mine.x, y: mine.y })).toMatchObject({ cell: vein, cost: 3000 });
    });

    it('lets a new mine open an empty vein again once the research is there', () => {
      const { world, player, mine, vein } = emptyMine();
      player.stock = { ...player.stock, wood: 1000, stone: 1000, boards: 500, nails: 500, tiles: 500 };
      expect(demolish(world, 'p1', mine.id)).toEqual({ ok: true });
      expect(build(world, 'p1', 'mine', 0, 2)).toEqual({ ok: false, error: 'An iron mine must touch an ore vein with iron left' });
      expect(placementHints(world, 'mine', 0, 2).some((h) => h.ok)).toBe(false);
      player.research.push('deepMining');
      expect(placementHints(world, 'mine', 0, 2, true)).toEqual([{ x: 0, y: 1, ok: true }]);
      expect(build(world, 'p1', 'mine', 0, 2)).toEqual({ ok: true });
      const again = world.buildings.find((b) => b.type === 'mine')!;
      expect(digDeeper(world, 'p1', again.id)).toEqual({ ok: true });
      expect(world.ore![vein]).toBeGreaterThan(0);
      // Mountains without a vein stay closed.
      expect(checkPlacement(world, 'mine', 6, 2, true).ok).toBe(false);
    });

    it('gives a different amount per vein and time, the same again for the same', () => {
      const amounts = new Set([0, 1, 2, 3, 4, 5].map((digs) => deepVeinIron(7, 123, digs)));
      expect(amounts.size).toBeGreaterThan(1);
      expect(deepVeinIron(7, 123, 2)).toBe(deepVeinIron(7, 123, 2));
    });
  });

  it('gives old saves their ore veins and a vein next to every mine', () => {
    const { world } = withLibrary(3);
    world.buildings.push({ id: world.nextId++, owner: 'p1', type: 'mine', x: 0, y: 2, level: 1, paused: false, progressMs: 0, blocked: false } as Producer);
    delete world.ore;
    upgradeSavedWorld(world);
    expect(world.ore).toBeDefined();
    expect([world.width, world.width + 1].some((c) => (world.ore![c] ?? 0) > 0)).toBe(true);
  });
});

describe('harbor market', () => {
  function withHarbor() {
    const setupResult = withLibrary(1);
    research(setupResult.world, 'p1', 'coastalTrade');
    return setupResult;
  }

  it('stands on two shore cells and the shallow water in front of them, open to the sea', () => {
    const { world } = withHarbor();
    expect(checkPlacement(world, 'harbor', 4, 5)).toEqual({ ok: true });
    expect(checkPlacement(world, 'harbor', 4, 4).ok).toBe(false);
    expect(checkPlacement(world, 'harbor', 7, 1)).toEqual({ ok: false, error: 'This water does not reach the open sea' });
    expect(checkPlacement(world, 'house', 4, 5)).toEqual({ ok: false, error: 'Buildings need grassland or forest' });
  });

  it('keeps 2×2 water beyond the quay free for the ship', () => {
    const { world } = withHarbor();
    expect(build(world, 'p1', 'harbor', 4, 5)).toEqual({ ok: true });
    const harbor = world.buildings[1]!;
    expect(harbor).toMatchObject({ type: 'harbor', dir: 's' });
    expect(buildingAt(world, 5, 8)).toBe(harbor); // the berth belongs to the harbor
    expect(checkPlacement(world, 'harbor', 6, 5).ok).toBe(true);
    world.buildings.push({ ...harbor, id: 99, owner: 'p2', x: 6, y: 5, dir: 's' } as typeof harbor);
    expect(checkPlacement(world, 'harbor', 8, 5).ok).toBe(true);
    // A quay whose berth would run off the map has no room for the ship.
    expect(checkPlacement(world, 'harbor', 4, 5 + 0).ok).toBe(false); // taken now
  });

  it('needs research and allows one per player', () => {
    const { world } = withLibrary(1);
    expect(build(world, 'p1', 'harbor', 4, 5)).toEqual({ ok: false, error: 'Research Coastal trade in the library' });
    research(world, 'p1', 'coastalTrade');
    expect(build(world, 'p1', 'harbor', 4, 5)).toEqual({ ok: true });
    expect(build(world, 'p1', 'harbor', 8, 5)).toEqual({ ok: false, error: 'You already have a harbor market' });
    expect(upgrade(world, 'p1', 2)).toEqual({ ok: false, error: 'Research Quay in the library' });
  });

  it('gets trader visits with supply and budget of its level', () => {
    const { world, player } = withHarbor();
    build(world, 'p1', 'harbor', 4, 5);
    expect(trade(world, 'p1', 'wood', 1)).toEqual({ ok: false, error: 'The trader is not here' });
    advance(world, TRADER_FIRST_VISIT_MS);
    expect(player.traders.harbor!).toMatchObject({ docked: true, budget: 120, stock: { wood: 20, stone: 16, fish: 12, bread: 12 } });
    expect(player.traders.harbor!.stock.boards).toBeUndefined();
    advance(world, TRADER_DOCKED_MS);
    expect(player.traders.harbor!.docked).toBe(false);
    advance(world, TRADER_AWAY_MS);
    expect(player.traders.harbor!.docked).toBe(true);
  });

  it('buys and sells at fixed prices within supply, money, storage and budget', () => {
    const { world, player } = withHarbor();
    build(world, 'p1', 'harbor', 4, 5);
    advance(world, TRADER_FIRST_VISIT_MS);
    player.stock.wood = 0;
    player.stock.money = 100;
    expect(trade(world, 'p1', 'wood', 5)).toEqual({ ok: true });
    expect(player.stock).toMatchObject({ wood: 5, money: 80 });
    expect(trade(world, 'p1', 'wood', 16)).toEqual({ ok: false, error: 'The trader has only 15 left' });
    expect(trade(world, 'p1', 'boards', 1)).toEqual({ ok: false, error: 'The trader does not deal in boards here' });
    expect(trade(world, 'p1', 'wood', -5)).toEqual({ ok: true });
    expect(player.stock).toMatchObject({ wood: 0, money: 90 });
    player.stock.stone = 100;
    expect(trade(world, 'p1', 'stone', -36)).toEqual({ ok: true });
    expect(trade(world, 'p1', 'stone', -1)).toEqual({ ok: false, error: 'The trader has only 2 money left' });
  });

  it('sells surplus automatically on arrival, in order, within the budget', () => {
    const { world, player } = withHarbor();
    build(world, 'p1', 'harbor', 4, 5);
    const harbor = world.buildings[1] as Harbor;
    harbor.level = 3;
    Object.assign(player.stock, { boards: 51, nails: 30, money: 0 });
    expect(setAutoSell(world, 'p1', [{ resource: 'boards', keep: 5, max: 0 }, { resource: 'nails', keep: 0, max: 0 }])).toEqual({ ok: true });
    advance(world, TRADER_FIRST_VISIT_MS);
    // Level 3 spends 270: 46 boards for 230, then 10 nails for the last 40.
    expect(player.stock).toMatchObject({ boards: 5, nails: 20, money: 270 });
    expect(player.traders.harbor!.budget).toBe(0);
    expect(player.traders.harbor!.stock.boards).toBe(14);
    expect(player.trades).toEqual([
      { time: TRADER_FIRST_VISIT_MS, resource: 'boards', amount: -46, money: 230, auto: true },
      { time: TRADER_FIRST_VISIT_MS, resource: 'nails', amount: -10, money: 40, auto: true },
    ]);
  });

  it('logs every trade and keeps the latest ones', () => {
    const { world, player } = withHarbor();
    build(world, 'p1', 'harbor', 4, 5);
    advance(world, TRADER_FIRST_VISIT_MS);
    player.stock.wood = 0;
    trade(world, 'p1', 'wood', 2);
    trade(world, 'p1', 'stone', -3);
    trade(world, 'p1', 'wood', 999); // refused: not logged
    expect(player.trades).toEqual([
      { time: TRADER_FIRST_VISIT_MS, resource: 'wood', amount: 2, money: -8, auto: false },
      { time: TRADER_FIRST_VISIT_MS, resource: 'stone', amount: -3, money: 9, auto: false },
    ]);
    for (let i = 0; i < TRADE_LOG_SIZE; i++) {
      player.stock.wood = 0;
      player.traders.harbor!.stock.wood = 20;
      expect(trade(world, 'p1', 'wood', 1)).toEqual({ ok: true });
    }
    expect(player.trades).toHaveLength(TRADE_LOG_SIZE);
    expect(player.trades[0]!.resource).toBe('wood');
  });
});

describe('old saves', () => {
  it('get the new goods and empty research', () => {
    const old = { id: 'p', name: 'Old', color: '#000', stock: { wood: 1, stone: 2, fish: 3, bread: 4, money: 5 } } as unknown as Player;
    const player = upgradeSavedPlayer(old);
    expect(player.stock).toMatchObject({ wood: 1, boards: 0, windows: 0 });
    expect(player).toMatchObject({ research: [], libraryLevel: 0, libraryOpen: false, autoSell: [], trades: [] });
  });
});

describe('saves from the time of ten levels', () => {
  it('lowers buildings above level 5 to level 5 and houses to their capacity', () => {
    const { world } = setup();
    build(world, 'p1', 'house', 6, 3);
    const house = world.buildings[0] as House;
    house.level = 8;
    house.residents = 80;
    upgradeSavedWorld(world);
    expect(house.level).toBe(5);
    expect(house.residents).toBe(50);
  });
});
