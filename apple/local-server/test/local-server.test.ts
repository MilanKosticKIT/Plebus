// The offline server (#108): the real lobby behind plain strings, as the app's second JSContext uses it.
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { PLAYER_COLORS, checkPlacement, suggestStart, type GameSettings, type ServerMessage } from '../../../shared/src/index.ts';
import { OUT_FILE, buildServer } from '../build.ts';
import { LocalServer, seededIds, type Drained, type InitData, type SaveFile, type StoreOp } from '../src/server.ts';

const root = fileURLToPath(new URL('../../..', import.meta.url));
const [RED] = PLAYER_COLORS as [string];
const SETTINGS: GameSettings = { seed: 3, mapType: 'land', mapSize: 'small', start: 'much', peopleGoal: 0, goldGoal: 0 };
const EMPTY: InitData = { saves: [], running: [], uuidSeed: 7 };

/** Messages to one client, parsed. */
const to = (d: Drained, clientId: number): ServerMessage[] => d.out.filter((o) => o.clientId === clientId).map((o) => JSON.parse(o.raw) as ServerMessage);
const of = <T extends ServerMessage['t']>(msgs: ServerMessage[], t: T) => msgs.filter((m): m is Extract<ServerMessage, { t: T }> => m.t === t);

/** The files a series of store ops leaves behind in one folder. */
function files(ops: StoreOp[], dir: 'saves' | 'running'): SaveFile[] {
  const out = new Map<string, string>();
  for (const op of ops) {
    if (op.dir !== dir) continue;
    if ('save' in op) out.set(op.save, op.json);
    else out.delete(op.delete);
  }
  return [...out].map(([id, json]) => ({ id, json }));
}

/** Starts a game, joins it as Ann and places her warehouse where the game suggests. */
function play(server: LocalServer, settings = SETTINGS) {
  const c = server.connect();
  server.message(c, JSON.stringify({ t: 'newGame', settings }));
  server.message(c, JSON.stringify({ t: 'join', name: 'Ann', color: RED }));
  const d = server.drain();
  const welcome = of(to(d, c), 'welcome')[0]!;
  const game = [...server.lobby.games.values()][0]!;
  const spot = suggestStart(game.world, welcome.playerId, (x, y) => checkPlacement(game.world, 'warehouse', x, y).ok)!;
  server.message(c, JSON.stringify({ t: 'build', type: 'warehouse', x: spot.x, y: spot.y }));
  return { c, game, welcome, first: d };
}

