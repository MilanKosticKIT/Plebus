// Measuring tools (#103): one JS round trip per message, and the app's part times in nerd mode.
import { describe, expect, it } from 'vitest';
import { PlebusCore } from '../src/index.ts';
import type { Output, SceneView } from '../src/view.ts';
import { GAME_ID, Harness, INIT, mapMessage, mergedScene, midGame, stateMessage } from './helpers.ts';

describe('the bundle entry inlines view and scene (#103)', () => {
  it('a message returns the changed view and the scene delta Swift would fetch; scene() stays for the first load', () => {
    const world = midGame();
    const call = (raw: string): Output => JSON.parse(raw) as Output;
    PlebusCore.create(JSON.stringify(INIT));
    let out = call(PlebusCore.connection(true, 0));
    expect(out.view?.screen).toBe('main');
    expect(out.scene).toBeUndefined();
    call(PlebusCore.server(JSON.stringify({ t: 'games', games: [{ id: GAME_ID, settings: world.settings, players: [], time: world.time }] }), 0));
    call(PlebusCore.event(JSON.stringify({ e: 'button', id: `game.open:${GAME_ID}` }), 0));
    out = call(PlebusCore.server(JSON.stringify(mapMessage(world)), 0));
    expect(out.terrainChanged).toBe(true);
    // A new map: the whole scene.
    let have: SceneView = out.scene!;
    expect(have.wilds).not.toBeNull();
    out = call(PlebusCore.server(JSON.stringify(stateMessage(world, 'bot')), 200));
    expect(out.sceneChanged).toBe(true);
    have = mergedScene(out.scene!, have);
    // The same state again: the buildings come, the heavy parts stay out.
    out = call(PlebusCore.server(JSON.stringify(stateMessage(world, 'bot')), 250));
    expect(out.scene!.wilds).toBeNull();
    expect(out.scene!.territories).toBeNull();
    have = mergedScene(out.scene!, have);
    // A tick without changes carries nothing.
    out = call(PlebusCore.event(JSON.stringify({ e: 'tick' }), 300));
    if (!out.viewChanged) expect(out.view).toBeUndefined();
    if (!out.sceneChanged) expect(out.scene).toBeUndefined();
    // What Swift merged is the full scene.
    const full = JSON.parse(PlebusCore.scene('')) as SceneView;
    expect(have).toEqual(full);
    // After scene() the next delta is against that.
    world.time += 1_000;
    out = call(PlebusCore.server(JSON.stringify(stateMessage(world, 'bot')), 400));
    expect(mergedScene(out.scene!, full)).toEqual(JSON.parse(PlebusCore.scene('')));
    // A new core starts over: the next scene is whole again.
    PlebusCore.create(JSON.stringify(INIT));
    call(PlebusCore.connection(true, 0));
    call(PlebusCore.server(JSON.stringify({ t: 'games', games: [{ id: GAME_ID, settings: world.settings, players: [], time: world.time }] }), 0));
    call(PlebusCore.event(JSON.stringify({ e: 'button', id: `game.open:${GAME_ID}` }), 0));
    expect(call(PlebusCore.server(JSON.stringify(mapMessage(world)), 0)).scene!.wilds).not.toBeNull();
  });
});

describe('part times in nerd mode (#103)', () => {
  it('shows the app’s measured parts, slowest first, slow ones marked', () => {
    const h = new Harness({ nerd: true }).playAs(midGame(), 'bot');
    h.ev({ e: 'nerdClient', fps: 60, frameMs: 16, nodes: 100, jsMs: 0.5, parts: { 'core.server': 0.84, 'map.buildings': 9.2, 'decode.view': 4.5 } });
    const rows = h.view().game!.nerd!.sections.find((s) => s.title === 'Client')!.rows.filter((r) => r.label.startsWith('⏱'));
    expect(rows.map((r) => [r.label, r.value, r.tone])).toEqual([
      ['⏱ map.buildings', '9.2 ms', 'bad'],
      ['⏱ decode.view', '4.5 ms', 'warn'],
      ['⏱ core.server', '0.8 ms', null],
    ]);
  });
});
