// Balance values, taken from Entwurf/Gebaeude_Tabellen.xlsx unless noted.
import type {
  BuildingType,
  Cost,
  GameSettings,
  MapSize,
  ProducerType,
  Resource,
  Speed,
  StartLevel,
  Stock,
  Terrain,
} from './types.ts';

export const MAX_LEVEL = 10;
/** Every building covers FOOTPRINT x FOOTPRINT cells. */
export const FOOTPRINT = 2;
export const MAX_PLAYERS = 4;
export const PLAYER_COLORS: readonly string[] = ['#e5484d', '#3e8ef7', '#f5a524', '#a855f7'];

export const MAP_SIZES: Record<MapSize, { width: number; height: number }> = {
  small: { width: 128, height: 80 },
  medium: { width: 192, height: 120 },
  large: { width: 256, height: 160 },
  huge: { width: 384, height: 240 },
};

/** Starting wood, stone and money; also the storage per resource before warehouses. */
export const START_AMOUNTS: Record<StartLevel, number> = { little: 50, middle: 75, much: 100 };
export const START_FOOD = 5;
export const SPEEDS: readonly Speed[] = [1, 2, 5];

/** Victory goals; 0 means the goal is off. */
export const PEOPLE_GOALS: readonly number[] = [0, 500, 1000, 1500];
export const GOLD_GOALS: readonly number[] = [0, 1000, 2000, 3000];

export const DEFAULT_SETTINGS: Omit<GameSettings, 'seed'> = {
  mapType: 'island',
  mapSize: 'small',
  start: 'little',
  peopleGoal: 0,
  goldGoal: 0,
};

export function startStock(start: StartLevel): Stock {
  const amount = START_AMOUNTS[start];
  return { wood: amount, stone: amount, fish: START_FOOD, bread: START_FOOD, money: amount };
}

export const HOUSE_INTERVAL_MS = 60_000;
export const HOUSE_RESIDENTS_PER_LEVEL = 10;
export const MONEY_PER_RESIDENT = 1;
/** Money multiplier when a house is fed with both fish and bread. */
export const BOTH_FOODS_MULTIPLIER = 1.5;
export const WAREHOUSE_CAPACITY_PER_LEVEL = 10;

export const PRODUCES: Record<ProducerType, Resource> = {
  woodcutter: 'wood',
  quarry: 'stone',
  fishery: 'fish',
  farm: 'bread',
};

/** A building of this type must touch (share an edge with) at least one cell of this terrain. */
export const REQUIRED_NEIGHBOR: Partial<Record<BuildingType, Terrain>> = {
  quarry: 'mountain',
  fishery: 'ocean',
};

/** Level 1: 10 s per unit, each level 1 s faster, level 10: 1 s. */
export function productionMs(level: number): number {
  return (11 - level) * 1000;
}

export function houseCapacity(level: number): number {
  return level * HOUSE_RESIDENTS_PER_LEVEL;
}

export function warehouseCapacity(level: number): number {
  return level * WAREHOUSE_CAPACITY_PER_LEVEL;
}

/** Cost to build (level 1) or to upgrade to `level`. */
export function costFor(type: BuildingType, level: number): Cost {
  const n = level;
  switch (type) {
    case 'woodcutter':
      return n === 1 ? { stone: 12, money: 10 } : { stone: n + 8, money: n + 8 };
    case 'quarry':
      return n === 1 ? { wood: 12, money: 10 } : { wood: n + 8, money: n + 8 };
    case 'fishery':
    case 'farm':
      return { wood: n + 9, stone: n + 9, money: n + 9 };
    case 'house':
      return { wood: n + 9, stone: n + 9 };
    case 'warehouse':
      return n === 1 ? { wood: 10, stone: 10, money: 10 } : { wood: n + 3, stone: n + 3, money: n + 3 };
  }
}
