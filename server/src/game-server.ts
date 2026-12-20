import { randomUUID } from 'node:crypto';
import {
  BUILDING_TYPES,
  EMPTY_STOCK,
  GOLD_GOALS,
  MAP_SIZES,
  MAX_PLAYERS,
  PEOPLE_GOALS,
  PLAYER_COLORS,
  SPEEDS,
  START_AMOUNTS,
  TECHS,
  TERRAIN_CODES,
  TRADE_GOODS,
  addPlayer,
  advance,
  build,
  createWorld,
  demolish,
  generateTiles,
  reforest,
  digDeeper,
  research,
  setAutoSell,
  setReserve,
  toggleAutoPlant,
  toggleFullCut,
  togglePause,
  togglePriority,
  trade,
  upgrade,
  upgradeSavedWorld,
  type AutoSell,
  type BuildingType,
  type ClientMessage,
  type GameSettings,
  type MapSize,
  type MapType,
  type Resource,
  type Result,
  type SaveInfo,
  type ServerMessage,
  type Speed,
  type StartLevel,
  type TechId,
  type World,
  type BotLevel,
  type NewsKind,
  type NewsTopic,
  RESOURCE_NAMES,
  MUTABLE_NEWS,
  NEWS_LIMIT,
  RECEIVABLE_TOPICS,
  collectNews,
  placeVillage,
  runVillageTraders,
  runQuests,
  acceptQuest,
  declineQuest,
  deliverQuest,
  villageTrade,
  muteNews,
  receiveNews,
  deleteNews,
  readNews,
} from '../../shared/src/index.ts';
import { BOT_PROFILES, botTurn, createBot, type Bot } from '../../shared/src/bot.ts';

/** Names for computer opponents (#19); the game's seed picks one. */
export const BOT_NAMES: readonly string[] = [
  'Count Ulrich',
  'Lady Mathilde',
  'Abbot Konrad',
  'Baron Gottfried',
  'Countess Adelheid',
  'Margrave Otto',
  'Lady Hildegard',
  'Duke Heinrich',
];
const BOT_LEVEL_NAMES: Record<BotLevel, string> = { easy: 'easy', medium: 'medium', hard: 'hard' };
export const BOT_LEVELS = Object.keys(BOT_LEVEL_NAMES) as BotLevel[];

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

/** What a player does inside the running game. */
export type GameAction = Extract<
  ClientMessage,
  {
    t:
      | 'build'
      | 'upgrade'
      | 'toggle'
      | 'demolish'
      | 'setSpeed'
      | 'research'
      | 'trade'
      | 'autoSell'
      | 'setReserve'
      | 'priority'
      | 'fullCut'
      | 'autoPlant'
      | 'digDeeper'
      | 'villageTrade'
      | 'questAccept'
      | 'questDecline'
      | 'questDeliver'
      | 'newsRead'
      | 'newsMute'
      | 'newsReceive'
      | 'newsDelete'
      | 'reforest';
  }
>;

const NAME_PATTERN = /^[\p{L}\p{N} _-]{1,16}$/u;

/** One running game: the world and its player sessions. Knows nothing about sockets or files. */
export class GameServer {
  readonly world: World;
  /** Changes with every started or loaded game, so browsers notice the switch. */
  readonly gameId: string;
  private readonly tokens: Map<string, string>;
  /** Computer opponents (#19): their memory and the game time of their next decision. Not saved: a loaded game makes them anew. */
  private readonly bots = new Map<string, { bot: Bot; next: number }>();

  private constructor(world: World, tokens: Map<string, string>, gameId: string = randomUUID()) {
    this.world = world;
    this.tokens = tokens;
    this.gameId = gameId;
  }

  static create(settings: GameSettings): GameServer {
    const game = new GameServer(createWorld(settings), new Map());
    // The NPC village (#24) before anyone settles; the simulator's worlds have none.
    placeVillage(game.world);
    if (settings.bot) game.addBot(settings.bot);
    return game;
  }

