import { describe, expect, it } from 'vitest';
import {
  MEADOW_FULL,
  RECIPES,
  addPlayer,
  advance,
  meadowCells,
  meadowFactor,
  meadowForecast,
  meadowShares,
  productionMs,
  type Producer,
  type Terrain,
  type World,
} from '../src/index.ts';

/** '.' grass, 'f' forest, '^' mountain. */
function worldFrom(rows: string[]): World {
  const symbols: Record<string, Terrain> = { '.': 'grass', f: 'forest', '^': 'mountain' };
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

function producer(world: World, type: 'orchard' | 'sheepfarm', x: number, y: number): Producer {
  const b = { id: world.nextId++, type, owner: 'p1', x, y, level: 1, progressMs: 0 } as Producer;
  world.buildings.push(b);
  return b;
}

function withPlayer(world: World): World {
  addPlayer(world, 'p1', 'A', '#e5484d');
  return world;
}

// An orchard at (3, 3) reaches 2 steps from its 2×2 footprint: 20 cells on open land.
const OPEN = Array.from({ length: 8 }, () => '........');

describe('meadow for orchards and sheep farms (#42)', () => {
  it('counts the free meadow in reach, without forest, mountains or buildings', () => {
    const world = worldFrom(OPEN);
    expect(meadowCells(world, { x: 3, y: 3 })).toHaveLength(20);
    const wooded = worldFrom(['........', '........', '........', '.....f..', '.....f..', '........', '........', '........']);
    expect(meadowCells(wooded, { x: 2, y: 3 })).toHaveLength(18);
  });

  it('shares cells two buildings both reach', () => {
    const world = worldFrom(Array.from({ length: 8 }, () => '............'));
    const a = producer(world, 'orchard', 2, 3);
    const b = producer(world, 'sheepfarm', 6, 3);
    const shares = meadowShares(world);
    // Together they reach fewer cells than twice one alone, and the shares add up to those cells.
    const reached = new Set([...meadowCells(world, a), ...meadowCells(world, b)]);
    expect(shares.get(a.id)! + shares.get(b.id)!).toBeCloseTo(reached.size);
    expect(shares.get(a.id)!).toBeLessThan(meadowCells(world, a).length);
    // A third one placed between them would get only a share of what it reaches.
    const forecast = meadowForecast(world, 4, 0);
    expect(forecast.meadow).toBeLessThan(forecast.cells.length);
  });

  it('works at full speed with enough meadow, slower with less, not at all without', () => {
    expect(meadowFactor(MEADOW_FULL + 5)).toBe(1);
    expect(meadowFactor(MEADOW_FULL / 2)).toBe(0.5);
    expect(meadowFactor(0)).toBe(0);

    const full = withPlayer(worldFrom(OPEN));
    const orchard = producer(full, 'orchard', 3, 3);
    const batch = productionMs('orchard', 1);
    advance(full, batch * 4 + 10);
    expect(full.players[0]!.stock[RECIPES.orchard.output]).toBe(4);
    expect(orchard.meadow).toBe(20);

    // Walled in by forest and mountains: no meadow at all, so nothing grows.
    const closed = withPlayer(worldFrom(['ffffffff', 'ffffffff', 'ff^^^^ff', 'ff^..^ff', 'ff^..^ff', 'ff^^^^ff', 'ffffffff', 'ffffffff']));
    const stuck = producer(closed, 'orchard', 3, 3);
    advance(closed, batch * 4 + 10);
    expect(closed.players[0]!.stock[RECIPES.orchard.output]).toBe(0);
    expect(stuck.meadow).toBe(0);
  });
});
