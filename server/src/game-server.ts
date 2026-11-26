import { randomUUID } from 'node:crypto';
import {
  BUILDING_TYPES,
  MAX_PLAYERS,
  PLAYER_COLORS,
  TERRAIN_CODES,
  addPlayer,
  advance,
  build,
  createWorld,
  demolish,
  togglePause,
  upgrade,
  type BuildingType,
  type ClientMessage,
  type Result,
  type ServerMessage,
  type World,
} from '../../shared/src/index.ts';

export interface SaveData {
  version: 1;
  world: World;
  /** Resume token -> player id. Never sent to browsers. */
  tokens: Record<string, string>;
}

const NAME_PATTERN = /^[\p{L}\p{N} _-]{1,16}$/u;

/** Owns the world and the player sessions; knows nothing about sockets or files. */
export class GameServer {
  readonly world: World;
  private readonly tokens: Map<string, string>;

  private constructor(world: World, tokens: Map<string, string>) {
    this.world = world;
    this.tokens = tokens;
  }

  static fresh(seed: number): GameServer {
    return new GameServer(createWorld(seed), new Map());
  }

  static fromSave(data: SaveData): GameServer {
    return new GameServer(data.world, new Map(Object.entries(data.tokens)));
  }

  toSave(): SaveData {
    return { version: 1, world: this.world, tokens: Object.fromEntries(this.tokens) };
  }

  join(rawName: string, color: string): { token: string; playerId: string } | { error: string } {
    const name = rawName.trim();
    if (!NAME_PATTERN.test(name)) return { error: 'Use 1-16 letters, digits, spaces, - or _' };
    if (!PLAYER_COLORS.includes(color)) return { error: 'Unknown colour' };
    const { players } = this.world;
    if (players.some((p) => p.name.toLowerCase() === name.toLowerCase())) return { error: 'Name is taken' };
    if (players.some((p) => p.color === color)) return { error: 'Colour is taken' };
    if (players.length >= MAX_PLAYERS) return { error: `The map is full (${MAX_PLAYERS} players)` };
    const playerId = randomUUID();
    const token = randomUUID();
    addPlayer(this.world, playerId, name, color);
    this.tokens.set(token, playerId);
    return { token, playerId };
  }

  resume(token: string): string | undefined {
    return this.tokens.get(token);
  }

  handle(playerId: string, msg: ClientMessage): Result {
    switch (msg.t) {
      case 'build':
        return build(this.world, playerId, msg.type, msg.x, msg.y);
      case 'upgrade':
        return upgrade(this.world, playerId, msg.id);
      case 'toggle':
        return togglePause(this.world, playerId, msg.id);
      case 'demolish':
        return demolish(this.world, playerId, msg.id);
      case 'join':
      case 'resume':
        return { ok: false, error: 'Already logged in' };
    }
  }

  tick(dt: number): void {
    advance(this.world, dt);
  }

  mapMessage(): ServerMessage {
    const { width, height, tiles } = this.world;
    return { t: 'map', width, height, tiles: tiles.map((t) => TERRAIN_CODES[t]).join('') };
  }

  stateMessage(): ServerMessage {
    const { time, players, buildings } = this.world;
    return { t: 'state', time, players, buildings };
  }
}

const isInt = (v: unknown): v is number => Number.isSafeInteger(v);
const isString = (v: unknown, max: number): v is string => typeof v === 'string' && v.length <= max;

/** Parses and validates a raw message from a browser; returns undefined for anything malformed. */
export function parseClientMessage(raw: string): ClientMessage | undefined {
  let m: Record<string, unknown>;
  try {
    m = JSON.parse(raw);
  } catch {
    return undefined;
  }
  if (typeof m !== 'object' || m === null) return undefined;
  switch (m.t) {
    case 'join':
      return isString(m.name, 64) && isString(m.color, 16) ? { t: 'join', name: m.name, color: m.color } : undefined;
    case 'resume':
      return isString(m.token, 64) ? { t: 'resume', token: m.token } : undefined;
    case 'build':
      return BUILDING_TYPES.includes(m.type as BuildingType) && isInt(m.x) && isInt(m.y)
        ? { t: 'build', type: m.type as BuildingType, x: m.x, y: m.y }
        : undefined;
    case 'upgrade':
    case 'toggle':
    case 'demolish':
      return isInt(m.id) ? { t: m.t, id: m.id } : undefined;
    default:
      return undefined;
  }
}
