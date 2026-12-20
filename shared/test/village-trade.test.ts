import { describe, expect, it } from 'vitest';
import {
  MONEY_PER_REPUTATION,
  REPUTATION_MAX,
  VILLAGE_BUDGET,
  VILLAGE_NEED_PERIOD_MS,
  VILLAGE_TRADER_AWAY_MS,
  VILLAGE_TRADER_DOCKED_MS,
  VILLAGE_TRADER_FIRST_MS,
  addPlayer,
  collectNews,
  createWorld,
  placeVillage,
  runVillageTraders,
  villageNeeds,
  villagePrice,
  villageTrade,
  type Building,
  type World,
} from '../src/index.ts';
import { upgrade } from './helpers.ts';

function setup(withPost = true) {
  const world: World = createWorld({ seed: 4, mapType: 'land', mapSize: 'small', start: 'much', peopleGoal: 0, goldGoal: 0 });
  placeVillage(world);
  const ann = addPlayer(world, 'ann', 'Ann', '#e5484d');
  ann.stock.money = 5000;
  if (withPost) world.buildings.push({ id: world.nextId++, owner: 'ann', type: 'caravan', x: 1, y: 1, level: 1 } as Building);
  const arrive = () => runVillageTraders(world, VILLAGE_TRADER_FIRST_MS);
  return { world, ann, arrive };
}

describe("the village's trader (#24)", () => {
  it('visits a trade post in its own rhythm, and only players with one', () => {
    const { world, ann } = setup();
    const { world: w2, ann: bob } = setup(false);
    runVillageTraders(w2, VILLAGE_TRADER_FIRST_MS);
    expect(bob.villageTrader).toBeUndefined();
    runVillageTraders(world, VILLAGE_TRADER_FIRST_MS - 1);
    expect(ann.villageTrader!.docked).toBe(false);
    runVillageTraders(world, 1);
    expect(ann.villageTrader).toMatchObject({ docked: true, budget: VILLAGE_BUDGET, stock: { fish: 15, bread: 15 } });
    runVillageTraders(world, VILLAGE_TRADER_DOCKED_MS);
    expect(ann.villageTrader!.docked).toBe(false);
    runVillageTraders(world, VILLAGE_TRADER_AWAY_MS);
    expect(ann.villageTrader!.docked).toBe(true);
  });

  it('needs two goods that change over time, the same for everyone', () => {
    const { world } = setup();
    const now = villageNeeds(world);
    expect(new Set(now).size).toBe(2);
    expect(villageNeeds(world)).toEqual(now);
    const seen = new Set<string>();
    for (let i = 0; i < 8; i++) {
      world.time = i * VILLAGE_NEED_PERIOD_MS;
      seen.add(villageNeeds(world).join());
    }
    expect(seen.size).toBeGreaterThan(2);
  });

  it('pays more than the ordinary trader for what it needs, sells food cheaper, better with reputation', () => {
    expect(villagePrice('boards', 'sell', 0)).toBe(8); // ordinary trader pays 5
    expect(villagePrice('fish', 'buy', 0)).toBe(4); // ordinary trader asks 5
    expect(villagePrice('boards', 'sell', REPUTATION_MAX)).toBeGreaterThan(villagePrice('boards', 'sell', 0));
    expect(villagePrice('fish', 'buy', REPUTATION_MAX)).toBeLessThanOrEqual(villagePrice('fish', 'buy', 0));
  });

  it('trades only while here and only what the village needs or sells; trading earns reputation', () => {
    const { world, ann, arrive } = setup();
    const [need] = villageNeeds(world) as [string];
    ann.stock[need as 'boards'] = 20;
    expect(villageTrade(world, 'ann', need as 'boards', -5)).toEqual({ ok: false, error: "The village's trader is not here" });
    arrive();
    const price = villagePrice(need as 'boards', 'sell', 0);
    expect(villageTrade(world, 'ann', need as 'boards', -5)).toEqual({ ok: true });
    expect(ann.stock.money).toBe(5000 + 5 * price);
    expect(ann.reputation).toBeCloseTo((5 * price) / MONEY_PER_REPUTATION);
    expect(ann.trades.at(-1)).toMatchObject({ resource: need, amount: -5, money: 5 * price });
    const notNeeded = (['boards', 'nails', 'paper', 'tiles', 'glass', 'iron', 'windows'] as const).find((r) => !villageNeeds(world).includes(r))!;
    expect(villageTrade(world, 'ann', notNeeded, -1)).toMatchObject({ ok: false });
    expect(villageTrade(world, 'ann', 'fish', 3)).toEqual({ ok: true });
    expect(ann.villageTrader!.stock.fish).toBe(12);
    expect(villageTrade(world, 'ann', 'wood', 3)).toEqual({ ok: false, error: 'The village does not sell wood' });
  });

  it('sends the master builder at full reputation: one upgrade for free, once', () => {
    const { world, ann, arrive } = setup();
    collectNews(world);
    arrive();
    ann.reputation = REPUTATION_MAX - 0.1;
    villageTrade(world, 'ann', 'fish', 1);
    expect(ann.masterBuilder).toBe('ready');
    expect(ann.news!.at(-1)!.text).toContain('master builder');
    // Only the cost is free: research and level limits still apply.
    const woodcutter = { id: world.nextId++, owner: 'ann', type: 'woodcutter', x: 6, y: 1, level: 1, paused: false, progressMs: 0, blocked: false } as Building;
    world.buildings.push(woodcutter);
    ann.libraryLevel = 2;
    const stock = { ...ann.stock };
    expect(upgrade(world, 'ann', woodcutter.id, true)).toEqual({ ok: true });
    expect(woodcutter.level).toBe(2);
    expect(ann.stock).toEqual(stock);
    expect(ann.masterBuilder).toBe('used');
    expect(upgrade(world, 'ann', woodcutter.id, true)).toEqual({ ok: false, error: 'The master builder is not with you' });
  });
});
