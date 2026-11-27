import { describe, expect, it } from 'vitest';
import { EMPTY_STOCK, economy, type Building, type World } from '../src/index.ts';

function world(buildings: Building[]): World {
  return {
    settings: { seed: 0, mapType: 'island', mapSize: 'small', start: 'little', peopleGoal: 0, goldGoal: 0 },
    speed: 1,
    width: 10,
    height: 10,
    tiles: Array(100).fill('grass'),
    time: 0,
    nextId: 1,
    players: [{ id: 'a', name: 'A', color: '#000', stock: { ...EMPTY_STOCK }, research: [], libraryLevel: 0, libraryOpen: false, autoSell: [], trades: [], reserve: {}, route: 'harbor' }],
    buildings,
    winner: null,
    forest: {},
  };
}

const producer = (type: 'woodcutter' | 'fishery', level: number, extra: Partial<{ paused: boolean; blocked: boolean; owner: string }> = {}) =>
  ({ id: Math.random(), owner: 'a', x: 0, y: 0, level, type, paused: false, blocked: false, progressMs: 0, ...extra }) as Building;
const house = (residents: number, lastMeal: 'none' | 'hungry' | 'one-kind' | 'both-kinds') =>
  ({ id: Math.random(), owner: 'a', x: 0, y: 0, level: 1, type: 'house', residents, timerMs: 0, lastMeal }) as Building;

describe('economy', () => {
  it('counts what running producers make per minute', () => {
    // Level 1: 10 s per unit = 6 per minute; level 10: 1 s = 60 per minute.
    const e = economy(world([producer('woodcutter', 1), producer('woodcutter', 10), producer('fishery', 1)]), 'a');
    expect(e.flows.wood.produced).toBe(66);
    expect(e.flows.fish.produced).toBe(6);
    expect(e.buildings.woodcutter).toEqual({ count: 2, levels: 11 });
  });

  it('leaves out paused and blocked producers and counts them', () => {
    const e = economy(world([producer('woodcutter', 1, { paused: true }), producer('woodcutter', 1, { blocked: true })]), 'a');
    expect(e.flows.wood.produced).toBe(0);
    expect(e.paused).toBe(1);
    expect(e.blocked).toBe(1);
  });

  it('splits food per minute evenly between fish and bread and pays money by the last meal', () => {
    const e = economy(world([house(5, 'both-kinds'), house(2, 'one-kind')]), 'a');
    expect(e.flows.fish.consumed).toBe(2.5 + 1);
    expect(e.flows.bread.consumed).toBe(2.5 + 1);
    expect(e.flows.money.produced).toBe(5 * 1.5 + 2);
    expect(e.residents).toBe(7);
  });

  it('counts hungry houses without consumption or income', () => {
    const e = economy(world([house(4, 'hungry')]), 'a');
    expect(e.hungry).toBe(1);
    expect(e.flows.fish.consumed + e.flows.bread.consumed + e.flows.money.produced).toBe(0);
  });

  it('only looks at the given player', () => {
    const e = economy(world([producer('woodcutter', 1, { owner: 'b' })]), 'a');
    expect(e.flows.wood.produced).toBe(0);
    expect(e.buildings.woodcutter.count).toBe(0);
  });
});
