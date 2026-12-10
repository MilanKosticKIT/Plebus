// Where the painted pictures sit in the atlas images, without any rendering code, so the
// game (art.ts, with Vite's asset URLs) and the encyclopedia (manual/build.ts, at build
// time in Node) cut the same pictures.
import type { BuildingType, Resource } from '../../shared/src/index.ts';

export const ATLAS_CELL = 192;
const ART_STAGES = 5;

/** The atlas images in client/src/assets and their grid of ATLAS_CELL pictures. */
export const ATLASES = {
  'medieval-buildings.webp': { cols: 5, rows: 6 },
  'medieval-workshops.webp': { cols: 5, rows: 4 },
  'medieval-caravan.webp': { cols: 4, rows: 1 },
  'medieval-kilns.webp': { cols: 5, rows: 2 },
  'medieval-windowworks.webp': { cols: 5, rows: 1 },
  'medieval-papermill.webp': { cols: 5, rows: 1 },
  'medieval-library.webp': { cols: 5, rows: 1 },
  'goods-and-ship.webp': { cols: 3, rows: 2 },
  'caravan-wagon.webp': { cols: 2, rows: 1 },
  'goods-paper.webp': { cols: 1, rows: 1 },
  'goods-tiles-glass.webp': { cols: 2, rows: 1 },
  'goods-windows.webp': { cols: 1, rows: 1 },
  'medieval-needs.webp': { cols: 5, rows: 4 },
  'medieval-wool.webp': { cols: 5, rows: 3 },
  'goods-needs.webp': { cols: 5, rows: 1 },
} as const;
export type AtlasFile = keyof typeof ATLASES;

export interface AtlasCell {
  file: AtlasFile;
  col: number;
  row: number;
}

/** Where each building's row of pictures is: one per level, five unless `stages` says otherwise. */
export const BUILDING_ATLAS: Record<BuildingType, { file: AtlasFile; row: number; stages?: number }> = {
  woodcutter: { file: 'medieval-buildings.webp', row: 0 },
  quarry: { file: 'medieval-buildings.webp', row: 1 },
  fishery: { file: 'medieval-buildings.webp', row: 2 },
  farm: { file: 'medieval-buildings.webp', row: 3 },
  house: { file: 'medieval-buildings.webp', row: 4 },
  warehouse: { file: 'medieval-buildings.webp', row: 5 },
  mine: { file: 'medieval-workshops.webp', row: 0 },
  sawmill: { file: 'medieval-workshops.webp', row: 1 },
  smithy: { file: 'medieval-workshops.webp', row: 2 },
  harbor: { file: 'medieval-workshops.webp', row: 3 },
  caravan: { file: 'medieval-caravan.webp', row: 0, stages: 4 },
  brickworks: { file: 'medieval-kilns.webp', row: 0 },
  glassworks: { file: 'medieval-kilns.webp', row: 1 },
  windowworks: { file: 'medieval-windowworks.webp', row: 0 },
  papermill: { file: 'medieval-papermill.webp', row: 0 },
  library: { file: 'medieval-library.webp', row: 0 },
  orchard: { file: 'medieval-needs.webp', row: 0 },
  joinery: { file: 'medieval-needs.webp', row: 1 },
  bookbindery: { file: 'medieval-needs.webp', row: 2 },
  market: { file: 'medieval-needs.webp', row: 3 },
  sheepfarm: { file: 'medieval-wool.webp', row: 0 },
  weavery: { file: 'medieval-wool.webp', row: 1 },
  chapel: { file: 'medieval-wool.webp', row: 2 },
};

/** How many different pictures a building type has. */
export const artStages = (type: BuildingType) => BUILDING_ATLAS[type].stages ?? ART_STAGES;

/** The picture of a building at a level: one picture per level. */
export function buildingCell(type: BuildingType, level: number): AtlasCell {
  const { file, row } = BUILDING_ATLAS[type];
  return { file, row, col: Math.max(0, Math.min(artStages(type) - 1, level - 1)) };
}

