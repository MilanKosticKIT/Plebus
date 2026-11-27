import { Assets, Graphics, Rectangle, Texture } from 'pixi.js';
import type { BuildingType, Resource } from '../../shared/src/index.ts';
import wagonAtlasUrl from './assets/caravan-wagon.webp?url';
import goodsAtlasUrl from './assets/goods-and-ship.webp?url';
import paperUrl from './assets/goods-paper.webp?url';
import tilesGlassUrl from './assets/goods-tiles-glass.webp?url';
import windowsUrl from './assets/goods-windows.webp?url';
import buildingAtlasUrl from './assets/medieval-buildings.webp?url';
import caravanAtlasUrl from './assets/medieval-caravan.webp?url';
import kilnsAtlasUrl from './assets/medieval-kilns.webp?url';
import libraryAtlasUrl from './assets/medieval-library.webp?url';
import papermillAtlasUrl from './assets/medieval-papermill.webp?url';
import windowworksAtlasUrl from './assets/medieval-windowworks.webp?url';
import workshopsAtlasUrl from './assets/medieval-workshops.webp?url';

export { BUILDING_NAMES, RESOURCE_NAMES, TECH_NAMES } from '../../shared/src/index.ts';

export const TILE = 32;
/** Building art is drawn in a 64 x 64 box (2 x 2 tiles). */
const S = TILE * 2;

const ATLAS_CELL = 192;
const ART_STAGES = 5;
const LEVELS_PER_ART_STAGE = 2;

/**
 * Where each building's row of pictures is (five unless `stages` says otherwise);
 * `perLevel` buildings have one picture per level.
 */
const BUILDING_ATLAS: Record<BuildingType, { url: string; row: number; perLevel?: true; stages?: number }> = {
  woodcutter: { url: buildingAtlasUrl, row: 0 },
  quarry: { url: buildingAtlasUrl, row: 1 },
  fishery: { url: buildingAtlasUrl, row: 2 },
  farm: { url: buildingAtlasUrl, row: 3 },
  house: { url: buildingAtlasUrl, row: 4 },
  warehouse: { url: buildingAtlasUrl, row: 5 },
  mine: { url: workshopsAtlasUrl, row: 0 },
  sawmill: { url: workshopsAtlasUrl, row: 1 },
  smithy: { url: workshopsAtlasUrl, row: 2 },
  harbor: { url: workshopsAtlasUrl, row: 3, perLevel: true },
  caravan: { url: caravanAtlasUrl, row: 0, perLevel: true, stages: 4 },
  brickworks: { url: kilnsAtlasUrl, row: 0 },
  glassworks: { url: kilnsAtlasUrl, row: 1 },
  windowworks: { url: windowworksAtlasUrl, row: 0 },
  papermill: { url: papermillAtlasUrl, row: 0 },
  library: { url: libraryAtlasUrl, row: 0, perLevel: true },
};

export type BuildingArt = (type: BuildingType, level: number) => Texture;

export async function loadBuildingArt(): Promise<BuildingArt> {
  const urls = [...new Set(Object.values(BUILDING_ATLAS).map((a) => a.url))];
  const atlases = new Map(await Promise.all(urls.map(async (url) => [url, await Assets.load<Texture>(url)] as const)));
  const cut = (url: string, col: number, row: number) =>
    new Texture({ source: atlases.get(url)!.source, frame: new Rectangle(col * ATLAS_CELL, row * ATLAS_CELL, ATLAS_CELL, ATLAS_CELL) });
  const stages = Object.fromEntries(
    Object.entries(BUILDING_ATLAS).map(([type, { url, row, stages = ART_STAGES }]) => [
      type,
      Array.from({ length: stages }, (_, i) => cut(url, i, row)),
    ]),
  ) as Record<BuildingType, Texture[]>;

  return (type, level) => {
    // Most images represent two game levels: 1–2, 3–4, 5–6, 7–8 and 9–10; library and harbor have one per level.
    const stage = BUILDING_ATLAS[type].perLevel ? level - 1 : Math.floor((level - 1) / LEVELS_PER_ART_STAGE);
    const row = stages[type];
    return row[Math.max(0, Math.min(row.length - 1, stage))]!;
  };
}

export interface TraderArt {
  /** The ship under sail and at the quay. */
  ship: { coming: Texture; here: Texture };
  /** The trader's wagon on the road and opened at the caravan post. */
  wagon: { coming: Texture; here: Texture };
}

