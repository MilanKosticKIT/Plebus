// All balance values of the game live in this file: costs, production, food, storage,
// library, research, harbor and trade. Rules, statistics and the client read them from here.
// The values for the library, the new goods and the harbor are first suggestions from
// Entwurf/Wirtschaftsausbau-und-Hafenhandel.md and are meant to be tuned.
import type {
  BuildingType,
  Cost,
  GameSettings,
  Improvement,
  MapSize,
  MapType,
  ProducerType,
  Resource,
  Speed,
  StartLevel,
  Stock,
  TechId,
} from './types.ts';

export const MAX_LEVEL = 5;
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

/** Starting wood and stone; also the storage per resource before warehouses. */
export const START_AMOUNTS: Record<StartLevel, number> = { little: 50, middle: 75, much: 100 };
/** Starting money: more than wood and stone, since every building costs upkeep. */
export const START_MONEY: Record<StartLevel, number> = { little: 150, middle: 225, much: 300 };
export const START_FOOD = 5;
export const SPEEDS: readonly Speed[] = [1, 2, 5];

/** Victory goals; 0 means the goal is off. */
export const PEOPLE_GOALS: readonly number[] = [0, 500, 1000, 1500];
/**
 * Each gold goal takes about as long as the people goal beside it (simulator, 2026-12-08, median
 * over all maps and start amounts: 500 people and 5,000 gold ≈ 98 min, 1000 and 35,000 ≈ 150 min,
 * 1500 and 125,000 ≈ 208 min).
 */
export const GOLD_GOALS: readonly number[] = [0, 5_000, 35_000, 125_000];

export const DEFAULT_SETTINGS: Omit<GameSettings, 'seed'> = {
  mapType: 'island',
  mapSize: 'small',
  start: 'little',
  peopleGoal: 0,
  goldGoal: 0,
};

/** Goods a player owns nothing of; filled in for new players and old saves. */
export const EMPTY_STOCK: Stock = {
  wood: 0,
  stone: 0,
  fish: 0,
  bread: 0,
  boards: 0,
  iron: 0,
  nails: 0,
  paper: 0,
  tiles: 0,
  glass: 0,
  windows: 0,
  cider: 0,
  furniture: 0,
  books: 0,
  wool: 0,
  cloth: 0,
  money: 0,
};

export function startStock(start: StartLevel): Stock {
  const amount = START_AMOUNTS[start];
  return { ...EMPTY_STOCK, wood: amount, stone: amount, fish: START_FOOD, bread: START_FOOD, money: START_MONEY[start] };
}

// --- Houses, food, storage -----------------------------------------------------

/** Time between two meals of a house; a fed house gains one resident per meal. */
export const HOUSE_INTERVAL_MS = 30_000;
export const HOUSE_RESIDENTS_PER_LEVEL = 10;
/** Food each resident eats per meal (1 per minute); halves are carried to the next meal. */
export const FOOD_PER_RESIDENT = 0.5;
/** Money each resident pays per meal (1 per minute). */
export const MONEY_PER_RESIDENT = 0.5;
/** Money multiplier when a house is fed with both fish and bread. */
export const BOTH_FOODS_MULTIPLIER = 1.5;
export const WAREHOUSE_CAPACITY_PER_LEVEL = 10;

/**
 * Needs (1.3), per house level: what the residents want on top of food. A house whose needs
 * are all met grows and pays the tax of its level; otherwise it stops growing and pays the tax
 * of the highest level whose needs are met. Residents never leave over it.
 * Goods are per resident per meal (cider 1 per 10 residents a minute; books and furniture
 * 0.25 each); fractions are carried to the next meal like food. `market`: a market within
 * MARKET_RADIUS of the house; `chapel` within CHAPEL_RADIUS (level 4, #33).
 */
export const HOUSE_NEEDS: Record<number, { goods: Partial<Record<Resource, number>>; bothFoods?: boolean; market?: boolean; chapel?: boolean }> = {
  3: { goods: { cider: 0.05 }, bothFoods: true, market: true },
  // 1.4 (#33): cloth 0.25 per 10 residents a minute and a chapel in reach.
  4: { goods: { cloth: 0.0125 }, chapel: true },
  5: { goods: { books: 0.0125, furniture: 0.0125 } },
};
/** Money per resident per meal by the level whose needs are met (1, 1.5 with both foods, 2, 2.5, 3.5 a minute). */
export const TAX_PER_RESIDENT = [0, 0.5, 0.5, 1, 1.25, 1.75];
/** Cells from a market's centre to a house's centre that it serves. */
export const MARKET_RADIUS = 6;
/** Cells a chapel serves: wider than a market, as there are few of them (#33). */
export const CHAPEL_RADIUS = 9;