describe('the local server (#108)', () => {
  it('connect → games list; newGame → map and state; join; build; ticks bring states', () => {
    const server = new LocalServer(EMPTY);
    const c = server.connect();
    expect(to(server.drain(), c)).toEqual([{ t: 'games', games: [] }]);
    const { game, welcome, first } = play(new LocalServer(EMPTY));
    expect(of(to(first, 1), 'map')).toHaveLength(1);
    expect(welcome.token).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);
    expect(game.world.buildings.some((b) => b.owner === welcome.playerId && b.type === 'warehouse')).toBe(true);
    // Starting the game wrote it to running/.
    expect(first.store.some((op) => op.dir === 'running' && 'save' in op)).toBe(true);
    expect(first.log.some((l) => l.startsWith('New game'))).toBe(true);
  });

  it('ticks advance the game, are capped at 1 s, and send states', () => {
    const server = new LocalServer(EMPTY);
    const { c, game } = play(server);
    server.drain();
    server.tick(200, 1_000);
    server.tick(60_000, 61_000);
    expect(game.world.time).toBe(1_200);
    expect(of(to(server.drain(), c), 'state')).toHaveLength(2);
  });

  it('malformed messages get an error; messages of unknown clients are ignored', () => {
    const server = new LocalServer(EMPTY);
    const c = server.connect();
    server.drain();
    server.message(c, 'not json');
    server.message(99, JSON.stringify({ t: 'listGames' }));
    expect(server.drain().out).toEqual([{ clientId: c, raw: JSON.stringify({ t: 'error', message: 'Malformed message' }) }]);
    server.disconnect(c);
    server.message(c, JSON.stringify({ t: 'listGames' }));
    expect(server.drain().out).toEqual([]);
  });

  it('saves round trip: saveGame writes saves/, a new server lists and loads it', () => {
    const server = new LocalServer(EMPTY);
    const { c, game } = play(server);
    server.tick(1_000, 1_000);
    server.message(c, JSON.stringify({ t: 'saveGame', name: 'My Town' }));
    const d = server.drain();
    expect(of(to(d, c), 'saved')).toEqual([{ t: 'saved', name: 'My Town' }]);
    const saves = files(d.store, 'saves');
    expect(saves).toHaveLength(1);
    expect(saves[0]!.id).toMatch(/^my-town-\d{14}$/);

    const next = new LocalServer({ saves, running: [], uuidSeed: 8 });
    const n = next.connect();
    next.message(n, JSON.stringify({ t: 'listSaves' }));
    const listed = of(to(next.drain(), n), 'saves')[0]!.saves;
    expect(listed.map((s) => s.name)).toEqual(['My Town']);
    next.message(n, JSON.stringify({ t: 'loadGame', id: listed[0]!.id }));
    const loaded = [...next.lobby.games.values()][0]!;
    expect(loaded.world.time).toBe(game.world.time);
    expect(loaded.world.buildings.length).toBe(game.world.buildings.length);
    expect(of(to(next.drain(), n), 'state')).toHaveLength(1);
  });

  it('running games come back after a restart, and the old token still works', () => {
    const server = new LocalServer(EMPTY);
    const ops: StoreOp[] = [];
    const { welcome } = play(server);
    server.tick(1_000, 1_000);
    ops.push(...server.drain().store);
    // Ten seconds of ticks save every running game.
    for (let i = 0; i < 50; i++) server.tick(200, 2_000 + i * 200);
    const saved = server.drain().store;
    expect(saved.filter((op) => op.dir === 'running' && 'save' in op)).toHaveLength(1);
    ops.push(...saved);

    const next = new LocalServer({ saves: [], running: files(ops, 'running'), uuidSeed: 9 });
    expect(next.lobby.games.size).toBe(1);
    const n = next.connect();
    next.message(n, JSON.stringify({ t: 'resume', token: welcome.token }));
    expect(of(to(next.drain(), n), 'welcome')[0]).toMatchObject({ playerId: welcome.playerId });
  });

  it('saveAll writes the running games at once', () => {
    const server = new LocalServer(EMPTY);
    play(server);
    server.drain();
    server.saveAll();
    expect(server.drain().store.filter((op) => op.dir === 'running')).toHaveLength(1);
  });

  it('the computer opponent plays', () => {
    const server = new LocalServer(EMPTY);
    const { game } = play(server, { ...SETTINGS, bot: 'medium' });
    const bot = game.world.players.find((p) => p.bot)!;
    for (let i = 0; i < 120; i++) server.tick(1_000, i * 1_000);
    expect(bot.home).toBeDefined();
    expect(game.world.buildings.filter((b) => b.owner === bot.id).length).toBeGreaterThan(1);
  });

  it('ids look like UUIDs, follow the seed and do not repeat', () => {
    const a = seededIds(1);
    const ids = new Set(Array.from({ length: 1000 }, a));
    expect(ids.size).toBe(1000);
    expect(seededIds(1)()).toBe(seededIds(1)());
    expect(seededIds(1)()).not.toBe(seededIds(2)());
  });
});

describe('plebus-server.js', () => {
  it('is up to date (npm run build:core) and uses neither Node nor the DOM', async () => {
    const code = await buildServer();
    expect(code).not.toMatch(/\bnode:|require\(|process\.|document\.|window\.|localStorage/);
    const committed = readFileSync(`${root}${OUT_FILE}`, 'utf8');
    expect(committed === code, 'the bundle is stale: run npm run build:core').toBe(true);
  }, 60_000);

  it('runs as a plain script without Web Crypto and plays a game through PlebusLocalServer', () => {
    const code = readFileSync(`${root}${OUT_FILE}`, 'utf8');
    const scope: Record<string, unknown> = {};
    // JavaScriptCore has no crypto: hide Node's while the bundle runs.
    new Function('globalThis', 'crypto', code)(scope, undefined);
    const s = scope.PlebusLocalServer as Record<string, (...args: unknown[]) => unknown>;
    s.create!(JSON.stringify(EMPTY));
    const c = s.connect!() as number;
    s.message!(c, JSON.stringify({ t: 'newGame', settings: SETTINGS }));
    s.message!(c, JSON.stringify({ t: 'join', name: 'Ann', color: RED }));
    s.tick!(200, 200);
    const d = JSON.parse(s.drain!() as string) as Drained;
    expect(to(d, c).map((m) => m.t)).toEqual(['games', 'map', 'state', 'games', 'welcome', 'state', 'games', 'state']);
    expect(d.store.length).toBeGreaterThan(0);
  });
});
