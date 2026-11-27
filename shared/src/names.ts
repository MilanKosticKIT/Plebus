// Names shown to players, shared so that server error messages and the client agree.
import type { BuildingType, Resource, TechId } from './types.ts';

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
};