/**
 * Territory, like in Anno: a player builds only inside their own area. It starts as a circle
 * around the first building and every warehouse adds a circle around itself, so a town grows
 * outwards warehouse by warehouse. Radii in cells, measured from the building's centre.
 */
export const TERRITORY_START_RADIUS = 12;
/** The NPC village (#24): the owner of its buildings, and the cells around its centre that belong to it. */
export const VILLAGE_ID = 'village';
export const VILLAGE_RADIUS = 7;
export const TERRITORY_WAREHOUSE_RADIUS = 8;
/**
 * The main base (the free first warehouse) may only stand where its starting territory has
 * this much wood to fell and this many mountain cells, so every start can build and quarry.
 */
export const START_MIN_WOOD = 60;
export const START_MIN_MOUNTAINS = 4;

// --- Upkeep -----------------------------------------------------------------------

/** Buildings cost upkeep this often, in the rhythm of the meals. */
export const UPKEEP_INTERVAL_MS = 30_000;

/**
 * Money per minute a building costs for each of its levels (level 3 costs three times as
 * much). Houses cost nothing: their residents pay. Paused producers cost nothing either.
 */
export const UPKEEP_PER_LEVEL: Record<BuildingType, number> = {
  woodcutter: 1,
  quarry: 1,
  fishery: 1,
  farm: 1,
  house: 0,
  warehouse: 1,
  sawmill: 2,
  mine: 2,
  smithy: 2,
  papermill: 2,
  brickworks: 3,
  glassworks: 3,
  windowworks: 3,
  orchard: 1,
  joinery: 2,
  bookbindery: 2,
  market: 4,
  sheepfarm: 1,
  weavery: 2,
  chapel: 4,
  library: 5,
  harbor: 3,
  caravan: 2,
};

/**
 * Upkeep of a level as a multiple of level 1: higher levels are cheaper per unit, so a
 * building at level 5 makes 5 times as much for 3.6 times the upkeep (upgrade, don't copy).
 */
export const UPKEEP_LEVEL_FACTOR: readonly number[] = [0, 1, 1.8, 2.5, 3.1, 3.6];

/** Money per minute a building of this level costs. */
export function upkeepPerMinute(type: BuildingType, level: number): number {
  return UPKEEP_PER_LEVEL[type] * (UPKEEP_LEVEL_FACTOR[Math.min(level, UPKEEP_LEVEL_FACTOR.length - 1)] ?? 0);
}

export function houseCapacity(level: number): number {
  return level * HOUSE_RESIDENTS_PER_LEVEL;
}

export function warehouseCapacity(level: number): number {
  return level * WAREHOUSE_CAPACITY_PER_LEVEL;
}

// --- Production -------------------------------------------------------------------

export interface Recipe {
  /** Taken from storage for every batch; empty for raw materials. */
  inputs: Cost;
  output: Resource;
  /** Units per batch. */
  amount: number;
  /** Seconds per batch at level 1; level L takes seconds / L, so it makes L times as much. */
  seconds: number;
}

export const RECIPES: Record<ProducerType, Recipe> = {
  woodcutter: { inputs: {}, output: 'wood', amount: 1, seconds: 10 },
  // Stone is slow (#113): the first buildings are made of wood, stone counts later.
  quarry: { inputs: {}, output: 'stone', amount: 1, seconds: 20 },
  // 8 food a minute per level: the food buildings a stage allows feed all its full houses (#113).
  fishery: { inputs: {}, output: 'fish', amount: 1, seconds: 7.5 },
  farm: { inputs: {}, output: 'bread', amount: 1, seconds: 7.5 },
  sawmill: { inputs: { wood: 2 }, output: 'boards', amount: 1, seconds: 8 },
  mine: { inputs: {}, output: 'iron', amount: 1, seconds: 12 },
  smithy: { inputs: { iron: 1 }, output: 'nails', amount: 2, seconds: 10 },
  papermill: { inputs: { wood: 2 }, output: 'paper', amount: 1, seconds: 12 },
  brickworks: { inputs: { wood: 2 }, output: 'tiles', amount: 2, seconds: 12 },
  glassworks: { inputs: { wood: 2, stone: 1 }, output: 'glass', amount: 1, seconds: 15 },
  windowworks: { inputs: { glass: 1, iron: 1 }, output: 'windows', amount: 1, seconds: 16 },
  // 1.3: goods for citizens and patricians (#30); nobody uses them yet.
  orchard: { inputs: {}, output: 'cider', amount: 1, seconds: 10 },
  joinery: { inputs: { boards: 2, nails: 1 }, output: 'furniture', amount: 1, seconds: 15 },
  bookbindery: { inputs: { paper: 2 }, output: 'books', amount: 1, seconds: 15 },
  sheepfarm: { inputs: {}, output: 'wool', amount: 1, seconds: 8 },
  weavery: { inputs: { wool: 2 }, output: 'cloth', amount: 1, seconds: 15 },
};

