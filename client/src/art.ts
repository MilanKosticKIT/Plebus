import { Graphics } from 'pixi.js';
import type { BuildingType, Resource } from '../../shared/src/index.ts';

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

function pine(g: Graphics, x: number, y: number, size: number): void {
  g.rect(x - 2, y + size * 0.6, 4, size * 0.35).fill(0x6b4226);
  g.poly([x, y - size * 0.5, x + size * 0.45, y + size * 0.2, x - size * 0.45, y + size * 0.2]).fill(0x2f855a);
  g.poly([x, y - size * 0.15, x + size * 0.55, y + size * 0.65, x - size * 0.55, y + size * 0.65]).fill(0x276749);
}

function hut(g: Graphics, x: number, y: number, w: number, h: number, wall: number, roof: number): void {
  g.rect(x, y, w, h).fill(wall);
  g.poly([x - 3, y + 1, x + w / 2, y - h * 0.7, x + w + 3, y + 1]).fill(roof);
  g.rect(x + w / 2 - 3, y + h - 8, 6, 8).fill(0x5b3a1e);
}

const DRAW: Record<BuildingType, (g: Graphics) => void> = {
  woodcutter(g) {
    pine(g, 20, 22, 22);
    pine(g, 34, 16, 26);
    hut(g, 38, 34, 16, 12, 0xc8a27a, 0x8b5a2b);
    g.circle(15, 47, 4).fill(0xa0673a).circle(23, 47, 4).fill(0xa0673a).circle(19, 41, 4).fill(0xe0b07a);
  },
  quarry(g) {
    g.poly([10, 46, 18, 24, 32, 18, 44, 28, 50, 46]).fill(0x6b7280);
    g.poly([18, 24, 32, 18, 36, 34, 22, 36]).fill(0x9ca3af);
    g.poly([32, 18, 44, 28, 36, 34]).fill(0xd1d5db);
    g.rect(40, 40, 12, 8).fill(0x9ca3af).rect(44, 34, 10, 7).fill(0xb8bec7);
    g.moveTo(14, 18).lineTo(24, 30).stroke({ width: 3, color: 0x8b5a2b, cap: 'round' });
    g.moveTo(10, 20).quadraticCurveTo(14, 14, 20, 16).stroke({ width: 3, color: 0xcbd5e1, cap: 'round' });
  },
  fishery(g) {
    g.rect(6, 36, 52, 6).fill(0x8b5a2b);
    for (let x = 10; x < 58; x += 10) g.rect(x, 42, 3, 8).fill(0x6b4226);
    hut(g, 12, 18, 22, 18, 0xe2e8f0, 0x2563eb);
    g.ellipse(46, 26, 8, 5).fill(0xf59e0b).poly([53, 26, 59, 21, 59, 31]).fill(0xd97706);
    g.circle(42, 25, 1.2).fill(0x0f172a);
  },
  farm(g) {
    g.roundRect(6, 26, 40, 26, 4).fill(0xd69e2e);
    for (let y = 30; y < 52; y += 5) g.rect(8, y, 36, 2).fill(0xb7791f);
    hut(g, 38, 14, 18, 16, 0xc53030, 0x742a2a);
    g.rect(44, 22, 6, 4).fill(0xfefcbf);
  },
  house(g) {
    g.rect(14, 26, 36, 24).fill(0xf5e6c8);
    g.poly([9, 28, 32, 8, 55, 28]).fill(0xc0533a);
    g.poly([32, 8, 55, 28, 45, 28]).fill(0x9c3d2a);
    g.rect(28, 36, 9, 14).fill(0x7c4a24);
    g.rect(17, 31, 8, 7).fill(0x93c5fd).rect(40, 31, 8, 7).fill(0x93c5fd);
    g.rect(40, 12, 5, 9).fill(0x7c2d12);
  },
  warehouse(g) {
    g.rect(8, 24, 48, 28).fill(0x8b5a2b);
    g.poly([4, 26, 32, 10, 60, 26]).fill(0x5b3a1e);
    g.rect(22, 32, 20, 20).fill(0x6b4226);
    g.moveTo(22, 32).lineTo(42, 52).moveTo(42, 32).lineTo(22, 52).stroke({ width: 2, color: 0xc8a27a });
    g.rect(10, 44, 9, 8).fill(0xc8a27a).rect(45, 44, 9, 8).fill(0xc8a27a);
  },
};

/** Draws the art for a building type into g, in a 64 x 64 box. */
export function drawBuildingArt(g: Graphics, type: BuildingType): Graphics {
  DRAW[type](g);
  return g;
}

/** The coloured plate under a building that shows its owner. */
export function drawPlate(g: Graphics, color: string): Graphics {
  g.roundRect(4, 6, S - 6, S - 6, 10).fill({ color: 0x000000, alpha: 0.25 });
  g.roundRect(2, 2, S - 4, S - 4, 10).fill({ color, alpha: 0.28 }).stroke({ width: 2, color, alpha: 0.9 });
  return g;
}