  /** Adds the computer opponent: a player like any other, with a name, the last free colour and no session. */
  private addBot(level: BotLevel): void {
    const { players, settings } = this.world;
    const taken = new Set(players.map((p) => p.color));
    const color = [...PLAYER_COLORS].reverse().find((c) => !taken.has(c)) ?? PLAYER_COLORS[0]!;
    const name = `${BOT_NAMES[settings.seed % BOT_NAMES.length]} (bot, ${BOT_LEVEL_NAMES[level]})`;
    addPlayer(this.world, `bot-${randomUUID()}`, name, color).bot = level;
  }

  /** Whether a computer opponent plays in this game. */
  get hasBot(): boolean {
    return this.world.players.some((p) => p.bot && !p.kicked);
  }

  /** Every computer opponent whose time has come decides, as often as game time allows. */
  private runBots(): void {
    // A computer opponent settles after the first person did, far from them.
    const settled = this.world.players.some((p) => !p.bot && p.home);
    for (const player of this.world.players) {
      if (!player.bot || player.kicked) continue;
      let entry = this.bots.get(player.id);
      if (!entry) {
        entry = { bot: createBot(player.id, player.bot), next: this.world.time };
        this.bots.set(player.id, entry);
      }
      const { turnMs } = BOT_PROFILES[player.bot];
      if (!settled && !player.home) {
        entry.next = this.world.time;
        player.botPlan = 'waiting for you to place your main base';
        continue;
      }
      while (this.world.time >= entry.next) {
        const did = botTurn(this.world, entry.bot);
        const saving = entry.bot.waitingFor;
        player.botPlan = did ?? (saving ? `saving up for ${RESOURCE_NAMES[saving].toLowerCase()}` : player.botPlan);
        entry.next += turnMs;
      }
    }
  }

