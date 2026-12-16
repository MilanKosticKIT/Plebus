/**
 * Painted stages of a regrowing forest (#58): `assets/medieval-forest-regrowth.webp`, 4 × 6 cells
 * of 160 px on a transparent background, each object standing 8 px above its cell's bottom edge
 * (like medieval-vegetation.webp); 4 variants per row. Without the file the scene draws the
 * stages with shapes.
 */
import { Assets, Rectangle, Texture } from 'pixi.js';
import { REGROWTH_ATLAS_CELL as ATLAS_CELL, REGROWTH_ROWS, REGROWTH_VARIANTS as VARIANTS } from './regrowth-stage.ts';

export { REGROWTH_FOOT, REGROWTH_ROWS, regrowthStage, regrowthVariant, type RegrowthStage } from './regrowth-stage.ts';

const ATLAS = import.meta.glob<string>('./assets/medieval-forest-regrowth.webp', { eager: true, query: '?url', import: 'default' });

export async function loadRegrowthArt(): Promise<Texture[][] | undefined> {
  const url = ATLAS['./assets/medieval-forest-regrowth.webp'];
  if (!url) return undefined;
  const atlas = await Assets.load<Texture>(url);
  return Object.values(REGROWTH_ROWS).map((row) =>
    Array.from({ length: VARIANTS }, (_, column) =>
      new Texture({ source: atlas.source, frame: new Rectangle(column * ATLAS_CELL, row * ATLAS_CELL, ATLAS_CELL, ATLAS_CELL) }),
    ),
  );
}
