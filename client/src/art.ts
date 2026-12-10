import { Assets, Graphics, Rectangle, Texture } from 'pixi.js';
import type { BuildingType, Resource } from '../../shared/src/index.ts';
import wagonAtlasUrl from './assets/caravan-wagon.webp?url';
import goodsAtlasUrl from './assets/goods-and-ship.webp?url';
import paperUrl from './assets/goods-paper.webp?url';
import tilesGlassUrl from './assets/goods-tiles-glass.webp?url';
import windowsUrl from './assets/goods-windows.webp?url';
import needsUrl from './assets/medieval-needs.webp?url';
import woolUrl from './assets/medieval-wool.webp?url';
import goodsNeedsUrl from './assets/goods-needs.webp?url';
import buildingAtlasUrl from './assets/medieval-buildings.webp?url';
import caravanAtlasUrl from './assets/medieval-caravan.webp?url';
import kilnsAtlasUrl from './assets/medieval-kilns.webp?url';
import libraryAtlasUrl from './assets/medieval-library.webp?url';
import papermillAtlasUrl from './assets/medieval-papermill.webp?url';
import windowworksAtlasUrl from './assets/medieval-windowworks.webp?url';
import workshopsAtlasUrl from './assets/medieval-workshops.webp?url';

import {
  ATLAS_CELL,
  type AtlasCell,
  type AtlasFile,
  BUILDING_ATLAS,
  TRADER_CELLS,
  artStages,
  buildingCell,
  resourceIcons,
} from './atlas.ts';

export { BUILDING_NAMES, RESOURCE_NAMES, TECH_NAMES } from '../../shared/src/index.ts';
export { PEOPLE_ICON } from './atlas.ts';

export const TILE = 32;
/** Building art is drawn in a 64 x 64 box (2 x 2 tiles). */
const S = TILE * 2;

/** Vite's URLs of the atlas files. */
const ATLAS_URLS: Record<AtlasFile, string> = {
  'medieval-buildings.webp': buildingAtlasUrl,
  'medieval-workshops.webp': workshopsAtlasUrl,
  'medieval-caravan.webp': caravanAtlasUrl,
  'medieval-kilns.webp': kilnsAtlasUrl,
  'medieval-windowworks.webp': windowworksAtlasUrl,
  'medieval-papermill.webp': papermillAtlasUrl,
  'medieval-library.webp': libraryAtlasUrl,
  'goods-and-ship.webp': goodsAtlasUrl,
  'caravan-wagon.webp': wagonAtlasUrl,
  'goods-paper.webp': paperUrl,
  'goods-tiles-glass.webp': tilesGlassUrl,
  'goods-windows.webp': windowsUrl,
  'medieval-needs.webp': needsUrl,
  'medieval-wool.webp': woolUrl,
  'goods-needs.webp': goodsNeedsUrl,
};

async function loadAtlases(files: AtlasFile[]): Promise<(cell: AtlasCell) => Texture> {
  const unique = [...new Set(files)];
  const atlases = new Map(await Promise.all(unique.map(async (f) => [f, await Assets.load<Texture>(ATLAS_URLS[f])] as const)));
  return ({ file, col, row }) =>
    new Texture({ source: atlases.get(file)!.source, frame: new Rectangle(col * ATLAS_CELL, row * ATLAS_CELL, ATLAS_CELL, ATLAS_CELL) });
}

export type BuildingArt = (type: BuildingType, level: number) => Texture;

export async function loadBuildingArt(): Promise<BuildingArt> {
  const cut = await loadAtlases(Object.values(BUILDING_ATLAS).map((a) => a.file));
  const types = Object.keys(BUILDING_ATLAS) as BuildingType[];
  // One texture per picture, made once.
  const stages = Object.fromEntries(
    types.map((type) => [type, Array.from({ length: artStages(type) }, (_, i) => cut({ ...buildingCell(type, 1), col: i }))]),
  ) as Record<BuildingType, Texture[]>;
  return (type, level) => stages[type][buildingCell(type, level).col]!;
}

export interface TraderArt {
  /** The ship under sail and at the quay. */
  ship: { coming: Texture; here: Texture };
  /** The trader's wagon on the road and opened at the caravan post. */
  wagon: { coming: Texture; here: Texture };
}

export async function loadTraderArt(): Promise<TraderArt> {
  const cut = await loadAtlases(Object.values(TRADER_CELLS).map((c) => c.file));
  return {
    ship: { coming: cut(TRADER_CELLS.shipComing), here: cut(TRADER_CELLS.shipHere) },
    wagon: { coming: cut(TRADER_CELLS.wagonComing), here: cut(TRADER_CELLS.wagonHere) },
  };
}

export const RESOURCE_ICONS: Record<Resource, string> = resourceIcons((file) => ATLAS_URLS[file]);

/** The coloured plate under a building that shows its owner. */
export function drawPlate(g: Graphics, color: string): Graphics {
  g.roundRect(4, 6, S - 6, S - 6, 10).fill({ color: 0x000000, alpha: 0.25 });
  g.roundRect(2, 2, S - 4, S - 4, 10).fill({ color, alpha: 0.28 }).stroke({ width: 2, color, alpha: 0.9 });
  return g;
}
