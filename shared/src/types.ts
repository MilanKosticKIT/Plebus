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
  | 'cider'
  | 'furniture'
  | 'books'
  | 'wool'
  | 'cloth'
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
  'cider',
  'furniture',
  'books',
  'wool',
  'cloth',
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
  | 'windowworks'
  | 'orchard'
  | 'joinery'
  | 'bookbindery'
  | 'sheepfarm'
  | 'weavery';
export type BuildingType = ProducerType | 'house' | 'warehouse' | 'library' | 'harbor' | 'caravan' | 'market' | 'chapel';
/** A side of a building: where the berth of a harbor market or caravan post lies. */
export type Dir = 'n' | 'e' | 's' | 'w';

/** The two ways to the trader: by ship to the harbor market, or by caravan to the caravan post. */
export type TradeRoute = 'harbor' | 'caravan';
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
  'caravan',
  'orchard',
  'joinery',
  'bookbindery',
  'market',
  'sheepfarm',
  'weavery',
  'chapel',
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
  | 'merchantGuild'
  | 'caravanPost'
  | 'caravanRoutes'
  | 'caravanserai'
  | 'tradeLeague'
  | 'caravanGuild'
  | 'replanting'
  | 'threeFieldRotation'
  | 'guildLaw'
  | 'forestry'
  | 'townCharter'
  | 'landSurvey'
  | 'deepMining'
  | 'orchard'
  | 'market'
  | 'joinery'
  | 'bookbindery'
  | 'sheepfarm'
  | 'weavery'
  | 'chapel';

/** Improvements researched in the library that change how buildings work. */
export type Improvement = 'replanting' | 'threeFieldRotation' | 'guildLaw' | 'forestry' | 'townCharter' | 'landSurvey' | 'deepMining';

interface BuildingBase {
  id: number;
  owner: string;
  x: number;
  y: number;
  level: number;
  /** The owner could not pay this building's last upkeep; a producer stands still until paid. */
  unpaid?: boolean;
}

export interface Producer extends BuildingBase {
  type: ProducerType;
  paused: boolean;
  /** Work done on the current batch, in milliseconds of game time. */
  progressMs: number;
  /** Experience (#113): work done at the current level, up to EXPERIENCE_MS; missing in old saves = experienced. */
  workedMs?: number;
  /** True while a finished batch waits for free storage. */
  blocked: boolean;
  /** True while a finished batch waits for its ingredients (sawmill, smithy, ...). */
  starved?: boolean;
  /** A mine whose ore veins are empty (#31): it stands still. */
  noOre?: boolean;
  /** Workshops: goes first when several need the same ingredient. */
  priority?: boolean;
  /** Woodcutter: may clear forest cells completely instead of leaving some wood standing. */
  fullCut?: boolean;
  /** Woodcutter (after the Replanting research): plants clearings in its reach by itself. */
  autoPlant?: boolean;
  /** Orchard and sheep farm: free meadow in reach, shared cells counted in parts (#42). */
  meadow?: number;
  /** Woodcutter: no forest with wood in reach, so it gathers slowly. */
  slow?: boolean;
  /** Woodcutter: game time left of a planting, during which it does not fell. */
  plantingMs?: number;
}

/** What a house got at its last meal. */
export type Meal = 'none' | 'hungry' | 'one-kind' | 'both-kinds';

export interface House extends BuildingBase {
  type: 'house';
  residents: number;
  /** Time since the last meal, in milliseconds of game time. */
  timerMs: number;
  lastMeal: Meal;
  /** Food left over from earlier meals (a fraction below 1), eaten with the next one. */
  foodOwed?: number;
  /** Whether an odd unit of food is taken as fish next (else bread); alternates. */
  fishNext?: boolean;
  /** Goods left over from earlier meals (fractions below 1), used with the next one. */
  goodsOwed?: Partial<Record<Resource, number>>;
  /** The highest level whose needs were met at the last meal (1.3). */
  needsMet?: number;
  /** What was missing for the next level at the last meal, e.g. ['cider', 'market']. */
  missing?: string[];
}

export interface Warehouse extends BuildingBase {
  type: 'warehouse';
  /** The player's main base: the free first warehouse, centre of the territory, not demolishable. */
  main?: boolean;
}

export interface Library extends BuildingBase {
  type: 'library';
}

/** A trader of one trade post (#52): docked there, or away until the next visit. */
export interface Trader {
  docked: boolean;
  /** The post it visits. Saves from before #52 may hold null. */
  at?: TradeRoute | null;
  /** Game time until the ship arrives (away) or leaves (docked), in milliseconds. */
  timerMs: number;
  /** What the trader still sells on this visit. */
  stock: Partial<Record<Resource, number>>;
  /** Money the trader still spends on the player's goods on this visit. */
  budget: number;
}

export interface Harbor extends BuildingBase {
  type: 'harbor';
  /** The side of the berth, the 2 × 2 water where the ship lies. */
  dir?: Dir;
  /** Saves from before the caravan post kept the trader here; now it is in Player.traders. */
  trader?: Trader;
}

export interface Caravan extends BuildingBase {
  type: 'caravan';
  /** The side of the berth, the 2 × 2 land where the wagon stands. */
  dir?: Dir;
}

/** Market: a service for the houses around it (citizens need one in reach, #30). */
export interface Market extends BuildingBase {
  type: 'market';
}

/** Chapel: a service like the market; level 4 houses need one in reach (#33). */
export interface Chapel extends BuildingBase {
  type: 'chapel';
}

export type Building = Producer | House | Warehouse | Library | Harbor | Caravan | Market | Chapel;

/**
 * A forest cell that is not a fully grown forest of the map (or a planting on meadow).
 * Cells without an entry hold FOREST_WOOD if the map says forest, else nothing.
 */
