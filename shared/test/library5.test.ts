import { describe, expect, it } from 'vitest';
import {
  FOREST_REGROWTH_MS,
  MEADOW_FULL,
  MEADOW_FULL_ROTATION,
  PLANTING_MS,
  addPlayer,
  advance,
  economy,
  marketInReach,
  meadowFactor,
  meadowFullFor,
  plantingMsFor,
  reachOf,
  territories,
  territoryRadius,
  upkeepFor,
  upkeepPerMinute,
  type Building,
  type Terrain,
  type TechId,
  type World,
} from '../src/index.ts';

/** '.' grass, 'f' forest. */
function worldFrom(rows: string[]): World {
  const symbols: Record<string, Terrain> = { '.': 'grass', f: 'forest' };
  return {
    settings: { seed: 0, mapType: 'land', mapSize: 'small', start: 'much', peopleGoal: 0, goldGoal: 0 },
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

const OPEN = (w: number, h: number) => Array.from({ length: h }, () => '.'.repeat(w));

function withPlayer(world: World, research: TechId[] = []) {
  const player = addPlayer(world, 'p1', 'Ann', '#e5484d');
  player.home = { x: world.width / 2, y: world.height / 2 };
  player.research.push(...research);
  return player;
}

const place = (world: World, b: Omit<Building, 'id' | 'owner' | 'level'> & Partial<Building>) => {
  const building = { id: world.nextId++, owner: 'p1', level: 1, ...b } as Building;
  world.buildings.push(building);
  return building;
};

describe('library 5 research', () => {
  it('three-field rotation: full speed with 4 meadow cells instead of 6 (#60)', () => {
    expect(meadowFullFor([])).toBe(MEADOW_FULL);
    expect(meadowFullFor(['threeFieldRotation'])).toBe(MEADOW_FULL_ROTATION);
    expect(meadowFactor(4, meadowFullFor([]))).toBeLessThan(1);
    expect(meadowFactor(4, meadowFullFor(['threeFieldRotation']))).toBe(1);
  });

  it('guild law: workshops cost 20 % less upkeep, other buildings as before (#64)', () => {
    expect(upkeepFor(['guildLaw'], 'sawmill', 2)).toBeCloseTo(upkeepPerMinute('sawmill', 2) * 0.8);
    expect(upkeepFor(['guildLaw'], 'woodcutter', 2)).toBe(upkeepPerMinute('woodcutter', 2));
    expect(upkeepFor([], 'smithy', 3)).toBe(upkeepPerMinute('smithy', 3));
    const world = worldFrom(OPEN(10, 10));
    withPlayer(world, ['guildLaw']);
    place(world, { type: 'sawmill', x: 2, y: 2, paused: false, progressMs: 0, blocked: false } as never);
    expect(economy(world, 'p1').flows.money.consumed).toBeCloseTo(upkeepPerMinute('sawmill', 1) * 0.8);
  });

  it('forestry: plantings take half the time, felled forest in reach grows back twice as fast (#62)', () => {
    expect(plantingMsFor(['forestry'])).toBe(PLANTING_MS / 2);
    expect(plantingMsFor([])).toBe(PLANTING_MS);
    const rows = ['ffffffff', '........', '........', '........'];
    const slow = worldFrom(rows);
    const fast = worldFrom(rows);
    withPlayer(slow);
    withPlayer(fast, ['forestry']);
    for (const world of [slow, fast]) {
      world.players[0]!.stock.money = 10_000;
      place(world, { type: 'woodcutter', x: 1, y: 1, paused: true, progressMs: 0, blocked: false } as never);
      world.forest[1] = { wood: 2, growMs: 0 };
      advance(world, FOREST_REGROWTH_MS);
    }
    expect(slow.forest[1]!.wood).toBe(3);
    expect(fast.forest[1]!.wood).toBe(4);
  });

  it('town charter: markets and chapels reach 2 cells further (#59)', () => {
    expect(reachOf('market', ['townCharter'])).toBe(reachOf('market') + 2);
    expect(reachOf('chapel', ['townCharter'])).toBe(reachOf('chapel') + 2);
    const world = worldFrom(OPEN(24, 4));
    const player = withPlayer(world);
    place(world, { type: 'market', x: 0, y: 0 });
    const far = reachOf('market') + 1;
    expect(marketInReach(world, 'p1', far, 0)).toBe(false);
    player.research.push('townCharter');
    expect(marketInReach(world, 'p1', far, 0)).toBe(true);
  });

  it('land survey: warehouses reach further and trade posts add territory (#69)', () => {
    expect(territoryRadius([], 'harbor')).toBe(0);
    expect(territoryRadius(['landSurvey'], 'harbor')).toBeGreaterThan(0);
    expect(territoryRadius(['landSurvey'], 'warehouse')).toBeGreaterThan(territoryRadius([], 'warehouse'));
    const world = worldFrom(OPEN(80, 80));
    const player = withPlayer(world);
    player.home = { x: 10, y: 10 };
    place(world, { type: 'warehouse', x: 30, y: 30 });
    place(world, { type: 'caravan', x: 60, y: 60, dir: 'w' } as never);
    const before = territories(world).get('p1')!.size;
    player.research.push('landSurvey');
    const after = territories(world).get('p1')!;
    expect(after.size).toBeGreaterThan(before);
    expect(after.has(61 * 80 + 61)).toBe(true); // around the caravan post
  });
});