/** Ship and wagon of the trader. */
export const TRADER_CELLS = {
  shipComing: { file: 'goods-and-ship.webp', col: 1, row: 1 },
  shipHere: { file: 'goods-and-ship.webp', col: 2, row: 1 },
  wagonComing: { file: 'caravan-wagon.webp', col: 0, row: 0 },
  wagonHere: { file: 'caravan-wagon.webp', col: 1, row: 0 },
} as const satisfies Record<string, AtlasCell>;

/** One ATLAS_CELL picture as an inline SVG, so it sizes like the other icons; `inset` trims the border. */
export function atlasSvg(href: string, cell: AtlasCell, inset = 8, attrs = ''): string {
  const c = ATLAS_CELL;
  const { cols, rows } = ATLASES[cell.file];
  return `<svg viewBox="${cell.col * c + inset} ${cell.row * c + inset} ${c - 2 * inset} ${c - 2 * inset}"${attrs}><image href="${href}" width="${cols * c}" height="${rows * c}"/></svg>`;
}

export const PEOPLE_ICON = `<svg viewBox="0 0 24 24"><circle cx="9" cy="8" r="3.2" fill="#fca5a5"/><path d="M3 19c0-3.5 2.7-6 6-6s6 2.5 6 6z" fill="#f87171"/><circle cx="16.5" cy="9" r="2.6" fill="#93c5fd"/><path d="M13 19c.3-2.8 1.6-4.8 3.5-4.8 2.4 0 4.5 2 4.5 4.8z" fill="#60a5fa"/></svg>`;

/** Icons of the goods; the painted ones need the URL of their atlas file. */
export function resourceIcons(url: (file: AtlasFile) => string): Record<Resource, string> {
  const painted = (file: AtlasFile, col: number) => atlasSvg(url(file), { file, col, row: 0 });
  return {
    wood: `<svg viewBox="0 0 24 24"><rect x="3" y="8" width="18" height="8" rx="4" fill="#a0673a"/><ellipse cx="19" cy="12" rx="3" ry="4" fill="#e0b07a"/><circle cx="19" cy="12" r="1.3" fill="#a0673a"/></svg>`,
    stone: `<svg viewBox="0 0 24 24"><path d="M4 17 7 8l6-3 6 5 1 7z" fill="#9ca3af"/><path d="M7 8l6-3 2 6-8 0z" fill="#d1d5db"/></svg>`,
    fish: `<svg viewBox="0 0 24 24"><ellipse cx="11" cy="12" rx="7" ry="4.5" fill="#60a5fa"/><path d="M17 12l5-4v8z" fill="#3b82f6"/><circle cx="8" cy="11" r="1" fill="#0f172a"/></svg>`,
    bread: `<svg viewBox="0 0 24 24"><path d="M3 14c0-5 4-8 9-8s9 3 9 8v3H3z" fill="#e0a458"/><path d="M8 9l2 5M12 8l1 6M16 9l-1 5" stroke="#b45309" stroke-width="1.5" stroke-linecap="round"/></svg>`,
    money: `<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="8" fill="#facc15"/><circle cx="12" cy="12" r="5.5" fill="none" stroke="#ca8a04" stroke-width="1.5"/><path d="M12 9v6" stroke="#ca8a04" stroke-width="1.8" stroke-linecap="round"/></svg>`,
    boards: painted('goods-and-ship.webp', 0),
    iron: painted('goods-and-ship.webp', 1),
    nails: painted('goods-and-ship.webp', 2),
    paper: painted('goods-paper.webp', 0),
    tiles: painted('goods-tiles-glass.webp', 0),
    glass: painted('goods-tiles-glass.webp', 1),
    windows: painted('goods-windows.webp', 0),
    cider: painted('goods-needs.webp', 0),
    furniture: painted('goods-needs.webp', 1),
    books: painted('goods-needs.webp', 2),
    wool: painted('goods-needs.webp', 3),
    cloth: painted('goods-needs.webp', 4),
  };
}
