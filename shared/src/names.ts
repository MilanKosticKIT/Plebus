// Names shown to players, shared so that server error messages and the client agree.
import type { BuildingType, Improvement, Resource, TechId } from './types.ts';

export const BUILDING_NAMES: Record<BuildingType, string> = {
  woodcutter: 'Woodcutter',
  quarry: 'Quarry',
  fishery: 'Fishery',
  farm: 'Farm',
  house: 'House',
  warehouse: 'Warehouse',
  library: 'Library',
  harbor: 'Harbor market',
  sawmill: 'Sawmill',
  mine: 'Iron mine',
  smithy: 'Smithy',
  papermill: 'Paper mill',
  brickworks: 'Brickworks',
  glassworks: 'Glassworks',
  windowworks: 'Window workshop',
  caravan: 'Caravan post',
  orchard: 'Orchard',
  joinery: 'Joinery',
  bookbindery: 'Bookbindery',
  market: 'Market',
};

export const RESOURCE_NAMES: Record<Resource, string> = {
  wood: 'Wood',
  stone: 'Stone',
  fish: 'Fish',
  bread: 'Bread',
  boards: 'Boards',
  iron: 'Iron',
  nails: 'Nails',
  paper: 'Paper',
  tiles: 'Roof tiles',
  glass: 'Glass',
  windows: 'Windows',
  cider: 'Cider',
  furniture: 'Furniture',
  books: 'Books',
  money: 'Money',
};

export const TECH_NAMES: Record<TechId, string> = {
  coastalTrade: 'Coastal trade',
  quay: 'Quay',
  storageQuay: 'Storage quay',
  tradingPost: 'Trading post',
  merchantGuild: 'Merchant guild',
  sawmill: 'Sawmill',
  mine: 'Iron mine',
  smithy: 'Smithy',
  papermill: 'Paper mill',
  brickworks: 'Brickworks',
  glassworks: 'Glassworks',
  windowworks: 'Window workshop',
  caravanPost: 'Caravan post',
  caravanRoutes: 'Caravan routes',
  caravanserai: 'Caravanserai',
  tradeLeague: 'Trade league',
  caravanGuild: 'Caravan guild',
  replanting: 'Replanting',
  orchard: 'Orchards',
  market: 'Market',
  joinery: 'Joinery',
  bookbindery: 'Bookbinding',
};

/** What an improvement does, for the research book and the encyclopedia. */
export const IMPROVEMENT_TEXT: Record<Improvement, string> = {
  replanting:
    'Woodcutters can replant by themselves: switched on, a woodcutter with nothing left to fell plants the nearest clearing in its reach (1 wood, it rests meanwhile).',
};

/** One line on what each building is for (build menu, encyclopedia). */
export const BUILDING_TEXT: Record<BuildingType, string> = {
  woodcutter: 'Wood for building and upgrading.',
  quarry: 'Stone for building and upgrading.',
  fishery: 'Fish for your houses.',
  farm: 'Bread for your houses.',
  house: 'Home for your residents. They eat fish or bread and pay money.',
  warehouse: 'More room for every good.',
  library: 'Library levels 1 to 4 each let ordinary buildings go one level higher; every level opens new research.',
  harbor: 'A trader ship calls every few minutes: buy what you lack, sell what you have too much of.',
  caravan: 'The same trader by land, for towns away from the sea: smaller budget, half the goods. You choose which post the trader visits.',
  sawmill: 'Boards for upgrades from level 2.',
  mine: 'Iron for the smithy and the window workshop.',
  smithy: 'Nails for upgrades from level 3.',
  papermill: 'Paper for the later research.',
  brickworks: 'Roof tiles for upgrades from level 4.',
  glassworks: 'Glass for the window workshop.',
  windowworks: 'Windows for upgrades to level 5, the top trade posts and the library\'s improvements.',
  orchard: 'Apple trees and a press: cider for the citizens.',
  joinery: 'Furniture from boards and nails, for the patricians.',
  bookbindery: 'Books from paper, for the patricians.',
  market: 'A market square: citizens want one within reach of their houses.',
};