/** Milliseconds per batch at this level. */
export function productionMs(type: ProducerType, level: number): number {
  return Math.round((RECIPES[type].seconds * 1000) / level);
}

/** A building of this type must share an edge with at least one matching cell. */
export const REQUIRED_NEIGHBOR: Partial<Record<BuildingType, 'mountain' | 'water' | 'ore'>> = {
  quarry: 'mountain',
  mine: 'ore',
  fishery: 'water',
};

// --- Ore (1.3, #31) ---------------------------------------------------------------------

/**
 * Iron is finite: the map has a few ore veins (mountain cells next to land) with a supply each.
 * A mine must touch a vein and digs it out, one iron per batch; an empty vein stays visible.
 * Islands have little ore, so iron comes from the trader there. Stone stays endless.
 */
/**
 * Veins per 1000 map cells, so a bigger map has more (±20 % per map). A full game for one
 * player (every building at its cap upgraded to level 5, the library, furniture for the
 * patricians) takes about 4000 iron: a medium land map (21 veins) holds that for 4 players.
 * Islands have fewer; their iron comes from the trader.
 */
export const ORE_VEINS_PER_1000_CELLS: Record<MapType, number> = { island: 0.35, coast: 0.7, lakes: 0.7, land: 0.9 };
/** Fewest veins on any map. */
export const ORE_VEINS_MIN = 2;
/** Iron per vein, from–to (in steps of 10). */
export const ORE_PER_VEIN: [number, number] = [600, 1000];
/** Fewest cells between two veins. */
export const ORE_SPACING = 6;

// --- Forestry -------------------------------------------------------------------------

/** Wood on a fully grown forest cell, and on a young forest after planting. */
export const FOREST_WOOD = 8;
export const YOUNG_FOREST_WOOD = 4;
/** A forest cell with 1 to 7 wood gains 1 wood this often. */
export const FOREST_REGROWTH_MS = 60_000;
/** Cells a woodcutter reaches, counted in steps across cell edges from its footprint. */
export const WOODCUTTER_RANGE = 2;
/** In sustainable mode the woodcutter leaves this much wood on every cell. */
export const SUSTAINABLE_WOOD_LEFT = 2;
/** Without forest in reach, a woodcutter of any level gathers 1 wood this often. */
export const SLOW_GATHER_MS = 30_000;
/**
 * Orchards and sheep farms work the free meadow in their reach (#42), as far as a woodcutter
 * reaches: with this many cells they work at full speed, with fewer proportionally slower,
 * without any they stand still. A cell in the reach of several of them is shared.
 */
export const MEADOW_FULL = 6;
export const PLANTING_COST: Cost = { wood: 1 };
export const PLANTING_MS = 60_000;

// --- Building costs -----------------------------------------------------------------

/**
 * Ordinary buildings: what level 1 costs, and what every upgrade costs in raw goods and
 * money (the same for every level), plus the building material surcharge of the target
 * level. Raw goods stay flat so that upgrading beats building a copy; the materials grow
 * with the level and are what higher levels really cost.
 * The library, the harbor and the caravan post have their own tables below.
 */
