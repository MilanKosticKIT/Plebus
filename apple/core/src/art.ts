// The art catalogue for the app: where every picture sits in the atlases of client/src/assets
// (client/src/atlas.ts and the terrain/regrowth/wild atlases), plus the vector icons as SVG.
import { RESOURCES } from '../../../shared/src/index.ts';
import { ATLASES, ATLAS_CELL, BUILDING_ATLAS, PEOPLE_ICON, TRADER_CELLS, artStages, resourceIcons } from '../../../client/src/atlas.ts';
import { SEASONS, WILD_ATLAS_CELL } from '../../../client/src/fields-layout.ts';
import { REGROWTH_ATLAS_CELL } from '../../../client/src/regrowth-stage.ts';
import type { ArtCatalog } from './view.ts';

/** Painted goods: which atlas cell (resourceIcons' `painted(file, col)`); the rest are vectors. */
const PAINTED: Partial<Record<string, { file: string; col: number }>> = {
  boards: { file: 'goods-and-ship.webp', col: 0 },
  iron: { file: 'goods-and-ship.webp', col: 1 },
  nails: { file: 'goods-and-ship.webp', col: 2 },
  paper: { file: 'goods-paper.webp', col: 0 },
  tiles: { file: 'goods-tiles-glass.webp', col: 0 },
  glass: { file: 'goods-tiles-glass.webp', col: 1 },
  windows: { file: 'goods-windows.webp', col: 0 },
  cider: { file: 'goods-needs.webp', col: 0 },
  furniture: { file: 'goods-needs.webp', col: 1 },
  books: { file: 'goods-needs.webp', col: 2 },
  wool: { file: 'goods-needs.webp', col: 3 },
  cloth: { file: 'goods-needs.webp', col: 4 },
};

export function artCatalog(): ArtCatalog {
  const svgs = resourceIcons(() => '');
  const atlases: ArtCatalog['atlases'] = Object.fromEntries(
    Object.entries(ATLASES).map(([file, { cols, rows }]) => [file, { cols, rows, cell: ATLAS_CELL }]),
  );
  // The terrain and decoration atlases of scene.ts, terrain.ts, fields.ts and regrowth.ts.
  atlases['terrain-ore.webp'] = { cols: 4, rows: 2, cell: 192 };
  atlases['medieval-forest-regrowth.webp'] = { cols: 4, rows: 6, cell: REGROWTH_ATLAS_CELL };
  for (const season of SEASONS) atlases[`${season}.webp`] = { cols: 4, rows: 4, cell: WILD_ATLAS_CELL };
  atlases['medieval-wilds-animals.webp'] = { cols: 6, rows: 7, cell: WILD_ATLAS_CELL };
  return {
    cell: ATLAS_CELL,
    atlases,
    buildings: Object.fromEntries(
      Object.entries(BUILDING_ATLAS).map(([type, a]) => [type, { file: a.file, row: a.row, stages: artStages(type as keyof typeof BUILDING_ATLAS) }]),
    ),
    trader: { ...TRADER_CELLS },
    goods: Object.fromEntries(
      RESOURCES.map((r) => {
        const painted = PAINTED[r];
        return [r, painted ? { file: painted.file, col: painted.col, row: 0, inset: 8 } : { svg: svgs[r] }];
      }),
    ),
    people: PEOPLE_ICON,
  };
}
