import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { PLAYER_COLORS, type GameSettings, type ServerMessage } from '../../shared/src/index.ts';
import { GameServer } from '../src/game-server.ts';
import { EMPTY_GAME_MS, Lobby, MAX_GAMES, type Client } from '../src/lobby.ts';
import { SaveStore } from '../src/saves.ts';

const [RED, BLUE] = PLAYER_COLORS as [string, string];
const SETTINGS: GameSettings = { seed: 1, mapType: 'island', mapSize: 'small', start: 'little', peopleGoal: 0, goldGoal: 0 };

/** A connection that keeps what the lobby sent it. */
class Browser implements Client {
  messages: ServerMessage[] = [];
  send(msg: ServerMessage): void {
    this.messages.push(msg);
  }
  last<T extends ServerMessage['t']>(t: T): Extract<ServerMessage, { t: T }> | undefined {
    return this.messages.filter((m): m is Extract<ServerMessage, { t: T }> => m.t === t).at(-1);
  }
}

const dirs: string[] = [];
afterEach(() => {
  for (const dir of dirs.splice(0)) rmSync(dir, { recursive: true, force: true });
});

function setup() {
  const dir = mkdtempSync(join(tmpdir(), 'plebus-lobby-'));
  dirs.push(dir);
  const running = new SaveStore(join(dir, 'running'));
  const saves = new SaveStore(join(dir, 'saves'));
  return { dir, running, saves, lobby: new Lobby(running, saves, () => {}) };
}

function browser(lobby: Lobby): Browser {
  const b = new Browser();
  lobby.connect(b);
  return b;
}

/** Starts a game from this browser and joins it; returns its id and the session token. */
function startAndJoin(lobby: Lobby, b: Browser, name: string, color: string, seed = 1) {
  lobby.handle(b, { t: 'newGame', settings: { ...SETTINGS, seed } });
  const id = b.last('map')!.gameId;
  lobby.handle(b, { t: 'join', name, color });
  return { id, token: b.last('welcome')!.token };
}