  /** Pass the saved gameId only to continue the same game; a loaded save is a new game for the browsers. */
  static fromSave(data: SaveData, gameId?: string): GameServer {
    // Saves from before victory goals existed lack these fields: they become endless games.
    const saved = data.world.settings;
    const settings: GameSettings = { ...saved, peopleGoal: saved.peopleGoal ?? 0, goldGoal: saved.goldGoal ?? 0 };
    const world: World = upgradeSavedWorld({
      ...data.world,
      winner: data.world.winner ?? null,
      settings,
      tiles: generateTiles(settings),
    });
    // Saves from before the village get one, where nobody's area reaches.
    placeVillage(world);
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

  /** Ends every session of the player (#50); the player and their buildings stay in the game. */
  kick(playerId: string): boolean {
    const player = this.world.players.find((p) => p.id === playerId);
    if (!player) return false;
    for (const [token, id] of this.tokens) if (id === playerId) this.tokens.delete(token);
    player.kicked = true;
    return true;
  }

  /** Handles a player's in-game action. */
  handle(playerId: string, msg: GameAction): Result {
    // While paused players may look around but not act; the speed may still be set (#49).
    if (this.world.pausedBy !== undefined && msg.t !== 'setSpeed' && !msg.t.startsWith('news')) return { ok: false, error: 'The game is paused' };
    switch (msg.t) {
      case 'build':
        return build(this.world, playerId, msg.type, msg.x, msg.y);
      case 'upgrade':
        return upgrade(this.world, playerId, msg.id, msg.free === true);
      case 'villageTrade':
        return villageTrade(this.world, playerId, msg.resource, msg.amount);
      case 'questAccept':
        return acceptQuest(this.world, playerId, msg.id);
      case 'questDecline':
        return declineQuest(this.world, playerId, msg.id);
      case 'questDeliver':
        return deliverQuest(this.world, playerId, msg.id);
      case 'toggle':
        return togglePause(this.world, playerId, msg.id);
      case 'demolish':
        return demolish(this.world, playerId, msg.id);
      case 'setSpeed':
        this.world.speed = msg.speed;
        return { ok: true };
      case 'research':
        return research(this.world, playerId, msg.tech);
      case 'trade':
        return trade(this.world, playerId, msg.resource, msg.amount, msg.route);
      case 'autoSell':
        return setAutoSell(this.world, playerId, msg.rules);
      case 'setReserve':
        return setReserve(this.world, playerId, msg.resource, msg.amount);
      case 'priority':
        return togglePriority(this.world, playerId, msg.id);
      case 'fullCut':
        return toggleFullCut(this.world, playerId, msg.id);
      case 'autoPlant':
        return toggleAutoPlant(this.world, playerId, msg.id);
      case 'digDeeper':
        return digDeeper(this.world, playerId, msg.id);
      case 'newsRead':
        return readNews(this.world, playerId, msg.upTo);
      case 'newsMute':
        return muteNews(this.world, playerId, msg.kind, msg.muted);
      case 'newsReceive':
        return receiveNews(this.world, playerId, msg.topic, msg.on);
      case 'newsDelete':
        return deleteNews(this.world, playerId, msg.ids);
      case 'reforest':
        return reforest(this.world, playerId, msg.id, msg.x, msg.y);
    }
  }

  /** Pauses the game (`by`: a player id or `admin`) or resumes it (`undefined`). */
  setPaused(by: string | undefined): void {
    if (by === undefined) delete this.world.pausedBy;
    else this.world.pausedBy = by;
  }

  /** Advances the game by `dt` milliseconds of real time; a paused game stands still. */
  tick(dt: number): void {
    if (this.world.pausedBy !== undefined) return;
    advance(this.world, dt * this.world.speed);
    this.runBots();
    runVillageTraders(this.world, dt * this.world.speed);
    runQuests(this.world);
    collectNews(this.world);
  }

  mapMessage(): ServerMessage {
    const { settings, width, height, tiles, village } = this.world;
    return { t: 'map', gameId: this.gameId, settings, width, height, tiles: tiles.map((t) => TERRAIN_CODES[t]).join(''), village };
  }

  /** `host`: the player who may pause and resume (the lobby knows who is online). */
  stateMessage(host?: string): ServerMessage {
    const { time, speed, players, buildings, winner, forest, ore, oreDigs, upkeepMs, pausedBy } = this.world;
    // The news memo is the server's bookkeeping (#22); browsers only need the news.
    const shown = players.map(({ newsMemo: _memo, ...p }) => p);
    return { t: 'state', time, speed, players: shown, buildings, winner, forest, ore, oreDigs, upkeepMs, pausedBy, host };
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
const MAX_AMOUNT = 10_000;
const isAmount = (v: unknown): v is number => isInt(v) && v >= 0 && v <= MAX_AMOUNT;

function parseAutoSell(v: unknown): AutoSell[] | undefined {
  if (!Array.isArray(v) || v.length > Object.keys(TRADE_GOODS).length) return undefined;
  const rules: AutoSell[] = [];
  for (const item of v) {
    if (typeof item !== 'object' || item === null) return undefined;
    const { resource, keep, max } = item as Record<string, unknown>;
    if (!isKey<Resource>(resource, TRADE_GOODS as Record<Resource, unknown>) || !isAmount(keep) || !isAmount(max)) return undefined;
    rules.push({ resource, keep, max });
  }
  return rules;
}

export const SAVE_ID_PATTERN = /^[a-z0-9-]{1,80}$/;

function parseSettings(v: unknown): GameSettings | undefined {
  if (typeof v !== 'object' || v === null) return undefined;
  const s = v as Record<string, unknown>;
  if (!isInt(s.seed) || s.seed < 0 || s.seed > 2 ** 31) return undefined;
  if (!isKey<MapType>(s.mapType, MAP_TYPES) || !isKey<MapSize>(s.mapSize, MAP_SIZES)) return undefined;
  if (!isKey<StartLevel>(s.start, START_AMOUNTS)) return undefined;
  if (!PEOPLE_GOALS.includes(s.peopleGoal as number) || !GOLD_GOALS.includes(s.goldGoal as number)) return undefined;
  if (s.bot !== undefined && !BOT_LEVELS.includes(s.bot as BotLevel)) return undefined;
  return {
    seed: s.seed,
    mapType: s.mapType,
    mapSize: s.mapSize,
    start: s.start,
    peopleGoal: s.peopleGoal as number,
    goldGoal: s.goldGoal as number,
    ...(BOT_LEVELS.includes(s.bot as BotLevel) ? { bot: s.bot as BotLevel } : {}),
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
      return isInt(m.id) ? { t: 'upgrade', id: m.id, ...(m.free === true ? { free: true } : {}) } : undefined;
    case 'toggle':
    case 'demolish':
    case 'priority':
    case 'fullCut':
    case 'autoPlant':
    case 'digDeeper':
      return isInt(m.id) ? { t: m.t, id: m.id } : undefined;
    case 'newsRead':
      return isInt(m.upTo) ? { t: 'newsRead', upTo: m.upTo } : undefined;
    case 'newsMute':
      return MUTABLE_NEWS.includes(m.kind as NewsKind) && typeof m.muted === 'boolean' ? { t: 'newsMute', kind: m.kind as NewsKind, muted: m.muted } : undefined;
    case 'newsReceive':
      return RECEIVABLE_TOPICS.includes(m.topic as NewsTopic) && typeof m.on === 'boolean' ? { t: 'newsReceive', topic: m.topic as NewsTopic, on: m.on } : undefined;
    case 'newsDelete':
      // At most a full list (NEWS_LIMIT) at once.
      return Array.isArray(m.ids) && m.ids.length <= NEWS_LIMIT && m.ids.every(isInt) ? { t: 'newsDelete', ids: m.ids as number[] } : undefined;
    case 'reforest':
      return isInt(m.id) && isInt(m.x) && isInt(m.y) ? { t: 'reforest', id: m.id, x: m.x, y: m.y } : undefined;
    case 'setReserve':
      return isKey<Resource>(m.resource, EMPTY_STOCK) && m.resource !== 'money' && isAmount(m.amount)
        ? { t: 'setReserve', resource: m.resource, amount: m.amount }
        : undefined;
    case 'pauseGame':
      return typeof m.paused === 'boolean' ? { t: 'pauseGame', paused: m.paused } : undefined;
    case 'setSpeed':
      return SPEEDS.includes(m.speed as Speed) ? { t: 'setSpeed', speed: m.speed as Speed } : undefined;
    case 'research':
      return isKey<TechId>(m.tech, TECHS) ? { t: 'research', tech: m.tech } : undefined;
    case 'trade':
      return isKey<Resource>(m.resource, TRADE_GOODS as Record<Resource, unknown>) && isInt(m.amount) && m.amount !== 0
        && Math.abs(m.amount) <= MAX_AMOUNT
        ? { t: 'trade', resource: m.resource, amount: m.amount, ...(m.route === 'harbor' || m.route === 'caravan' ? { route: m.route } : {}) }
        : undefined;
    case 'questAccept':
    case 'questDecline':
    case 'questDeliver':
      return isInt(m.id) ? { t: m.t, id: m.id } : undefined;
    case 'villageTrade':
      return isKey<Resource>(m.resource, TRADE_GOODS as Record<Resource, unknown>) && isInt(m.amount) && m.amount !== 0 && Math.abs(m.amount) <= MAX_AMOUNT
        ? { t: 'villageTrade', resource: m.resource, amount: m.amount }
        : undefined;
    case 'autoSell': {
      const rules = parseAutoSell(m.rules);
      return rules ? { t: 'autoSell', rules } : undefined;
    }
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
    case 'listGames':
      return { t: 'listGames' };
    case 'leaveGame':
      return { t: 'leaveGame' };
    case 'watch':
      return isString(m.id, 80) && m.id.length > 0 ? { t: 'watch', id: m.id } : undefined;
    case 'closeGame':
      return { t: 'closeGame' };
    default:
      return undefined;
  }
}
