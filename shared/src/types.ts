export type Terrain = 'ocean' | 'shallow' | 'mountain' | 'grass' | 'forest';

export function isWaterTerrain(terrain: Terrain | undefined): boolean {
  return terrain === 'ocean' || terrain === 'shallow';
}

export type Resource =
  | 'wood'
  | 'stone'
  | 'fish'
  | 'bread'
  | 'boards'
  | 'iron'
  | 'nails'
  | 'paper'
  | 'tiles'
  | 'glass'
  | 'windows'
  | 'money';
export const RESOURCES: readonly Resource[] = [
  'wood',
  'stone',
  'fish',
  'bread',
  'boards',
  'iron',
  'nails',
  'paper',
  'tiles',
  'glass',
  'windows',
  'money',
];
/** The goods the first game version had; the others appear once a player can make or buy them. */
export const BASIC_RESOURCES: readonly Resource[] = ['wood', 'stone', 'fish', 'bread', 'money'];

export type ProducerType =
  | 'woodcutter'
  | 'quarry'
  | 'fishery'
  | 'farm'
  | 'sawmill'
  | 'mine'
  | 'smithy'
  | 'papermill'
  | 'brickworks'
  | 'glassworks'
  | 'windowworks';
export type BuildingType = ProducerType | 'house' | 'warehouse' | 'library' | 'harbor';
/** Also the order of the number keys 1-9 in the client. */
export const BUILDING_TYPES: readonly BuildingType[] = [
  'woodcutter',
  'quarry',
  'fishery',
  'farm',
  'house',
  'warehouse',
  'library',
  'harbor',
  'sawmill',
  'mine',
  'smithy',
  'papermill',
  'brickworks',
  'glassworks',
  'windowworks',
];

export type Stock = Record<Resource, number>;
export type Cost = Partial<Stock>;

/** Research in the library: a new building type, or the next harbor level. */
export type TechId =
  | 'sawmill'
  | 'mine'
  | 'smithy'
  | 'papermill'
  | 'brickworks'
  | 'glassworks'
  | 'windowworks'
  | 'coastalTrade'
  | 'quay'
  | 'storageQuay'
  | 'tradingPost'
  | 'merchantGuild';

interface BuildingBase {
  id: number;
  owner: string;
  x: number;
  y: number;
  level: number;
}

export interface Producer extends BuildingBase {
  type: ProducerType;
  paused: boolean;
  /** Work done on the current batch, in milliseconds of game time. */
  progressMs: number;
  /** True while a finished batch waits for free storage. */
  blocked: boolean;
  /** True while a finished batch waits for its ingredients (sawmill, smithy, ...). */
  starved?: boolean;
}

/** What a house got at its last meal. */
export type Meal = 'none' | 'hungry' | 'one-kind' | 'both-kinds';

export interface House extends BuildingBase {
  type: 'house';
  residents: number;
  /** Time since the last meal, in milliseconds of game time. */
  timerMs: number;
  lastMeal: Meal;
}

export interface Warehouse extends BuildingBase {
  type: 'warehouse';
}

export interface Library extends BuildingBase {
  type: 'library';
}

/** The trader ship of a harbor: docked at the quay, or away until its next visit. */
export interface Trader {
  docked: boolean;
  /** Game time until the ship arrives (away) or leaves (docked), in milliseconds. */
  timerMs: number;
  /** What the trader still sells on this visit. */
  stock: Partial<Record<Resource, number>>;
  /** Money the trader still spends on the player's goods on this visit. */
  budget: number;
}

export interface Harbor extends BuildingBase {
  type: 'harbor';
  trader: Trader;
}

export type Building = Producer | House | Warehouse | Library | Harbor;

/** One trade with the trader: amount > 0 bought, < 0 sold; money is what the player paid or got. */
export interface TradeRecord {
  /** Game time of the trade, in milliseconds. */
  time: number;
  resource: Resource;
  amount: number;
  money: number;
  /** Sold by the auto-sell rules when the trader arrived. */
  auto: boolean;
}

/** Sell a good automatically when the trader arrives, keeping `keep` units; `max` 0 means no limit per visit. */
export interface AutoSell {
  resource: Resource;
  keep: number;
  max: number;
}

export interface Player {
  id: string;
  name: string;
  color: string;
  stock: Stock;
  /** Finished research; kept when the library is demolished. */
  research: TechId[];
  /** Highest library level this player ever had; sets the level limit of ordinary buildings. */
  libraryLevel: number;
  /** Set once the player first had enough residents for a library. */
  libraryOpen: boolean;
  /** Goods the harbor sells by itself when the trader arrives, in this order. */
  autoSell: AutoSell[];
  /** The latest trades, oldest first (TRADE_LOG_SIZE at most). */
  trades: TradeRecord[];
}

export type MapType = 'island' | 'coast' | 'lakes' | 'land';
export type MapSize = 'small' | 'medium' | 'large' | 'huge';
export type StartLevel = 'little' | 'middle' | 'much';
export type Speed = 1 | 2 | 5;

/** Everything chosen in the new-game configurator. The map follows from it. */
export interface GameSettings {
  seed: number;
  mapType: MapType;
  mapSize: MapSize;
  start: StartLevel;
  /** Residents needed to win; 0 = no people goal. */
  peopleGoal: number;
  /** Money needed to win; 0 = no gold goal. Both 0 is an endless game. */
  goldGoal: number;
}

/** The first player who reached a goal. The game goes on afterwards. */
export interface Winner {
  playerId: string;
  name: string;
  color: string;
  goal: 'people' | 'gold';
  /** Game time when the goal was reached, in milliseconds. */
  time: number;
}

export interface World {
  settings: GameSettings;
  /** Game time runs this many times faster than real time. */
  speed: Speed;
  width: number;
  height: number;
  /** Row-major terrain, one entry per cell. */
  tiles: Terrain[];
  /** Game time in milliseconds; only advances while the server runs. */
  time: number;
  nextId: number;
  players: Player[];
  buildings: Building[];
  winner: Winner | null;
}

export type Result = { ok: true } | { ok: false; error: string };
