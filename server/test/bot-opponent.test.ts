import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { BOT_PROFILES } from '../../shared/src/bot.ts';
import { PLAYER_COLORS, checkPlacement, suggestStart, type GameSettings, type ServerMessage } from '../../shared/src/index.ts';
import { BOT_NAMES, GameServer, parseClientMessage } from '../src/game-server.ts';
import { Lobby, type Client } from '../src/lobby.ts';
import { SaveStore } from '../src/saves.ts';

const [RED] = PLAYER_COLORS as [string];
const SETTINGS: GameSettings = { seed: 3, mapType: 'land', mapSize: 'small', start: 'much', peopleGoal: 0, goldGoal: 0 };

/** The person places their main base where the game suggests. */
function settle(game: GameServer, playerId: string): { x: number; y: number } {
  const spot = suggestStart(game.world, playerId, (x, y) => checkPlacement(game.world, 'warehouse', x, y).ok)!;
  expect(game.handle(playerId, { t: 'build', type: 'warehouse', x: spot.x, y: spot.y })).toEqual({ ok: true });
  return spot;
}

describe('computer opponent (#19)', () => {
  it('is a player with a name, its level and the last free colour, without a session', () => {
    const game = GameServer.create({ ...SETTINGS, bot: 'medium' });
    const [bot] = game.world.players;
    expect(bot).toMatchObject({ bot: 'medium', name: `${BOT_NAMES[3]} (bot, medium)`, color: PLAYER_COLORS.at(-1) });
    expect(game.hasBot).toBe(true);
    expect(GameServer.create(SETTINGS).world.players).toEqual([]);
    // A person can still join, just not in the bot's colour.
    expect(game.join('Ann', PLAYER_COLORS.at(-1)!)).toEqual({ error: 'Colour is taken' });
    expect(game.join('Ann', RED)).toHaveProperty('playerId');
  });

  it('waits for the first person to settle, then settles far from them and builds', () => {
    const game = GameServer.create({ ...SETTINGS, bot: 'hard' });
    const bot = game.world.players[0]!;
    const { playerId } = game.join('Ann', RED) as { playerId: string };
    game.tick(60_000);
    expect(bot.home).toBeUndefined();
    expect(bot.botPlan).toMatch(/waiting for you/);
    const ann = settle(game, playerId);
    for (let i = 0; i < 60; i++) game.tick(1_000);
    expect(bot.home).toBeDefined();
    expect(Math.hypot(bot.home!.x - ann.x, bot.home!.y - ann.y)).toBeGreaterThan(30);
    expect(game.world.buildings.filter((b) => b.owner === bot.id).length).toBeGreaterThan(1);
    expect(bot.botPlan).toBeTruthy();
  });

  it('plays slower and smaller at lower levels', () => {
    expect(BOT_PROFILES.easy.turnMs).toBe(20_000);
    expect(BOT_PROFILES.medium.turnMs).toBe(10_000);
    expect(BOT_PROFILES.hard.turnMs).toBe(5_000);
    const game = GameServer.create({ ...SETTINGS, bot: 'easy' });
    const bot = game.world.players[0]!;
    const { playerId } = game.join('Ann', RED) as { playerId: string };
    settle(game, playerId);
    for (let i = 0; i < 30 * 60; i++) game.tick(1_000);
    const own = game.world.buildings.filter((b) => b.owner === bot.id);
    expect(own.length).toBeGreaterThan(3);
    expect(Math.max(...own.map((b) => b.level))).toBeLessThanOrEqual(BOT_PROFILES.easy.maxLevel);
    expect(own.some((b) => b.type === 'harbor' || b.type === 'caravan')).toBe(false);
  });

  it('comes back after loading: same level, new memory', () => {
    const game = GameServer.create({ ...SETTINGS, bot: 'hard' });
    const { playerId } = game.join('Ann', RED) as { playerId: string };
    settle(game, playerId);
    for (let i = 0; i < 30; i++) game.tick(1_000);
    const loaded = GameServer.fromSave(JSON.parse(JSON.stringify(game.toSave('test'))));
    const bot = loaded.world.players.find((p) => p.bot)!;
    const before = loaded.world.buildings.filter((b) => b.owner === bot.id).length;
    for (let i = 0; i < 120; i++) loaded.tick(1_000);
    expect(loaded.world.buildings.filter((b) => b.owner === bot.id).length).toBeGreaterThan(before);
  });

  it('is chosen in the new game settings; unknown levels are refused', () => {
    const msg = (bot: unknown) => parseClientMessage(JSON.stringify({ t: 'newGame', settings: { ...SETTINGS, bot } }));
    expect(msg('easy')).toEqual({ t: 'newGame', settings: { ...SETTINGS, bot: 'easy' } });
    expect(msg(undefined)).toEqual({ t: 'newGame', settings: SETTINGS });
    expect(msg('godlike')).toBeUndefined();
  });
});

class Browser implements Client {
  messages: ServerMessage[] = [];
  send(msg: ServerMessage): void {
    this.messages.push(msg);
  }
}

const dirs: string[] = [];
afterEach(() => {
  for (const dir of dirs.splice(0)) rmSync(dir, { recursive: true, force: true });
});

describe('a game with a computer opponent in the lobby (#19)', () => {
  it('stands still while no person plays in it', () => {
    const dir = mkdtempSync(join(tmpdir(), 'plebus-bot-'));
    dirs.push(dir);
    const lobby = new Lobby(new SaveStore(join(dir, 'running')), new SaveStore(join(dir, 'saves')), () => {});
    const ann = new Browser();
    lobby.connect(ann);
    lobby.handle(ann, { t: 'newGame', settings: { ...SETTINGS, bot: 'easy' } });
    const game = [...lobby.games.values()][0]!;
    // Only looking, nobody plays yet: the game waits.
    lobby.tick(1_000);
    expect(game.world.time).toBe(0);
    expect(lobby.list()[0]!.paused).toBe(true);
    lobby.handle(ann, { t: 'join', name: 'Ann', color: RED });
    lobby.tick(1_000);
    expect(game.world.time).toBe(1_000);
    expect(lobby.list()[0]!.paused).toBe(false);
    lobby.disconnect(ann);
    lobby.tick(1_000);
    expect(game.world.time).toBe(1_000);
    // The bot alone does not keep the game open, the autosave does that.
    expect(lobby.waitingForPeople(game)).toBe(true);
  });
});