export const ORDINARY_COSTS: Record<Exclude<BuildingType, 'library' | 'harbor' | 'caravan'>, { build: Cost; upgrade: Cost }> = {
  // The first buildings are made of wood, with a little stone for the footing (#113).
  woodcutter: { build: { wood: 10, stone: 2, money: 10 }, upgrade: { wood: 4, stone: 2, money: 5 } },
  quarry: { build: { wood: 12, money: 10 }, upgrade: { wood: 5, money: 5 } },
  fishery: { build: { wood: 12, stone: 3, money: 10 }, upgrade: { wood: 5, stone: 2, money: 5 } },
  farm: { build: { wood: 12, stone: 3, money: 10 }, upgrade: { wood: 5, stone: 2, money: 5 } },
  house: { build: { wood: 12, stone: 3 }, upgrade: { wood: 5, stone: 2 } },
  warehouse: { build: { wood: 12, stone: 4, money: 10 }, upgrade: { wood: 5, stone: 3, money: 5 } },
  sawmill: { build: { wood: 14, stone: 10, money: 10 }, upgrade: { wood: 5, stone: 3, money: 3 } },
  mine: { build: { wood: 18, stone: 12, money: 15, boards: 2 }, upgrade: { wood: 6, stone: 3, money: 4 } },
  smithy: { build: { wood: 16, stone: 18, money: 15, boards: 3 }, upgrade: { wood: 5, stone: 4, money: 4 } },
  papermill: { build: { wood: 18, stone: 14, money: 16, boards: 3 }, upgrade: { wood: 6, stone: 3, money: 4 } },
  brickworks: {
    build: { wood: 20, stone: 22, money: 18, boards: 4, nails: 2 },
    upgrade: { wood: 6, stone: 5, money: 5 },
  },
  glassworks: {
    build: { wood: 24, stone: 28, money: 24, boards: 5, nails: 3, tiles: 2 },
    upgrade: { wood: 8, stone: 6, money: 6 },
  },
  windowworks: {
    build: { wood: 26, stone: 24, money: 26, boards: 5, nails: 3, tiles: 3 },
    upgrade: { wood: 8, stone: 5, money: 6 },
  },
  orchard: { build: { wood: 10, stone: 6, money: 12 }, upgrade: { wood: 5, stone: 3, money: 4 } },
  joinery: { build: { wood: 18, stone: 16, money: 20, boards: 4, nails: 2 }, upgrade: { wood: 6, stone: 4, money: 5 } },
  bookbindery: {
    build: { wood: 20, stone: 22, money: 24, boards: 5, nails: 3, tiles: 2 },
    upgrade: { wood: 6, stone: 5, money: 6 },
  },
  market: { build: { wood: 24, stone: 24, money: 40, boards: 6 }, upgrade: { wood: 6, stone: 4, money: 10 } },
  sheepfarm: { build: { wood: 12, stone: 6, money: 14 }, upgrade: { wood: 5, stone: 3, money: 4 } },
  weavery: { build: { wood: 18, stone: 14, money: 20, boards: 4, nails: 2 }, upgrade: { wood: 6, stone: 4, money: 5 } },
  chapel: { build: { wood: 30, stone: 36, money: 60, boards: 8, nails: 4 }, upgrade: { wood: 8, stone: 6, money: 12 } },
};

/** Building materials an ordinary upgrade needs on top, by target level. */
export const MATERIAL_SURCHARGE: Record<number, Cost> = {
  2: { boards: 4 },
  3: { boards: 6, nails: 4 },
  4: { boards: 8, nails: 6, tiles: 4 },
  5: { boards: 10, nails: 8, tiles: 6, windows: 4 },
};

// --- Library and research -------------------------------------------------------------

/**
 * How many buildings of a type a player may have: a base without library plus more per
 * library level, so a town grows up (upgrades) instead of across the whole map. Food
 * producers follow the houses, since every resident eats; library, harbor and caravan post
 * are one each anyway, warehouses are limited by the territory.
 */
export const BUILDING_CAP: Partial<Record<BuildingType, { base: number; perLibrary: number }>> = {
  house: { base: 8, perLibrary: 6 },
  fishery: { base: 6, perLibrary: 5 },
  farm: { base: 6, perLibrary: 5 },
  woodcutter: { base: 3, perLibrary: 5 },
  quarry: { base: 3, perLibrary: 1 },
  sawmill: { base: 3, perLibrary: 2 },
  mine: { base: 3, perLibrary: 2 },
  smithy: { base: 3, perLibrary: 2 },
  papermill: { base: 3, perLibrary: 2 },
  brickworks: { base: 3, perLibrary: 2 },
  glassworks: { base: 3, perLibrary: 2 },
  windowworks: { base: 3, perLibrary: 2 },
  orchard: { base: 3, perLibrary: 2 },
  joinery: { base: 3, perLibrary: 2 },
  bookbindery: { base: 3, perLibrary: 2 },
  market: { base: 2, perLibrary: 1 },
  sheepfarm: { base: 3, perLibrary: 2 },
  weavery: { base: 3, perLibrary: 2 },
  chapel: { base: 2, perLibrary: 1 },
};

/** The most buildings of this type a player with this library level may have, or undefined for no cap. */
export function buildingCap(type: BuildingType, libraryLevel: number): number | undefined {
  const cap = BUILDING_CAP[type];
  return cap && cap.base + cap.perLibrary * libraryLevel;
}

