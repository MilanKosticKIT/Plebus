import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { PLAYER_COLORS, type GameSettings } from '../../shared/src/index.ts';
import { GameServer, parseClientMessage } from '../src/game-server.ts';
import { SaveStore, newSaveId } from '../src/saves.ts';

const [RED, BLUE, ORANGE, PURPLE] = PLAYER_COLORS as [string, string, string, string];
const SETTINGS: GameSettings = { seed: 1, mapType: 'island', mapSize: 'small', start: 'little', peopleGoal: 0, goldGoal: 0 };

function joined(game: GameServer, name: string, color: string) {
  const result = game.join(name, color);
  if ('error' in result) throw new Error(result.error);
  return result;
}

function grassSpot(game: GameServer): { x: number; y: number } {
  const { width, height, tiles } = game.world;
  const grass = (x: number, y: number) => tiles[y * width + x] === 'grass';
  for (let y = 0; y < height - 1; y++)
    for (let x = 0; x < width - 1; x++)
      if (grass(x, y) && grass(x + 1, y) && grass(x, y + 1) && grass(x + 1, y + 1)) return { x, y };
  throw new Error('no grass');
}

describe('GameServer sessions', () => {
  it('lets a player join and resume with the token', () => {
    const game = GameServer.create(SETTINGS);
    const ann = joined(game, '  Ann ', RED);
    expect(game.world.players[0]).toMatchObject({ id: ann.playerId, name: 'Ann', color: RED });
    expect(game.resume(ann.token)).toBe(ann.playerId);
    expect(game.resume('unknown')).toBeUndefined();
  });

  it('rejects taken names and colours, bad names and a fifth player', () => {
    const game = GameServer.create(SETTINGS);
    joined(game, 'Ann', RED);
    expect(game.join('ann', BLUE)).toEqual({ error: 'Name is taken' });
    expect(game.join('Bob', RED)).toEqual({ error: 'Colour is taken' });
    expect(game.join('<script>', BLUE)).toHaveProperty('error');
    expect(game.join('Bob', '#123456')).toEqual({ error: 'Unknown colour' });
    joined(game, 'Bob', BLUE);
    joined(game, 'Cid', ORANGE);
    joined(game, 'Dee', PURPLE);
    expect(game.world.players).toHaveLength(4);
  });

  it('sends the map as one character per cell, with a new game id per game', () => {
    const a = GameServer.create(SETTINGS).mapMessage();
    const b = GameServer.create(SETTINGS).mapMessage();
    if (a.t !== 'map' || b.t !== 'map') throw new Error('wrong message');
    expect(a.tiles).toHaveLength(128 * 80);
    expect(a.tiles).toMatch(/^[gfsom]+$/);
    expect(a.tiles).toContain('f');
    expect(a.tiles).toContain('s');
    expect(a.tiles).toBe(b.tiles);
    expect(a.gameId).not.toBe(b.gameId);
  });
});

describe('speed', () => {
  it('runs game time 1, 2 or 5 times faster', () => {
    const game = GameServer.create(SETTINGS);
    const ann = joined(game, 'Ann', RED);
    game.tick(1000);
    expect(game.world.time).toBe(1000);
    expect(game.handle(ann.playerId, { t: 'setSpeed', speed: 5 })).toEqual({ ok: true });
    game.tick(1000);
    expect(game.world.time).toBe(6000);
    expect(game.stateMessage()).toMatchObject({ speed: 5 });
  });
});

