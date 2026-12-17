// A headless game for the core tests: the bot (shared/src/bot.ts) plays the real rules, and the
// messages are what the server would send (server/src/game-server.ts stateMessage).
import { botTurn, createBot } from '../../../shared/src/bot.ts';
import {
  DEFAULT_SETTINGS,
  TERRAIN_CODES,
  addPlayer,
  advance,
  build,
  createWorld,
  type GameSettings,
  type ServerMessage,
  type World,
} from '../../../shared/src/index.ts';
import { ClientCore } from '../src/core.ts';
import type { CoreEvent } from '../src/events.ts';
import type { Button, InitData, Output, SceneView } from '../src/view.ts';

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

/** PlebusKit SceneView.merged(over:), the same rule in TypeScript. */
export function mergedScene(delta: SceneView, old: SceneView | null): SceneView {
  if (!old) return delta;
  const out = { ...delta };
  if (out.territories === null && delta.versions.territories === old.versions.territories) out.territories = old.territories;
  if (out.forest === null && delta.versions.forest === old.versions.forest) {
    out.forest = old.forest;
    out.trees = old.trees;
  }
  if (out.ore === null && delta.versions.ore === old.versions.ore) out.ore = old.ore;
  if (out.wilds === null && delta.versions.patches === old.versions.patches) {
    out.wilds = old.wilds;
    out.ground = old.ground;
  }
  return out;
}

/**
 * The bot plays on for `steps` states of 5 s each, as the app sees them: after every state the
 * delta Swift would fetch (scene(known) with the versions it has, as on the wire), that delta
 * merged over the last scene, and the full scene to compare with. Deterministic.
 */
export function playScene(steps: number): { delta: SceneView; merged: SceneView; full: SceneView }[] {
  const world = midGame(5);
  const h = new Harness().playAs(world, 'bot');
  const bot = createBot('bot');
  const me = world.players.find((p) => p.id === 'bot')!;
  const wc = world.buildings.find((b) => b.type === 'woodcutter')!;
  const out: { delta: SceneView; merged: SceneView; full: SceneView }[] = [];
  let have: SceneView | null = null;
  for (let step = 0; step < steps; step++) {
    botTurn(world, bot);
    // The bot alone grows slowly here: a warehouse now and then so the territory grows too.
    if (step % 40 === 20) {
      me.stock.wood += 500;
      me.stock.stone += 500;
      me.stock.money += 5000;
      search: for (let y = 0; y < world.height - 1; y++) for (let x = 0; x < world.width - 1; x++) if (build(world, 'bot', 'warehouse', x, y).ok) break search;
    }
    for (let i = 0; i < 5; i++) advance(world, 1_000);
    h.now += 5_000;
    h.msg(stateMessage(world, 'bot'));
    // Now and then something on the map besides the state: a selection, placing, cancel.
    if (step % 7 === 3) h.ev({ e: 'tapCell', x: wc.x, y: wc.y });
    if (step % 11 === 5) h.tap('build.pick:woodcutter');
    if (step % 13 === 8) h.ev({ e: 'cancel' });
    const delta = JSON.parse(JSON.stringify(h.core.scene.view(have?.versions))) as SceneView;
    have = mergedScene(delta, have);
    out.push({ delta, merged: have, full: JSON.parse(JSON.stringify(h.core.scene.view())) as SceneView });
  }
  return out;
}

/** Every Button in a view (anything with id, label, enabled and action). */
export function buttons(o: unknown, out: Button[] = []): Button[] {
  if (Array.isArray(o)) for (const x of o) buttons(x, out);
  else if (o && typeof o === 'object') {
    const r = o as Record<string, unknown>;
    if (typeof r.id === 'string' && Array.isArray(r.label) && typeof r.action === 'object' && typeof r.enabled === 'boolean') out.push(r as unknown as Button);
    else for (const v of Object.values(r)) buttons(v, out);
  }
  return out;
}