/** Residents a player needs once before the library can be built (LIBRARY_LEVELS[1].residents). */
export const LIBRARY_RESIDENTS = 50;
/**
 * The highest level of ordinary buildings by library level (index 0: no library yet).
 * Library levels 1 to 4 each allow one more level, together with the research of the
 * material it needs: boards (library 1) for level 2, nails (library 2) for level 3, roof
 * tiles (library 3) for level 4, windows (library 4) for level 5. Library level 5 brings
 * improvements instead.
 */
export const LEVEL_LIMITS: readonly number[] = [1, 2, 3, 4, 5, 5];
/** Ordinary buildings go up to this level without a library. */
export const BASE_LEVEL_LIMIT = LEVEL_LIMITS[0]!;

export interface LibraryLevel {
  /** Build (level 1) or upgrade cost. */
  cost: Cost;
  /** Residents the player needs when building (once) or upgrading (at that moment) to this level (#113). */
  residents: number;
  /** The building material this level brings, for the research book. */
  material: string;
}

export const LIBRARY_LEVELS: Record<number, LibraryLevel> = {
  // From level 2 on, each library level also costs the materials the levels before it brought,
  // a few minutes of a level 1 workshop each (more than the base storage: warehouses needed),
  // and money that grows steeply with the town's income.
  // Level 1 is still mostly wood (#113); stone grows with the later levels.
  1: { cost: { wood: 75, stone: 35, money: 200 }, residents: LIBRARY_RESIDENTS, material: 'Boards' },
  2: { cost: { wood: 80, stone: 70, money: 600, boards: 40 }, residents: 150, material: 'Nails' },
  3: { cost: { wood: 105, stone: 85, money: 1500, boards: 60, nails: 40 }, residents: 300, material: 'Roof tiles' },
  4: { cost: { wood: 130, stone: 105, money: 3000, boards: 80, nails: 60, tiles: 40 }, residents: 450, material: 'Glass · windows' },
  5: {
    cost: { wood: 155, stone: 125, money: 6000, boards: 100, nails: 80, tiles: 60, windows: 30 },
    residents: 500,
    material: 'Improvements',
  },
};
export const LIBRARY_MAX_LEVEL = 5;

/** The highest level ordinary buildings may reach with this library level (0 = no library yet). */
export function levelLimit(libraryLevel: number): number {
  return LEVEL_LIMITS[Math.max(0, Math.min(libraryLevel, LEVEL_LIMITS.length - 1))]!;
}

/** The library level an ordinary upgrade to this level needs. */
export function libraryFor(level: number): number {
  const lib = LEVEL_LIMITS.findIndex((limit) => limit >= level);
  return lib < 0 ? LEVEL_LIMITS.length - 1 : lib;
}

/**
 * Buildings that need research stay this many levels below the library's limit (#113), so a
 * freshly unlocked workshop does not start at the top. With the last library level every
 * ordinary building may reach MAX_LEVEL.
 */
export const RESEARCHED_LEVEL_LAG = 1;

/** The highest level a building of this type may reach with this library level (0 = no library yet). */
export function levelLimitFor(type: BuildingType, libraryLevel: number): number {
  const limit = levelLimit(libraryLevel);
  if (libraryLevel >= LIBRARY_MAX_LEVEL || !techForBuilding(type)) return limit;
  return Math.max(1, limit - RESEARCHED_LEVEL_LAG);
}

/** The library level an upgrade of this type to this level needs. */
export function libraryForLevel(type: BuildingType, level: number): number {
  for (let lib = 0; lib <= LIBRARY_MAX_LEVEL; lib++) if (levelLimitFor(type, lib) >= level) return lib;
  return LIBRARY_MAX_LEVEL;
}

/**
 * Experience (#113): game time a producer must have worked at its level (finished batches,
 * counted at their duration) before it may go up a level. Blocked, starved or paused time
 * does not count, so a building is used before it grows. Producers from older saves count as
 * experienced.
 */
export const EXPERIENCE_MS = 180_000;

export interface Tech {
  /** Library level needed (an existing library of at least this level). */
  library: number;
  /** Research needed first. */
  requires?: TechId;
  cost: Cost;
  /** What the research allows: building a type, the harbor or caravan post at a level, or an improvement. */
  unlocks: { building: BuildingType } | { harbor: number } | { caravan: number } | { improvement: Improvement };
}

