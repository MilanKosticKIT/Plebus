export type Terrain = 'ocean' | 'shallow' | 'mountain' | 'grass' | 'forest';

export function isWaterTerrain(terrain: Terrain | undefined): boolean {
  return terrain === 'ocean' || terrain === 'shallow';
}

export type Resource = 'wood' | 'stone' | 'fish' | 'bread' | 'money';
export const RESOURCES: readonly Resource[] = ['wood', 'stone', 'fish', 'bread', 'money'];

export type ProducerType = 'woodcutter' | 'quarry' | 'fishery' | 'farm';
export type BuildingType = ProducerType | 'house' | 'warehouse';
export const BUILDING_TYPES: readonly BuildingType[] = [
  'woodcutter',
  'quarry',
  'fishery',
  'farm',
  'house',
  'warehouse',
];

export type Stock = Record<Resource, number>;
export type Cost = Partial<Stock>;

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
  /** Work done on the current unit, in milliseconds of game time. */
  progressMs: number;
  /** True while a finished unit waits for free storage. */
  blocked: boolean;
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

export type Building = Producer | House | Warehouse;

export interface Player {
  id: string;
  name: string;
  color: string;
  stock: Stock;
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