export interface ForestCell {
  wood: number;
  /** Time towards the next unit of regrowth. */
  growMs: number;
  /** A planting: game time left until it becomes a young forest. */
  plantMs?: number;
}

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
  /** Centre of the player's first building: the middle of the starting territory. */
  home?: { x: number; y: number };
  stock: Stock;
  /** Finished research; kept when the library is demolished. */
  research: TechId[];
  /** Highest library level this player ever had; sets the level limit of ordinary buildings. */
  libraryLevel: number;
  /** The server admin removed the player (#50): no session any more; the buildings stay. */
  kicked?: boolean;
  /** A computer opponent (#19): its level. People have none. */
  bot?: BotLevel;
  /** What the computer opponent did or saves up for last (nerd mode). */
  botPlan?: string;
  /** Standing with the NPC village, 0 to 100 (#24): better prices and quests. */
  reputation?: number;
  /** The village's trader, visiting the player's trade post (#24). */
  villageTrader?: Trader;
  /** The village's quests for this player (#25): offered and accepted ones. */
  quests?: Quest[];
  /** Game time of the village's next quest offer. */
  nextQuestAt?: number;
  /** Full reputation sends the master builder once: one upgrade for free (#24). */
  masterBuilder?: 'ready' | 'used';
  /** The news center (#22): the latest messages, newest last. People only. */
  news?: NewsItem[];
  /** The highest news id the player has seen. */
  newsRead?: number;
  /** Kinds of news the player switched off (warnings, trader, milestones). Older saves; now newsOff. */
  newsMuted?: NewsKind[];
  /** Topics of news the player does not receive (#109); they are not made at all. */
  newsOff?: NewsTopic[];
  /** What the news center already told, so each thing comes once (server side). */
  newsMemo?: NewsMemo;
  /** Set once the player first had enough residents for a library. */
  libraryOpen: boolean;
  /** Goods the harbor sells by itself when the trader arrives, in this order. */
  autoSell: AutoSell[];
  /** The latest trades, oldest first (TRADE_LOG_SIZE at most). */
  trades: TradeRecord[];
  /** Stock kept back from workshops, reforesting and auto-sell, per good. */
  reserve: Partial<Record<Resource, number>>;
  /** One trader per trade post the player has: harbor market and caravan post each (#52). */
  traders: Partial<Record<TradeRoute, Trader>>;
  /** Saves from before #52: the one trader, and where it went next. */
  trader?: Trader;
  route?: TradeRoute;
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
  /** A computer opponent and how strong it is (#19); none without. */
  bot?: BotLevel;
}

/** The NPC village (#24): real buildings owned by VILLAGE_ID, an area nobody else builds in. */
export interface Village {
  name: string;
  /** Centre of its area, in cell units. */
  x: number;
  y: number;
}

/** A quest of the NPC village (#25): deliver goods in time for money and reputation. */
export interface Quest {
  id: number;
  /** deliver: goods it wants; emergency: food it lacks, quick and for much reputation. */
  kind: 'deliver' | 'emergency';
  state: 'offered' | 'active';
  resource: Resource;
  amount: number;
  delivered: number;
  /** Game time the offer lapses (offered) or the delivery is due (active). */
  until: number;
  /** Time to deliver once accepted. */
  durationMs: number;
  money: number;
  reputation: number;
  /** The news center's message with the offer, taken out once it is answered. */
  newsId?: number;
}

/** Kinds of messages in the news center (#22); offers and quests cannot be switched off. */
export type NewsKind = 'warning' | 'trader' | 'milestone' | 'offer' | 'quest';

/**
 * Finer topics of the news (#109), for the show and receive filters: warnings, the trader,
 * milestones and the village. Each belongs to one kind (its icon).
 */
export type NewsTopic =
  | 'hungry'
  | 'unpaid'
  | 'noOre'
  | 'noForest'
  | 'starved'
  | 'traderOwn'
  | 'traderVillage'
  | 'milestoneOwn'
  | 'milestoneRival'
  | 'goal'
  | 'village';

export interface NewsItem {
  id: number;
  /** Game time it came in. */
  time: number;
  kind: NewsKind;
  /** Its topic (#109); older saves have none (newsTopic finds it). */
  topic?: NewsTopic;
  text: string;
  /** Where "Show" goes: a building's or cell's position. */
  at?: { x: number; y: number };
  /** Offers and quests: game time they lapse. */
  expiresAt?: number;
}

export interface NewsMemo {
  nextId: number;
  /** Warnings shown and still true; they come again only after things got better. */
  active: string[];
  /** Since when a warning's condition holds (game time), before its delay has passed. */
  since: Record<string, number>;
  /** Milestones told already. */
  reached: string[];
  /** Whether each trader (and the village's, key `village`) was docked at the last look. */
  docked: Partial<Record<TradeRoute | 'village', boolean>>;
}

/** How strong a computer opponent plays (#19). */
export type BotLevel = 'easy' | 'medium' | 'hard';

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
  /** Forest cells that changed: felled, cleared, regrowing or planted. Key: cell index. */
  forest: Record<number, ForestCell>;
  /** Ore veins (#31): cell → iron left; an empty vein stays with 0. */
  ore?: Record<number, number>;
  /** The NPC village (#24): where it stands; null when the map had no room for it. */
  village?: Village | null;
  /** Deep mining (#61): how often each ore vein was dug deeper; veins never dug have no entry. */
  oreDigs?: Record<number, number>;
  /** Time since buildings last cost upkeep. */
  upkeepMs?: number;
  /** Who paused the game (#49): a player id, or `admin`. Game time stands still while set. */
  pausedBy?: string;
}

export type Result = { ok: true } | { ok: false; error: string };