/** Research costs money that grows steeply with the library level it needs: 150, 400, 900, 1800, 3500. */
export const TECHS: Record<TechId, Tech> = {
  coastalTrade: { library: 1, cost: { wood: 30, stone: 20, money: 150 }, unlocks: { harbor: 1 } },
  sawmill: { library: 1, cost: { wood: 24, stone: 16, money: 150 }, unlocks: { building: 'sawmill' } },
  quay: { library: 2, requires: 'coastalTrade', cost: { wood: 36, stone: 28, money: 400 }, unlocks: { harbor: 2 } },
  mine: { library: 2, cost: { wood: 32, stone: 24, money: 400 }, unlocks: { building: 'mine' } },
  smithy: { library: 2, requires: 'mine', cost: { wood: 36, stone: 30, money: 400 }, unlocks: { building: 'smithy' } },
  papermill: { library: 2, cost: { wood: 26, stone: 18, money: 400 }, unlocks: { building: 'papermill' } },
  storageQuay: { library: 3, requires: 'quay', cost: { wood: 48, stone: 36, money: 900 }, unlocks: { harbor: 3 } },
  brickworks: {
    library: 3,
    cost: { wood: 42, stone: 34, money: 900, paper: 2 },
    unlocks: { building: 'brickworks' },
  },
  tradingPost: {
    library: 4,
    requires: 'storageQuay',
    cost: { wood: 60, stone: 48, money: 1800, paper: 3 },
    unlocks: { harbor: 4 },
  },
  glassworks: {
    library: 4,
    cost: { wood: 54, stone: 44, money: 1800, paper: 3 },
    unlocks: { building: 'glassworks' },
  },
  windowworks: {
    library: 4,
    requires: 'glassworks',
    cost: { wood: 48, stone: 38, money: 1800, paper: 4 },
    unlocks: { building: 'windowworks' },
  },
  orchard: { library: 2, cost: { wood: 30, stone: 22, money: 400 }, unlocks: { building: 'orchard' } },
  market: { library: 2, cost: { wood: 36, stone: 30, money: 400 }, unlocks: { building: 'market' } },
  sheepfarm: { library: 3, cost: { wood: 36, stone: 26, money: 700 }, unlocks: { building: 'sheepfarm' } },
  weavery: { library: 3, requires: 'sheepfarm', cost: { wood: 40, stone: 32, money: 800, paper: 2 }, unlocks: { building: 'weavery' } },
  chapel: { library: 3, cost: { wood: 44, stone: 40, money: 900 }, unlocks: { building: 'chapel' } },
  joinery: { library: 3, requires: 'smithy', cost: { wood: 42, stone: 34, money: 900, paper: 2 }, unlocks: { building: 'joinery' } },
  bookbindery: {
    library: 4,
    requires: 'papermill',
    cost: { wood: 48, stone: 40, money: 1800, paper: 4 },
    unlocks: { building: 'bookbindery' },
  },
  merchantGuild: {
    library: 5,
    requires: 'tradingPost',
    cost: { wood: 75, stone: 60, money: 3500, paper: 5 },
    unlocks: { harbor: 5 },
  },
  caravanPost: { library: 1, cost: { wood: 32, stone: 24, money: 150 }, unlocks: { caravan: 1 } },
  caravanRoutes: { library: 2, requires: 'caravanPost', cost: { wood: 42, stone: 32, money: 400 }, unlocks: { caravan: 2 } },
  caravanserai: {
    library: 3,
    requires: 'caravanRoutes',
    cost: { wood: 54, stone: 42, money: 900, paper: 2 },
    unlocks: { caravan: 3 },
  },
  tradeLeague: {
    library: 4,
    requires: 'caravanserai',
    cost: { wood: 66, stone: 52, money: 1800, paper: 3 },
    unlocks: { caravan: 4 },
  },
  caravanGuild: {
    library: 5,
    requires: 'tradeLeague',
    cost: { wood: 75, stone: 60, money: 3500, paper: 5 },
    unlocks: { caravan: 5 },
  },
  replanting: {
    library: 3,
    cost: { wood: 42, stone: 34, money: 900, paper: 2 },
    unlocks: { improvement: 'replanting' },
  },
  // Library 5 improvements (#60, #64, #62): costs like the other library 5 research.
  threeFieldRotation: {
    library: 5,
    cost: { wood: 70, stone: 55, money: 3500, paper: 5 },
    unlocks: { improvement: 'threeFieldRotation' },
  },
  guildLaw: {
    library: 5,
    cost: { wood: 70, stone: 55, money: 3500, paper: 5 },
    unlocks: { improvement: 'guildLaw' },
  },
  forestry: {
    library: 5,
    requires: 'replanting',
    cost: { wood: 70, stone: 55, money: 3500, paper: 5 },
    unlocks: { improvement: 'forestry' },
  },
  townCharter: {
    library: 5,
    cost: { wood: 70, stone: 55, money: 3500, paper: 5 },
    unlocks: { improvement: 'townCharter' },
  },
  landSurvey: {
    library: 5,
    cost: { wood: 70, stone: 55, money: 3500, paper: 5 },
    unlocks: { improvement: 'landSurvey' },
  },
  deepMining: {
    library: 5,
    requires: 'mine',
    cost: { wood: 70, stone: 55, money: 3500, paper: 5 },
    unlocks: { improvement: 'deepMining' },
  },
};