export async function loadTraderArt(): Promise<TraderArt> {
  const [goods, wagon] = await Promise.all([Assets.load<Texture>(goodsAtlasUrl), Assets.load<Texture>(wagonAtlasUrl)]);
  const cut = (atlas: Texture, col: number, row: number) =>
    new Texture({ source: atlas.source, frame: new Rectangle(col * ATLAS_CELL, row * ATLAS_CELL, ATLAS_CELL, ATLAS_CELL) });
  return {
    ship: { coming: cut(goods, 1, 1), here: cut(goods, 2, 1) },
    wagon: { coming: cut(wagon, 0, 0), here: cut(wagon, 1, 0) },
  };
}

/** Small inline SVG icons for the HTML interface. */
export const PEOPLE_ICON = `<svg viewBox="0 0 24 24"><circle cx="9" cy="8" r="3.2" fill="#fca5a5"/><path d="M3 19c0-3.5 2.7-6 6-6s6 2.5 6 6z" fill="#f87171"/><circle cx="16.5" cy="9" r="2.6" fill="#93c5fd"/><path d="M13 19c.3-2.8 1.6-4.8 3.5-4.8 2.4 0 4.5 2 4.5 4.8z" fill="#60a5fa"/></svg>`;

export const RESOURCE_ICONS: Record<Resource, string> = {
  wood: `<svg viewBox="0 0 24 24"><rect x="3" y="8" width="18" height="8" rx="4" fill="#a0673a"/><ellipse cx="19" cy="12" rx="3" ry="4" fill="#e0b07a"/><circle cx="19" cy="12" r="1.3" fill="#a0673a"/></svg>`,
  stone: `<svg viewBox="0 0 24 24"><path d="M4 17 7 8l6-3 6 5 1 7z" fill="#9ca3af"/><path d="M7 8l6-3 2 6-8 0z" fill="#d1d5db"/></svg>`,
  fish: `<svg viewBox="0 0 24 24"><ellipse cx="11" cy="12" rx="7" ry="4.5" fill="#60a5fa"/><path d="M17 12l5-4v8z" fill="#3b82f6"/><circle cx="8" cy="11" r="1" fill="#0f172a"/></svg>`,
  bread: `<svg viewBox="0 0 24 24"><path d="M3 14c0-5 4-8 9-8s9 3 9 8v3H3z" fill="#e0a458"/><path d="M8 9l2 5M12 8l1 6M16 9l-1 5" stroke="#b45309" stroke-width="1.5" stroke-linecap="round"/></svg>`,
  money: `<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="8" fill="#facc15"/><circle cx="12" cy="12" r="5.5" fill="none" stroke="#ca8a04" stroke-width="1.5"/><path d="M12 9v6" stroke="#ca8a04" stroke-width="1.8" stroke-linecap="round"/></svg>`,
  boards: atlasIcon(goodsAtlasUrl, 3, 2, 0, 0),
  iron: atlasIcon(goodsAtlasUrl, 3, 2, 1, 0),
  nails: atlasIcon(goodsAtlasUrl, 3, 2, 2, 0),
  paper: atlasIcon(paperUrl, 1, 1, 0, 0),
  tiles: atlasIcon(tilesGlassUrl, 2, 1, 0, 0),
  glass: atlasIcon(tilesGlassUrl, 2, 1, 1, 0),
  windows: atlasIcon(windowsUrl, 1, 1, 0, 0),
};

/** One 192 px cell of a painted atlas as an inline SVG, so it sizes like the other icons. */
function atlasIcon(url: string, cols: number, rows: number, col: number, row: number): string {
  const c = ATLAS_CELL;
  return `<svg viewBox="${col * c + 8} ${row * c + 8} ${c - 16} ${c - 16}"><image href="${url}" width="${cols * c}" height="${rows * c}"/></svg>`;
}

/** The coloured plate under a building that shows its owner. */
export function drawPlate(g: Graphics, color: string): Graphics {
  g.roundRect(4, 6, S - 6, S - 6, 10).fill({ color: 0x000000, alpha: 0.25 });
  g.roundRect(2, 2, S - 4, S - 4, 10).fill({ color, alpha: 0.28 }).stroke({ width: 2, color, alpha: 0.9 });
  return g;
}
