import { Assets, Graphics, Rectangle, Texture } from 'pixi.js';
import type { BuildingType, Resource } from '../../shared/src/index.ts';
import buildingAtlasUrl from './assets/medieval-buildings.webp?url';

export const TILE = 32;
/** Building art is drawn in a 64 x 64 box (2 x 2 tiles). */
const S = TILE * 2;

export const BUILDING_NAMES: Record<BuildingType, string> = {
  woodcutter: 'Woodcutter',
  quarry: 'Quarry',
  fishery: 'Fishery',
  farm: 'Farm',
  house: 'House',
  warehouse: 'Warehouse',
};

export const RESOURCE_NAMES: Record<Resource, string> = {
  wood: 'Wood',
  stone: 'Stone',
  fish: 'Fish',
  bread: 'Bread',
  money: 'Money',
};

/** Small inline SVG icons for the HTML interface. */
export const PEOPLE_ICON = `<svg viewBox="0 0 24 24"><circle cx="9" cy="8" r="3.2" fill="#fca5a5"/><path d="M3 19c0-3.5 2.7-6 6-6s6 2.5 6 6z" fill="#f87171"/><circle cx="16.5" cy="9" r="2.6" fill="#93c5fd"/><path d="M13 19c.3-2.8 1.6-4.8 3.5-4.8 2.4 0 4.5 2 4.5 4.8z" fill="#60a5fa"/></svg>`;

export const RESOURCE_ICONS: Record<Resource, string> = {
  wood: `<svg viewBox="0 0 24 24"><rect x="3" y="8" width="18" height="8" rx="4" fill="#a0673a"/><ellipse cx="19" cy="12" rx="3" ry="4" fill="#e0b07a"/><circle cx="19" cy="12" r="1.3" fill="#a0673a"/></svg>`,
  stone: `<svg viewBox="0 0 24 24"><path d="M4 17 7 8l6-3 6 5 1 7z" fill="#9ca3af"/><path d="M7 8l6-3 2 6-8 0z" fill="#d1d5db"/></svg>`,
  fish: `<svg viewBox="0 0 24 24"><ellipse cx="11" cy="12" rx="7" ry="4.5" fill="#60a5fa"/><path d="M17 12l5-4v8z" fill="#3b82f6"/><circle cx="8" cy="11" r="1" fill="#0f172a"/></svg>`,
  bread: `<svg viewBox="0 0 24 24"><path d="M3 14c0-5 4-8 9-8s9 3 9 8v3H3z" fill="#e0a458"/><path d="M8 9l2 5M12 8l1 6M16 9l-1 5" stroke="#b45309" stroke-width="1.5" stroke-linecap="round"/></svg>`,
  money: `<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="8" fill="#facc15"/><circle cx="12" cy="12" r="5.5" fill="none" stroke="#ca8a04" stroke-width="1.5"/><path d="M12 9v6" stroke="#ca8a04" stroke-width="1.8" stroke-linecap="round"/></svg>`,
};

const ATLAS_CELL = 192;
const ART_STAGES = 5;
const LEVELS_PER_ART_STAGE = 2;

/** Rows of the atlas, with five stages from left to right. */
const BUILDING_ROWS: Record<BuildingType, number> = {
  woodcutter: 0,
  quarry: 1,
  fishery: 2,
  farm: 3,
  house: 4,
  warehouse: 5,
};

export type BuildingArt = (type: BuildingType, level: number) => Texture;

export async function loadBuildingArt(): Promise<BuildingArt> {
  const atlas = await Assets.load<Texture>(buildingAtlasUrl);
  const rows = Object.values(BUILDING_ROWS).map((row) =>
    Array.from({ length: ART_STAGES }, (_, stage) =>
      new Texture({
        source: atlas.source,
        frame: new Rectangle(stage * ATLAS_CELL, row * ATLAS_CELL, ATLAS_CELL, ATLAS_CELL),
      }),
    ),
  );

  return (type, level) => {
    // Each image represents two game levels: 1–2, 3–4, 5–6, 7–8, and 9–10.
    const stage = Math.min(ART_STAGES - 1, Math.floor((level - 1) / LEVELS_PER_ART_STAGE));
    return rows[BUILDING_ROWS[type]]![stage]!;
  };
}

/** The coloured plate under a building that shows its owner. */
export function drawPlate(g: Graphics, color: string): Graphics {
  g.roundRect(4, 6, S - 6, S - 6, 10).fill({ color: 0x000000, alpha: 0.25 });
  g.roundRect(2, 2, S - 4, S - 4, 10).fill({ color, alpha: 0.28 }).stroke({ width: 2, color, alpha: 0.9 });
  return g;
}