describe('saving and loading', () => {
  let dir: string | undefined;
  afterEach(() => dir && rmSync(dir, { recursive: true, force: true }));

  it('restores players, buildings, speed and logins, and regenerates the map', () => {
    dir = mkdtempSync(join(tmpdir(), 'plebus-test-'));
    const store = new SaveStore(dir);
    const game = GameServer.create({ ...SETTINGS, mapType: 'coast', start: 'much' });
    const ann = joined(game, 'Ann', RED);
    game.handle(ann.playerId, { t: 'build', type: 'house', ...grassSpot(game) });
    game.handle(ann.playerId, { t: 'setSpeed', speed: 2 });
    game.tick(5000);

    const id = newSaveId('My island!');
    store.write(id, game.toSave('My island!'));
    const data = store.read(id)!;
    expect(data.world).not.toHaveProperty('tiles');

    const loaded = GameServer.fromSave(data);
    expect(loaded.world.tiles).toEqual(game.world.tiles);
    expect(loaded.world.buildings).toEqual(game.world.buildings);
    expect(loaded.world.players).toEqual(game.world.players);
    expect(loaded.world.speed).toBe(2);
    expect(loaded.world.time).toBe(10_000);
    expect(loaded.resume(ann.token)).toBe(ann.playerId);
    expect(loaded.gameId).not.toBe(game.gameId);
    expect(GameServer.fromSave(data, data.gameId).gameId).toBe(game.gameId);
    expect(JSON.stringify(loaded.stateMessage())).not.toContain(ann.token);

    expect(store.list()).toEqual([
      expect.objectContaining({ id, name: 'My island!', players: [{ name: 'Ann', color: RED }], time: 10_000 }),
    ]);
  });

  it('opens saves from before victory goals as endless games', () => {
    const data = GameServer.create(SETTINGS).toSave('old');
    const { peopleGoal: _p, goldGoal: _g, ...oldSettings } = data.world.settings;
    const { winner: _w, ...oldWorld } = data.world;
    const loaded = GameServer.fromSave({ ...data, world: { ...oldWorld, settings: oldSettings } as typeof data.world });
    expect(loaded.world.settings).toMatchObject({ peopleGoal: 0, goldGoal: 0 });
    expect(loaded.world.winner).toBeNull();
  });

  it('makes file-safe save ids and rejects unsafe ones', () => {
    expect(newSaveId('Mein Spiel #1', new Date('2026-11-26T17:40:05Z'))).toBe('mein-spiel-1-20261126174005');
    expect(newSaveId('???', new Date('2026-11-26T17:40:05Z'))).toBe('save-20261126174005');
    dir = mkdtempSync(join(tmpdir(), 'plebus-test-'));
    const store = new SaveStore(dir);
    expect(store.read('../etc/passwd')).toBeUndefined();
    store.write('gone', GameServer.create(SETTINGS).toSave('gone'));
    store.delete('gone');
    expect(store.read('gone')).toBeUndefined();
    expect(() => store.delete('../x')).toThrow();
    expect(() => store.write('../x', GameServer.create(SETTINGS).toSave('x'))).toThrow();
  });
});

describe('parseClientMessage', () => {
  it('accepts valid messages', () => {
    expect(parseClientMessage('{"t":"build","type":"farm","x":3,"y":4}')).toEqual({ t: 'build', type: 'farm', x: 3, y: 4 });
    expect(parseClientMessage('{"t":"upgrade","id":7}')).toEqual({ t: 'upgrade', id: 7 });
    expect(parseClientMessage('{"t":"newsRead","upTo":12}')).toEqual({ t: 'newsRead', upTo: 12 });
    expect(parseClientMessage('{"t":"newsMute","kind":"trader","muted":true}')).toEqual({ t: 'newsMute', kind: 'trader', muted: true });
    expect(parseClientMessage('{"t":"newsMute","kind":"offer","muted":true}')).toBeUndefined();
    expect(parseClientMessage('{"t":"newsReceive","topic":"hungry","on":false}')).toEqual({ t: 'newsReceive', topic: 'hungry', on: false });
    expect(parseClientMessage('{"t":"newsReceive","topic":"village","on":false}')).toBeUndefined();
    expect(parseClientMessage('{"t":"newsDelete","ids":[1,2]}')).toEqual({ t: 'newsDelete', ids: [1, 2] });
    expect(parseClientMessage('{"t":"newsDelete","ids":[1.5]}')).toBeUndefined();
    expect(parseClientMessage('{"t":"newsDelete","ids":"1"}')).toBeUndefined();
    expect(parseClientMessage('{"t":"setSpeed","speed":5}')).toEqual({ t: 'setSpeed', speed: 5 });
    expect(parseClientMessage(JSON.stringify({ t: 'newGame', settings: SETTINGS }))).toEqual({ t: 'newGame', settings: SETTINGS });
    expect(parseClientMessage('{"t":"loadGame","id":"my-island-20261126"}')).toEqual({ t: 'loadGame', id: 'my-island-20261126' });
    expect(parseClientMessage('{"t":"saveGame","name":"  Day 1 "}')).toEqual({ t: 'saveGame', name: 'Day 1' });
    expect(parseClientMessage('{"t":"listSaves"}')).toEqual({ t: 'listSaves' });
    expect(parseClientMessage('{"t":"closeGame"}')).toEqual({ t: 'closeGame' });
  });

  it.each([
    'not json',
    'null',
    '{"t":"build","type":"castle","x":1,"y":1}',
    '{"t":"build","type":"farm","x":1.5,"y":1}',
    '{"t":"upgrade","id":"7"}',
    '{"t":"setSpeed","speed":3}',
    JSON.stringify({ t: 'newGame', settings: { ...SETTINGS, mapType: 'moon' } }),
    JSON.stringify({ t: 'newGame', settings: { ...SETTINGS, seed: -1 } }),
    JSON.stringify({ t: 'newGame', settings: { ...SETTINGS, mapSize: 'toString' } }),
    JSON.stringify({ t: 'newGame', settings: { ...SETTINGS, peopleGoal: 700 } }),
    JSON.stringify({ t: 'newGame', settings: { ...SETTINGS, goldGoal: undefined } }),
    '{"t":"loadGame","id":"../current"}',
    '{"t":"saveGame","name":"   "}',
    '{"t":"hack"}',
  ])('rejects %s', (raw) => {
    expect(parseClientMessage(raw)).toBeUndefined();
  });
});
