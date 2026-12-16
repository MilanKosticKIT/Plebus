// A headless game for the core tests: the bot (shared/src/bot.ts) plays the real rules, and the
// messages are what the server would send (server/src/game-server.ts stateMessage).
import { botTurn, createBot } from '../../../shared/src/bot.ts';
import {
  DEFAULT_SETTINGS,
  TERRAIN_CODES,
  addPlayer,
  advance,
  createWorld,
  type GameSettings,
  type ServerMessage,
  type World,
} from '../../../shared/src/index.ts';
import { ClientCore } from '../src/core.ts';
import type { CoreEvent } from '../src/events.ts';
import type { InitData, Output } from '../src/view.ts';

export const SETTINGS: GameSettings = { ...DEFAULT_SETTINGS, seed: 4242, mapType: 'coast', mapSize: 'small', start: 'much', peopleGoal: 500, goldGoal: 5000 };
export const GAME_ID = 'g1';

/** A world where the bot played `minutes` game minutes; one more player watches. */
export function playedWorld(minutes: number, settings: GameSettings = SETTINGS): World {
  const world = createWorld(settings);
  addPlayer(world, 'bot', 'Bot', '#f5a524');
  const bot = createBot('bot');
  const end = minutes * 60_000;
  let nextTurn = 0;
  while (world.time < end) {
    if (world.time >= nextTurn) {
      nextTurn += 5_000;
      botTurn(world, bot);
    }
    advance(world, 1_000);
  }
  return world;
}

const cache = new Map<number, string>();
/** The same played world, as a fresh copy (JSON round trip, like the wire). */
export function midGame(minutes = 45): World {
  if (!cache.has(minutes)) cache.set(minutes, JSON.stringify(playedWorld(minutes)));
  return JSON.parse(cache.get(minutes)!) as World;
}

export function mapMessage(world: World, gameId = GAME_ID): ServerMessage {
  return { t: 'map', gameId, settings: world.settings, width: world.width, height: world.height, tiles: world.tiles.map((t) => TERRAIN_CODES[t]).join(''), village: world.village };
}

export function stateMessage(world: World, host?: string): ServerMessage {
  const { time, speed, players, buildings, winner, forest, ore, oreDigs, upkeepMs, pausedBy } = world;
  return { t: 'state', time, speed, players, buildings, winner, forest, ore, oreDigs, upkeepMs, pausedBy, host };
}

export const INIT: InitData = {
  version: '1.8.1',
  known: [],
  current: null,
  nerd: false,
  buildBarOpen: true,
  manualBase: 'https://plebus.milan-kostic.ch/manual/',
  randomSeed: 7,
  epochMs: Date.UTC(2026, 11, 16, 18, 0),
  nowMs: 0,
};

/** A core plus a clock; every call returns its output. */
export class Harness {
  readonly core: ClientCore;
  now = 1_000;
  last: Output = ClientCore.emptyOutput();

  constructor(init: Partial<InitData> = {}) {
    this.core = new ClientCore({ ...INIT, ...init });
  }

  online(online = true): Output {
    return (this.last = this.core.connection(online, this.now));
  }

  msg(m: ServerMessage): Output {
    return (this.last = this.core.server(JSON.stringify(m), this.now));
  }

  ev(e: CoreEvent): Output {
    return (this.last = this.core.event(e, this.now));
  }

  tap(id: string): Output {
    return this.ev({ e: 'button', id });
  }

  view() {
    return this.core.view(this.now);
  }

  /** Watches `world` and plays as `playerId` (as after join → welcome). */
  playAs(world: World, playerId: string, token = 'tok-1', host = 'bot'): this {
    this.online();
    this.msg({ t: 'games', games: [{ id: GAME_ID, settings: world.settings, players: world.players.map(({ name, color }) => ({ name, color })), time: world.time }] });
    this.tap(`game.open:${GAME_ID}`);
    this.msg(mapMessage(world));
    this.msg(stateMessage(world, host));
    this.msg({ t: 'welcome', token, playerId });
    // The next state, as from the server every 200 ms (the main base is suggested on a state).
    this.msg(stateMessage(world, host));
    return this;
  }
}

/** The world with a second, human player "Milan" who has no main base yet. */
export function withHuman(world: World): World {
  addPlayer(world, 'p2', 'Milan', '#3e8ef7');
  return world;
}