describe('Lobby', () => {
  it('runs several games side by side and lists them for everyone', () => {
    const { lobby } = setup();
    const ann = browser(lobby);
    const bob = browser(lobby);
    const watcher = browser(lobby);
    const a = startAndJoin(lobby, ann, 'Ann', RED, 1);
    const b = startAndJoin(lobby, bob, 'Bob', BLUE, 2);
    expect(a.id).not.toBe(b.id);
    expect(lobby.games.size).toBe(2);
    // Starting the second game did not touch the first.
    expect(ann.last('map')!.gameId).toBe(a.id);
    expect(ann.messages.some((m) => m.t === 'noGame')).toBe(false);
    const listed = watcher.last('games')!.games;
    expect(listed.map((g) => g.id).sort()).toEqual([a.id, b.id].sort());
    expect(listed.find((g) => g.id === a.id)!.players).toEqual([{ name: 'Ann', color: RED }]);
  });

  it('sends each game its own state and runs every game', () => {
    const { lobby } = setup();
    const ann = browser(lobby);
    const bob = browser(lobby);
    const a = startAndJoin(lobby, ann, 'Ann', RED, 1);
    const b = startAndJoin(lobby, bob, 'Bob', BLUE, 2);
    ann.messages = [];
    bob.messages = [];
    lobby.tick(1000);
    expect(lobby.games.get(a.id)!.world.time).toBe(1000);
    expect(lobby.games.get(b.id)!.world.time).toBe(1000);
    expect(ann.last('state')!.players.map((p) => p.name)).toEqual(['Ann']);
    expect(bob.last('state')!.players.map((p) => p.name)).toEqual(['Bob']);
  });

  it('lets another browser watch a game from the list and join it', () => {
    const { lobby } = setup();
    const ann = browser(lobby);
    const a = startAndJoin(lobby, ann, 'Ann', RED);
    const bob = browser(lobby);
    lobby.handle(bob, { t: 'watch', id: a.id });
    expect(bob.last('map')!.gameId).toBe(a.id);
    lobby.handle(bob, { t: 'join', name: 'Bob', color: BLUE });
    expect(bob.last('welcome')).toBeDefined();
    expect(lobby.games.get(a.id)!.world.players).toHaveLength(2);
    lobby.handle(bob, { t: 'watch', id: 'gone' });
    expect(bob.last('error')!.message).toMatch(/ended/);
  });

  it('resumes a session in its own game, even from a browser looking at another one', () => {
    const { lobby } = setup();
    const ann = browser(lobby);
    const a = startAndJoin(lobby, ann, 'Ann', RED, 1);
    const other = browser(lobby);
    startAndJoin(lobby, other, 'Bob', BLUE, 2);
    // Ann reloads: a new connection, looking at nothing yet.
    const again = browser(lobby);
    lobby.handle(again, { t: 'resume', token: a.token });
    expect(again.last('map')!.gameId).toBe(a.id);
    expect(again.last('welcome')!.playerId).toBe(lobby.games.get(a.id)!.world.players[0]!.id);
    lobby.handle(again, { t: 'resume', token: 'unknown' });
    expect(again.last('forgotten')).toBeDefined();
  });

  it('leaves a game without ending it; ending it tells only its players and keeps an autosave', () => {
    const { lobby, saves } = setup();
    const ann = browser(lobby);
    const bob = browser(lobby);
    const a = startAndJoin(lobby, ann, 'Ann', RED, 1);
    const b = startAndJoin(lobby, bob, 'Bob', BLUE, 2);
    lobby.handle(ann, { t: 'leaveGame' });
    expect(ann.last('noGame')).toEqual({ t: 'noGame' });
    expect(lobby.games.has(a.id)).toBe(true);
    // In-game actions need a game again.
    lobby.handle(ann, { t: 'setSpeed', speed: 2 });
    expect(ann.last('error')!.message).toMatch(/No game/);

    lobby.handle(bob, { t: 'closeGame' });
    expect(lobby.games.has(b.id)).toBe(false);
    expect(lobby.games.has(a.id)).toBe(true);
    expect(bob.last('noGame')).toEqual({ t: 'noGame', reason: 'closed' });
    expect(saves.list().map((s) => s.name)).toEqual(['Autosave']);
  });

  it('closes games nobody plays or looks at after a while', () => {
    const { lobby } = setup();
    const ann = browser(lobby);
    lobby.handle(ann, { t: 'newGame', settings: SETTINGS });
    const id = ann.last('map')!.gameId;
    lobby.tick(10, 0);
    expect(lobby.games.has(id)).toBe(true); // Ann looks at it
    lobby.handle(ann, { t: 'leaveGame' });
    lobby.tick(10, 1000);
    lobby.tick(10, 1000 + EMPTY_GAME_MS - 1);
    expect(lobby.games.has(id)).toBe(true);
    lobby.tick(10, 1000 + EMPTY_GAME_MS);
    expect(lobby.games.has(id)).toBe(false);
  });

  it(`refuses more than ${MAX_GAMES} games`, () => {
    const { lobby } = setup();
    const b = browser(lobby);
    for (let i = 0; i < MAX_GAMES; i++) lobby.handle(b, { t: 'newGame', settings: { ...SETTINGS, seed: i } });
    expect(lobby.games.size).toBe(MAX_GAMES);
    lobby.handle(b, { t: 'newGame', settings: SETTINGS });
    expect(lobby.games.size).toBe(MAX_GAMES);
    expect(b.last('error')!.message).toMatch(/running already/);
  });

  it('keeps every running game across a restart and takes over the old current.json', () => {
    const { dir, lobby, running, saves } = setup();
    const ann = browser(lobby);
    const a = startAndJoin(lobby, ann, 'Ann', RED, 1);
    lobby.saveAll();
    // The single running game of an older version.
    const legacy = new SaveStore(dir);
    const old = GameServer.create({ ...SETTINGS, seed: 9 });
    old.join('Old', BLUE);
    legacy.write('current', old.toSave('Current game'));

    const restarted = new Lobby(running, saves, () => {});
    restarted.restore(legacy);
    expect([...restarted.games.keys()].sort()).toEqual([a.id, old.gameId].sort());
    expect(legacy.read('current')).toBeUndefined();
    const back = browser(restarted);
    restarted.handle(back, { t: 'resume', token: a.token });
    expect(back.last('welcome')).toBeDefined();
  });

  describe('pause (#49)', () => {
    function twoPlayers() {
      const { lobby, running } = setup();
      const ann = browser(lobby);
      const { id } = startAndJoin(lobby, ann, 'Ann', RED);
      const bob = browser(lobby);
      lobby.handle(bob, { t: 'watch', id });
      lobby.handle(bob, { t: 'join', name: 'Bob', color: BLUE });
      return { lobby, running, ann, bob, id, game: lobby.games.get(id)! };
    }

    it('lets player 1 pause: time stands still, nobody can act, the speed can still change', () => {
      const { lobby, ann, bob, id, game } = twoPlayers();
      lobby.tick(1000);
      const before = game.world.time;
      lobby.handle(ann, { t: 'pauseGame', paused: true });
      const state = bob.last('state')!;
      expect(state.pausedBy).toBe(game.world.players[0]!.id);
      expect(state.host).toBe(game.world.players[0]!.id);
      expect(bob.last('games')!.games.find((g) => g.id === id)!.paused).toBe(true);
      lobby.tick(5000);
      expect(game.world.time).toBe(before);

      const errors = bob.messages.length;
      lobby.handle(bob, { t: 'build', type: 'woodcutter', x: 1, y: 1 });
      expect(bob.messages.slice(errors).find((m) => m.t === 'error')).toEqual({ t: 'error', message: 'The game is paused' });
      lobby.handle(bob, { t: 'setSpeed', speed: 2 });
      expect(game.world.speed).toBe(2);

      lobby.handle(ann, { t: 'pauseGame', paused: false });
      lobby.tick(1000);
      expect(game.world.pausedBy).toBeUndefined();
      expect(game.world.time).toBeGreaterThan(before);
    });

    it('lets only the host pause; while player 1 is away the next player online is host', () => {
      const { lobby, ann, bob, game } = twoPlayers();
      lobby.handle(bob, { t: 'pauseGame', paused: true });
      expect(bob.last('error')!.message).toBe('Only Ann can pause or resume the game');
      expect(game.world.pausedBy).toBeUndefined();

      lobby.disconnect(ann);
      expect(lobby.host(game)).toBe(game.world.players[1]!.id);
      lobby.handle(bob, { t: 'pauseGame', paused: true });
      expect(game.world.pausedBy).toBe(game.world.players[1]!.id);
    });

    it('keeps the pause across a restart', () => {
      const { lobby, running, ann, id } = twoPlayers();
      lobby.handle(ann, { t: 'pauseGame', paused: true });
      const restarted = new Lobby(running, setup().saves, () => {});
      restarted.restore();
      const game = restarted.games.get(id)!;
      const time = game.world.time;
      restarted.tick(5000);
      expect(game.world.pausedBy).toBeDefined();
      expect(game.world.time).toBe(time);
    });
  });
});