/** The building each improvement is for (research book, encyclopedia). */
export const IMPROVEMENT_BUILDING: Record<Improvement, BuildingType> = {
  replanting: 'woodcutter',
  threeFieldRotation: 'orchard',
  guildLaw: 'sawmill',
  forestry: 'woodcutter',
  townCharter: 'market',
  landSurvey: 'warehouse',
  deepMining: 'mine',
};

/**
 * Deep mining (#61): an iron mine digs an empty ore vein deeper and it gets as much iron as a
 * new vein (ORE_PER_VEIN). The first time costs this much money, every further time at the
 * same vein this much more (1500, 3000, 4500 …).
 */
export const DEEP_MINING_COST = 1500;
export const deepMiningCost = (digs: number): number => DEEP_MINING_COST * (digs + 1);

/** Town charter (#59): cells markets and chapels reach further. */
export const TOWN_CHARTER_BONUS = 2;
/** Land survey (#69): territory around warehouses, and around trade posts, which add none without it. */
export const LAND_SURVEY_WAREHOUSE_RADIUS = 11;
export const LAND_SURVEY_POST_RADIUS = 8;

/** Three-field rotation (#60): meadow cells for full speed with the research (else MEADOW_FULL). */
export const MEADOW_FULL_ROTATION = 4;
/** Guild law (#64): the workshops it makes cheaper, and their share of the usual upkeep. */
export const GUILD_WORKSHOPS: readonly BuildingType[] = ['sawmill', 'mine', 'smithy', 'papermill', 'brickworks', 'glassworks', 'windowworks'];
export const GUILD_UPKEEP_FACTOR = 0.8;
/** Forestry (#62): regrowth and planting this many times as fast in a player's woodcutters' reach. */
export const FORESTRY_FACTOR = 2;

/** Money per minute a building costs its owner, after the owner's research (guild law). */
export function upkeepFor(research: readonly TechId[], type: BuildingType, level: number): number {
  const base = upkeepPerMinute(type, level);
  return research.includes('guildLaw') && GUILD_WORKSHOPS.includes(type) ? base * GUILD_UPKEEP_FACTOR : base;
}

/** How long a planting of this player takes to become young forest. */
export const plantingMsFor = (research: readonly TechId[]) => (research.includes('forestry') ? PLANTING_MS / FORESTRY_FACTOR : PLANTING_MS);

/** The research that allows building this type, if it needs one. */
export function techForBuilding(type: BuildingType): TechId | undefined {
  if (type === 'harbor') return 'coastalTrade';
  if (type === 'caravan') return 'caravanPost';
  return (Object.keys(TECHS) as TechId[]).find((id) => {
    const unlocks = TECHS[id].unlocks;
    return 'building' in unlocks && unlocks.building === type;
  });
}

/** The research that allows this level of the harbor or the caravan post. */
export function techForLevel(type: 'harbor' | 'caravan', level: number): TechId {
  return (Object.keys(TECHS) as TechId[]).find((id) => {
    const unlocks = TECHS[id].unlocks as Record<string, unknown>;
    return unlocks[type] === level;
  })!;
}

/** The research that allows this harbor level. */
export const techForHarbor = (level: number) => techForLevel('harbor', level);

// --- Harbor and trade -------------------------------------------------------------------

export interface HarborLevel {
  /** Build (level 1) or upgrade cost. */
  cost: Cost;
  /** Money the trader spends on the player's goods per visit. */
  budget: number;
  /** Units the trader brings per good on top of its base supply. */
  extraSupply: number;
}

export const HARBOR_LEVELS: Record<number, HarborLevel> = {
  1: { cost: { wood: 20, stone: 16, money: 20 }, budget: 120, extraSupply: 0 },
  2: { cost: { wood: 18, stone: 16, money: 12, boards: 2 }, budget: 180, extraSupply: 2 },
  3: { cost: { wood: 22, stone: 20, money: 16, boards: 4, nails: 2 }, budget: 270, extraSupply: 4 },
  4: { cost: { wood: 26, stone: 24, money: 20, boards: 5, nails: 4, tiles: 2 }, budget: 400, extraSupply: 6 },
  5: {
    cost: { wood: 32, stone: 28, money: 25, boards: 6, nails: 5, tiles: 4, windows: 2 },
    budget: 600,
    extraSupply: 9,
  },
};
export const HARBOR_MAX_LEVEL = 5;

