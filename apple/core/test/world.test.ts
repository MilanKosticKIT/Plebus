import { describe, expect, it } from 'vitest';
import { VILLAGE_COLOR, placeVillage } from '../../../shared/src/index.ts';
import { Harness, mapMessage, midGame, stateMessage } from './helpers.ts';

describe('world from map and state messages', () => {
  it('is the server world as main.ts onMessage builds it', () => {
    const world = midGame();
    const h = new Harness();
    h.online();
    h.tap('game.open:g1');
    h.msg(mapMessage(world));
    h.msg(stateMessage(world, 'bot'));
    const w = h.core.world;
    expect(w.width).toBe(world.width);
    expect(w.tiles).toEqual(world.tiles);
    expect(w.settings).toEqual(world.settings);
    expect(w.buildings).toEqual(world.buildings);
    expect(w.players).toEqual(world.players);
    expect(w.forest).toEqual(world.forest);
    expect(w.ore).toEqual(world.ore);
    expect(w.time).toBe(world.time);
  });

  it('terrain view has the tiles as sent', () => {
    const world = midGame();
    const h = new Harness().playAs(world, 'bot');
    const tiles = mapMessage(world);
    expect(h.core.scene.tilesText()).toBe(tiles.t === 'map' ? tiles.tiles : '');
  });

  it('scene: buildings with bars, territories, ore, wilds; versions bump only on change', () => {
    const world = midGame();
    const h = new Harness().playAs(world, 'bot');
    const scene = h.core.scene.view();
    expect(scene.buildings).toHaveLength(world.buildings.length);
    const house = scene.buildings.find((b) => b.type === 'house')!;
    expect(house.bar!.b).toBeCloseTo(1 / 30_000);
    expect(scene.territories!).toHaveLength(1);
    expect(scene.territories![0]!.own).toBe(true);
    expect(scene.territories![0]!.outer).toContain(true);
    expect(scene.ore!.length).toBe(Object.keys(world.ore!).length);
    expect(scene.wilds!.length).toBeGreaterThan(50);
    expect(scene.ground!.map((g) => g.kind)).toEqual(['wheat', 'flowers', 'pasture']);
    const before = scene.versions;
    h.now += 200;
    const out = h.msg(stateMessage(world, 'bot'));
    expect(out.sceneChanged).toBe(true);
    const after = h.core.scene.view().versions;
    expect(after.buildings).toBe(before.buildings + 1);
    expect(after.territories).toBe(before.territories);
    expect(after.patches).toBe(before.patches);
    expect(after.ore).toBe(before.ore);
    // What Swift fetches per state when it has the parts: buildings and overlays only.
    const delta = h.core.scene.view(before);
    expect(delta.wilds).toBeNull();
    expect(delta.territories).toBeNull();
    expect(JSON.stringify(delta).length).toBeLessThan(40_000);
  });

  it('long press shows the hover tip of main.ts', () => {
    const world = midGame();
    const h = new Harness().playAs(world, 'bot');
    h.tap('placing.stop');
    const water = world.tiles.findIndex((t) => t === 'ocean');
    const at = { x: water % world.width, y: Math.floor(water / world.width) };
    h.ev({ e: 'pressCell', ...at });
    expect(h.view().game!.tip).toEqual({ text: 'Deep water', ...at });
    const b = world.buildings.find((x) => x.type === 'woodcutter')!;
    h.ev({ e: 'pressCell', x: b.x, y: b.y });
    expect(h.view().game!.tip!.text).toBe(`Woodcutter · Level ${b.level} · Bot`);
    const ore = Number(Object.keys(world.ore!)[0]);
    h.ev({ e: 'pressCell', x: ore % world.width, y: Math.floor(ore / world.width) });
    expect(h.view().game!.tip!.text).toMatch(/^Ore vein · (\d+ iron left|empty)/);
    h.ev({ e: 'pressEnd' });
    expect(h.view().game!.tip).toBeNull();
  });

  it('the NPC village (#24): its colour, no bars, and the tip of main.ts', () => {
    const world = midGame();
    placeVillage(world);
    expect(world.village).toBeTruthy();
    const h = new Harness().playAs(world, 'bot');
    h.tap('placing.stop');
    const scene = h.core.scene.view();
    const houses = scene.buildings!.filter((b) => world.buildings.find((x) => x.id === b.id)?.owner === 'village');
    expect(houses.length).toBeGreaterThan(0);
    for (const b of houses) {
      expect(b.color).toBe(VILLAGE_COLOR);
      expect(b.bar).toBeNull();
    }
    expect(scene.territories!.some((t) => t.color === VILLAGE_COLOR)).toBe(true);
    const house = world.buildings.find((x) => x.owner === 'village' && x.type === 'house')!;
    h.ev({ e: 'pressCell', x: house.x, y: house.y });
    expect(h.view().game!.tip!.text).toBe(`House · village of ${world.village!.name}`);
  });
});
