// The stage of a regrowing forest cell (#58), without Pixi: regrowth.ts draws it, the iPhone
// app's core (apple/core) sends it to SpriteKit.
import { FOREST_WOOD, PLANTING_MS, type ForestCell } from '../../shared/src/index.ts';

export const REGROWTH_ATLAS_CELL = 160;
export const REGROWTH_VARIANTS = 4;
/** Where the objects stand in their cell: 8 px above the bottom edge. */
export const REGROWTH_FOOT = 152 / REGROWTH_ATLAS_CELL;

/** The rows of the atlas, top to bottom. */
export const REGROWTH_ROWS = { planted: 0, saplings: 1, young: 2, nearlyGrown: 3, thinned: 4, clearCut: 5 } as const;
export type RegrowthStage = keyof typeof REGROWTH_ROWS;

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
export const regrowthVariant = (cell: number) => ((cell * 2654435761) >>> 0) % REGROWTH_VARIANTS;