/** First trader visit after the harbor is built, how long it stays, and how long it is away. */
export const TRADER_FIRST_VISIT_MS = 30_000;
export const TRADER_DOCKED_MS = 60_000;
export const TRADER_AWAY_MS = 300_000;

export interface CaravanLevel {
  /** Build (level 1) or upgrade cost. */
  cost: Cost;
  budget: number;
  /** Units per good on top of half the base supply (rounded down). */
  extraSupply: number;
}

/** The caravan post: an inland route to the same trader, smaller than the harbor. */
export const CARAVAN_LEVELS: Record<number, CaravanLevel> = {
  1: { cost: { wood: 22, stone: 18, money: 15, boards: 2 }, budget: 65, extraSupply: 0 },
  2: { cost: { wood: 20, stone: 18, money: 12, boards: 3, nails: 2 }, budget: 100, extraSupply: 1 },
  3: { cost: { wood: 24, stone: 22, money: 16, boards: 4, nails: 3, tiles: 2 }, budget: 150, extraSupply: 2 },
  4: { cost: { wood: 28, stone: 26, money: 20, boards: 5, nails: 4, tiles: 3, windows: 2 }, budget: 225, extraSupply: 3 },
  5: { cost: { wood: 34, stone: 30, money: 25, boards: 6, nails: 5, tiles: 4, windows: 2 }, budget: 340, extraSupply: 4 },
};
export const CARAVAN_MAX_LEVEL = 5;

/** A caravan post of this level trades the goods a harbor of one level higher trades. */
export const caravanTradesLike = (level: number) => Math.min(level + 1, HARBOR_MAX_LEVEL);
/** Trades kept per player for the market's log; older ones drop out. */
export const TRADE_LOG_SIZE = 100;

export interface TradeGood {
  /** Harbor level from which the good is bought and sold. */
  harbor: number;
  /** Price per unit when the player buys. */
  buy: number;
  /** Price per unit when the player sells; lower, so buying and selling back earns nothing. */
  sell: number;
  /** Units the trader brings per visit before the harbor level's extra supply. */
  supply: number;
}

export const TRADE_GOODS: Partial<Record<Resource, TradeGood>> = {
  wood: { harbor: 1, buy: 4, sell: 2, supply: 20 },
  stone: { harbor: 1, buy: 5, sell: 3, supply: 16 },
  fish: { harbor: 1, buy: 5, sell: 2, supply: 12 },
  bread: { harbor: 1, buy: 6, sell: 3, supply: 12 },
  boards: { harbor: 2, buy: 10, sell: 5, supply: 10 },
  iron: { harbor: 3, buy: 12, sell: 6, supply: 8 },
  nails: { harbor: 3, buy: 8, sell: 4, supply: 12 },
  paper: { harbor: 3, buy: 10, sell: 5, supply: 8 },
  tiles: { harbor: 4, buy: 9, sell: 4, supply: 8 },
  glass: { harbor: 5, buy: 18, sell: 9, supply: 6 },
  windows: { harbor: 5, buy: 32, sell: 16, supply: 4 },
};

// --- Costs by building and level ------------------------------------------------------

/** The highest level of a building type. */
export function maxLevel(type: BuildingType): number {
  if (type === 'caravan') return CARAVAN_MAX_LEVEL;
  return type === 'library' ? LIBRARY_MAX_LEVEL : type === 'harbor' ? HARBOR_MAX_LEVEL : MAX_LEVEL;
}

/** An upgrade that takes boards takes this many times less wood. */
export const BOARDS_WOOD_FACTOR = 2;

/** Cost to build (level 1) or to upgrade to `level`. */
export function costFor(type: BuildingType, level: number): Cost {
  if (type === 'library') return LIBRARY_LEVELS[level]?.cost ?? {};
  if (type === 'harbor') return HARBOR_LEVELS[level]?.cost ?? {};
  if (type === 'caravan') return CARAVAN_LEVELS[level]?.cost ?? {};
  const { build, upgrade } = ORDINARY_COSTS[type];
  if (level === 1) return build;
  const cost: Cost = { ...upgrade, ...MATERIAL_SURCHARGE[level] };
  // Boards are made of wood: an upgrade that takes boards takes half the wood (rounded up).
  if (cost.boards && cost.wood) cost.wood = Math.ceil(cost.wood / BOARDS_WOOD_FACTOR);
  return cost;
}
