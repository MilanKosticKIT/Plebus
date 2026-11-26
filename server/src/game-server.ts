import { randomUUID } from 'node:crypto';
import {
  BUILDING_TYPES,
  GOLD_GOALS,
  MAP_SIZES,
  MAX_PLAYERS,
  PEOPLE_GOALS,
  PLAYER_COLORS,
  SPEEDS,
  START_AMOUNTS,
  TERRAIN_CODES,
  addPlayer,
  advance,
  build,
  createWorld,
  demolish,
  generateTiles,
  togglePause,
  upgrade,
  type BuildingType,
  type ClientMessage,
  type GameSettings,
  type MapSize,
  type MapType,
  type Result,
  type SaveInfo,
  type ServerMessage,
  type Speed,
  type StartLevel,
  type World,
} from '../../shared/src/index.ts';

/** A saved game. The terrain is not stored: it is generated again from the settings. */
export interface SaveData {
  version: 2;
  name: string;
  savedAt: string;
  /** Lets the server continue the running game after a restart without browsers seeing a new game. */
  gameId?: string;
  world: Omit<World, 'tiles'>;
  /** Resume token -> player id. Never sent to browsers. */
  tokens: Record<string, string>;
}

const NAME_PATTERN = /^[\p{L}\p{N} _-]{1,16}$/u;

/** One running game: the world and its player sessions. Knows nothing about sockets or files. */
export class GameServer {
  readonly world: World;
  /** Changes with every started or loaded game, so browsers notice the switch. */
  readonly gameId: string;
  private readonly tokens: Map<string, string>;

  private constructor(world: World, tokens: Map<string, string>, gameId: string = randomUUID()) {
    this.world = world;
    this.tokens = tokens;
    this.gameId = gameId;
  }

  static create(settings: GameSettings): GameServer {
    return new GameServer(createWorld(settings), new Map());
  }

  /** Pass the saved gameId only to continue the same game; a loaded save is a new game for the browsers. */
  static fromSave(data: SaveData, gameId?: string): GameServer {
    // Saves from before victory goals existed lack these fields: they become endless games.
    const saved = data.world.settings;
    const settings: GameSettings = { ...saved, peopleGoal: saved.peopleGoal ?? 0, goldGoal: saved.goldGoal ?? 0 };
    const world: World = { ...data.world, winner: data.world.winner ?? null, settings, tiles: generateTiles(settings) };
    return new GameServer(world, new Map(Object.entries(data.tokens)), gameId);
  }

  toSave(name: string): SaveData {
    const { tiles: _tiles, ...world } = this.world;
    return {
      version: 2,
      name,
      savedAt: new Date().toISOString(),
      gameId: this.gameId,
      world,
      tokens: Object.fromEntries(this.tokens),
    };
  }

  join(rawName: string, color: string): { token: string; playerId: string } | { error: string } {
    const name = rawName.trim();
    if (!NAME_PATTERN.test(name)) return { error: 'Use 1-16 letters, digits, spaces, - or _' };
    if (!PLAYER_COLORS.includes(color)) return { error: 'Unknown colour' };
    const { players } = this.world;
    if (players.some((p) => p.name.toLowerCase() === name.toLowerCase())) return { error: 'Name is taken' };
    if (players.some((p) => p.color === color)) return { error: 'Colour is taken' };
    if (players.length >= MAX_PLAYERS) return { error: `The game is full (${MAX_PLAYERS} players)` };
    const playerId = randomUUID();
    const token = randomUUID();
    addPlayer(this.world, playerId, name, color);
    this.tokens.set(token, playerId);
    return { token, playerId };
  }

  resume(token: string): string | undefined {
    return this.tokens.get(token);
  }

  /** Handles a player's in-game action. */
  handle(playerId: string, msg: Extract<ClientMessage, { t: 'build' | 'upgrade' | 'toggle' | 'demolish' | 'setSpeed' }>): Result {
    switch (msg.t) {
      case 'build':
        return build(this.world, playerId, msg.type, msg.x, msg.y);
      case 'upgrade':
        return upgrade(this.world, playerId, msg.id);
      case 'toggle':
        return togglePause(this.world, playerId, msg.id);
      case 'demolish':
        return demolish(this.world, playerId, msg.id);
      case 'setSpeed':
        this.world.speed = msg.speed;
        return { ok: true };
    }
  }

  /** Advances the game by `dt` milliseconds of real time. */
  tick(dt: number): void {
    advance(this.world, dt * this.world.speed);
  }

  mapMessage(): ServerMessage {
    const { settings, width, height, tiles } = this.world;
    return { t: 'map', gameId: this.gameId, settings, width, height, tiles: tiles.map((t) => TERRAIN_CODES[t]).join('') };
  }

  stateMessage(): ServerMessage {
    const { time, speed, players, buildings, winner } = this.world;
    return { t: 'state', time, speed, players, buildings, winner };
  }
}

export function saveInfo(id: string, data: SaveData): SaveInfo {
  const { name, savedAt, world } = data;
  return { id, name, savedAt, settings: world.settings, time: world.time, players: world.players.map(({ name, color }) => ({ name, color })) };
}

const isInt = (v: unknown): v is number => Number.isSafeInteger(v);
const isString = (v: unknown, max: number): v is string => typeof v === 'string' && v.length <= max;
const isKey = <T extends string>(v: unknown, record: Record<T, unknown>): v is T => typeof v === 'string' && Object.hasOwn(record, v);
const MAP_TYPES: Record<MapType, true> = { island: true, coast: true, lakes: true, land: true };
export const SAVE_ID_PATTERN = /^[a-z0-9-]{1,80}$/;

function parseSettings(v: unknown): GameSettings | undefined {
  if (typeof v !== 'object' || v === null) return undefined;
  const s = v as Record<string, unknown>;
  if (!isInt(s.seed) || s.seed < 0 || s.seed > 2 ** 31) return undefined;
  if (!isKey<MapType>(s.mapType, MAP_TYPES) || !isKey<MapSize>(s.mapSize, MAP_SIZES)) return undefined;
  if (!isKey<StartLevel>(s.start, START_AMOUNTS)) return undefined;
  if (!PEOPLE_GOALS.includes(s.peopleGoal as number) || !GOLD_GOALS.includes(s.goldGoal as number)) return undefined;
  return {
    seed: s.seed,
    mapType: s.mapType,
    mapSize: s.mapSize,
    start: s.start,
    peopleGoal: s.peopleGoal as number,
    goldGoal: s.goldGoal as number,
  };
}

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
    case 'setSpeed':
      return SPEEDS.includes(m.speed as Speed) ? { t: 'setSpeed', speed: m.speed as Speed } : undefined;
    case 'newGame': {
      const settings = parseSettings(m.settings);
      return settings ? { t: 'newGame', settings } : undefined;
    }
    case 'loadGame':
      return typeof m.id === 'string' && SAVE_ID_PATTERN.test(m.id) ? { t: 'loadGame', id: m.id } : undefined;
    case 'saveGame': {
      const name = typeof m.name === 'string' ? m.name.trim() : '';
      return name.length >= 1 && name.length <= 40 && !/\p{Cc}/u.test(name) ? { t: 'saveGame', name } : undefined;
    }
    case 'listSaves':
      return { t: 'listSaves' };
    case 'closeGame':
      return { t: 'closeGame' };
    default:
      return undefined;
  }
}
