import { mkdtempSync, rmSync } from 'node:fs';
import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { PLAYER_COLORS, type GameSettings, type ServerMessage } from '../../shared/src/index.ts';
import { adminAllowed, handleAdmin } from '../src/admin.ts';
import { Lobby, type Client } from '../src/lobby.ts';
import { SaveStore } from '../src/saves.ts';

const [RED, BLUE] = PLAYER_COLORS as [string, string];
const SETTINGS: GameSettings = { seed: 1, mapType: 'island', mapSize: 'small', start: 'little', peopleGoal: 0, goldGoal: 0 };

class Browser implements Client {
  messages: ServerMessage[] = [];
  send(msg: ServerMessage): void {
    this.messages.push(msg);
  }
}

const cleanup: (() => void)[] = [];
afterEach(() => {
  for (const fn of cleanup.splice(0)) fn();
});

/** A lobby with one game: Ann (player 1, online) and Bob (online); returns the game id. */
function setup() {
  const dir = mkdtempSync(join(tmpdir(), 'plebus-admin-'));
  cleanup.push(() => rmSync(dir, { recursive: true, force: true }));
  const lobby = new Lobby(new SaveStore(join(dir, 'running')), new SaveStore(join(dir, 'saves')), () => {});
  const ann = new Browser();
  const bob = new Browser();
  lobby.connect(ann);
  lobby.connect(bob);
  lobby.handle(ann, { t: 'newGame', settings: SETTINGS });
  const id = [...lobby.games.keys()][0]!;
  lobby.handle(ann, { t: 'join', name: 'Ann', color: RED });
  lobby.handle(bob, { t: 'watch', id });
  lobby.handle(bob, { t: 'join', name: 'Bob', color: BLUE });
  return { lobby, ann, bob, id, game: lobby.games.get(id)! };
}

async function serve(lobby: Lobby): Promise<string> {
  const server: Server = createServer((req, res) => {
    const path = new URL(req.url ?? '/', 'http://x').pathname;
    void handleAdmin(req, res, path.slice('/api/admin'.length), lobby);
  });
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  cleanup.push(() => server.close());
  return `http://127.0.0.1:${(server.address() as AddressInfo).port}/api/admin`;
}

const post = (url: string, body: unknown = {}, headers: Record<string, string> = { 'X-Plebus-Admin': '1' }) =>
  fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json', ...headers }, body: JSON.stringify(body) });

