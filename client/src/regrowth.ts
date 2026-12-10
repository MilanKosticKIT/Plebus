/**
 * Painted stages of a regrowing forest (#58): `assets/medieval-forest-regrowth.webp`, 4 × 6 cells
 * of 160 px on a transparent background, each object standing 8 px above its cell's bottom edge
 * (like medieval-vegetation.webp); 4 variants per row. Without the file the scene draws the
 * stages with shapes.
 */
import { Assets, Rectangle, Texture } from 'pixi.js';
import { FOREST_WOOD, PLANTING_MS, type ForestCell } from '../../shared/src/index.ts';

const ATLAS = import.meta.glob<string>('./assets/medieval-forest-regrowth.webp', { eager: true, query: '?url', import: 'default' });
const ATLAS_CELL = 160;
const VARIANTS = 4;
/** Where the objects stand in their cell: 8 px above the bottom edge. */
export const REGROWTH_FOOT = 152 / ATLAS_CELL;

/** The rows of the atlas, top to bottom. */
export const REGROWTH_ROWS = { planted: 0, saplings: 1, young: 2, nearlyGrown: 3, thinned: 4, clearCut: 5 } as const;
export type RegrowthStage = keyof typeof REGROWTH_ROWS;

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

/**
 * The picture for a changed forest cell: freshly planted, then saplings in the second half of
 * the planting; young forest at 4–5 wood, nearly grown at 6–7; a thinned forest with stumps at
 * 1–3 (only felling gets a cell that low); a clear-cut at 0. A full cell of the map's forest
 * shows the map's own tree (undefined), a full planted one on meadow stays nearly grown.
 */
export function regrowthStage(entry: ForestCell, mapForest: boolean): RegrowthStage | undefined {
  if (entry.plantMs !== undefined) return entry.plantMs > PLANTING_MS / 2 ? 'planted' : 'saplings';
  if (entry.wood <= 0) return 'clearCut';
  if (entry.wood <= 3) return 'thinned';
  if (entry.wood <= 5) return 'young';
  if (entry.wood < FOREST_WOOD || !mapForest) return 'nearlyGrown';
  return undefined;
}

/** A variant per cell that stays the same while the cell grows. */
export const regrowthVariant = (cell: number) => ((cell * 2654435761) >>> 0) % VARIANTS;