describe('admin view (#50)', () => {
  it('lists every game with its players, who is online and who only watches', () => {
    const { lobby, id } = setup();
    const viewer = new Browser();
    lobby.connect(viewer);
    lobby.handle(viewer, { t: 'watch', id });
    const [game] = lobby.adminList();
    expect(game).toMatchObject({ id, speed: 1, pausedBy: null, host: 'Ann', viewers: 1 });
    expect(game!.players.map((p) => [p.name, p.online, p.kicked])).toEqual([['Ann', true, false], ['Bob', true, false]]);
  });

  it('pauses a game for everyone; players cannot resume a pause of the admin', () => {
    const { lobby, ann, game, id } = setup();
    expect(lobby.adminPause(id, true)).toBeUndefined();
    expect(game.world.pausedBy).toBe('admin');
    expect(lobby.adminList()[0]!.pausedBy).toBe('admin');
    lobby.handle(ann, { t: 'pauseGame', paused: false });
    expect(game.world.pausedBy).toBe('admin');
    expect(lobby.adminPause(id, false)).toBeUndefined();
    expect(game.world.pausedBy).toBeUndefined();
    expect(lobby.adminSpeed(id, 5)).toBeUndefined();
    expect(game.world.speed).toBe(5);
    expect(lobby.adminSpeed(id, 3)).toMatch(/Speed must be/);
  });

  it('kicks a player: the session ends, the buildings stay, the tab only watches', () => {
    const { lobby, bob, game, id } = setup();
    const bobId = game.world.players[1]!.id;
    const token = (bob.messages.find((m) => m.t === 'welcome') as { token: string }).token;
    expect(lobby.adminKick(id, bobId)).toBeUndefined();
    expect(bob.messages).toContainEqual({ t: 'forgotten' });
    expect(game.resume(token)).toBeUndefined();
    expect(game.world.players[1]).toMatchObject({ name: 'Bob', kicked: true });
    lobby.handle(bob, { t: 'build', type: 'woodcutter', x: 1, y: 1 });
    expect(bob.messages.at(-1)).toEqual({ t: 'error', message: 'Join the game first' });
    expect(lobby.adminKick(id, 'nobody')).toBe('No such player');
  });

  it('saves, loads and deletes saves, and ends games as an autosave', () => {
    const { lobby, ann, id } = setup();
    expect(lobby.adminSave(id, 'Admin copy')).toBeUndefined();
    const [save] = lobby.adminSaves();
    expect(save!.name).toBe('Admin copy');
    expect(lobby.adminEnd(id)).toBeUndefined();
    expect(lobby.games.has(id)).toBe(false);
    expect(ann.messages.at(-1)).toEqual({ t: 'games', games: [] });
    expect(lobby.adminSaves().map((s) => s.name).sort()).toEqual(['Admin copy', 'Autosave']);
    const loaded = lobby.adminLoad(save!.id);
    expect('id' in loaded && lobby.games.has(loaded.id)).toBe(true);
    expect(lobby.adminDeleteSave(save!.id)).toBeUndefined();
    expect(lobby.adminSaves().map((s) => s.name)).toEqual(['Autosave']);
  });

  it('answers over HTTP only outside Cloudflare, and writes only with its header', async () => {
    const { lobby, id } = setup();
    const url = await serve(lobby);
    const list = await fetch(`${url}/games`);
    expect(list.status).toBe(200);
    expect(((await list.json()) as { games: unknown[] }).games).toHaveLength(1);
    expect((await fetch(`${url}/games`, { headers: { 'CF-Connecting-IP': '203.0.113.9' } })).status).toBe(403);
    expect((await post(`${url}/games/${id}/pause`, {}, {})).status).toBe(403);
    expect((await post(`${url}/games/${id}/pause`)).status).toBe(200);
    expect(lobby.games.get(id)!.world.pausedBy).toBe('admin');
    expect((await post(`${url}/games/${id}/speed`, { speed: 2 })).status).toBe(200);
    expect((await post(`${url}/games/nope/end`)).status).toBe(400);
    expect((await fetch(`${url}/whatever`)).status).toBe(404);
  });

  it('can be switched off', () => {
    const req = { headers: {} } as Parameters<typeof adminAllowed>[0];
    expect(adminAllowed(req, {})).toBe(true);
    expect(adminAllowed(req, { PLEBUS_ADMIN: 'off' })).toBe(false);
    expect(adminAllowed({ headers: { 'cf-ray': 'abc' } } as unknown as Parameters<typeof adminAllowed>[0], {})).toBe(false);
  });

  it('stays closed on the outside hosts (#116)', () => {
    const req = (headers: Record<string, string>) => ({ headers }) as unknown as Parameters<typeof adminAllowed>[0];
    const env = { PLEBUS_OUTSIDE_HOSTS: 'plebus-dev.chestnut-burbot.ts.net, other.example' };
    expect(adminAllowed(req({ host: 'plebus-dev.milan-kostic.ch' }), env)).toBe(true);
    expect(adminAllowed(req({ host: 'plebus-dev.chestnut-burbot.ts.net' }), env)).toBe(false);
    expect(adminAllowed(req({ host: 'Plebus-Dev.Chestnut-Burbot.ts.net:443' }), env)).toBe(false);
    expect(adminAllowed(req({ host: '10.0.0.5:8080', 'x-forwarded-host': 'plebus-dev.chestnut-burbot.ts.net' }), env)).toBe(false);
    expect(adminAllowed(req({ host: 'other.example' }), env)).toBe(false);
    // Without the setting every host is inside, as before.
    expect(adminAllowed(req({ host: 'plebus-dev.chestnut-burbot.ts.net' }), {})).toBe(true);
    expect(adminAllowed(req({ host: 'plebus-dev.chestnut-burbot.ts.net' }), { PLEBUS_OUTSIDE_HOSTS: ' , ' })).toBe(true);
  });
});
