// The browser's hover tooltip as the app's long-press tip: main.ts hoverTip, cellTip, plantTip.
import {
  BUILDING_NAMES,
  FOREST_REGROWTH_MS,
  buildingAt,
  ironInReach,
  needsMainBase,
  reforestLock,
  terrainAt,
  usesMeadow,
  woodAt,
  isVillage,
} from '../../../shared/src/index.ts';
import type { ClientCore } from './core.ts';
import { forecastText, marketText, meadowText, warehouseText } from './buildbar.ts';
import type { GameHud } from './view.ts';

/** What a cell without a building is: water, or the state of its forest. */
export function cellTip(c: ClientCore, x: number, y: number): string | undefined {
  const { world } = c;
  const terrain = terrainAt(world, x, y);
  if (terrain === 'shallow') return 'Shallow water';
  if (terrain === 'ocean') return 'Deep water';
  const cell = y * world.width + x;
  const ore = world.ore?.[cell];
  if (ore !== undefined) {
    const digs = world.oreDigs?.[cell] ?? 0;
    const dug = digs ? ` · dug deeper ${digs}×` : '';
    return `${ore > 0 ? `Ore vein · ${ore} iron left` : 'Ore vein · empty'}${dug}`;
  }
  const entry = world.forest[cell];
  if (entry?.plantMs !== undefined) return `Seedlings · young forest in ${Math.ceil(entry.plantMs / 1000)} s`;
  const wood = woodAt(world, cell);
  if (wood <= 0) return terrain === 'forest' ? 'Clearing · plant trees with a woodcutter' : undefined;
  const regrow = entry && wood < 8 ? ` · +1 in ${Math.ceil((FOREST_REGROWTH_MS - entry.growMs) / 1000)} s` : '';
  return `Forest · ${wood} wood${regrow}`;
}

export function plantTip(c: ClientCore, x: number, y: number): string {
  const player = c.me();
  const woodcutter = c.world.buildings.find((b) => b.id === c.plantFor);
  if (!player || !woodcutter) return '';
  return reforestLock(c.world, player, woodcutter, x, y) ?? 'Plant trees here (1 wood)';
}

/** The tooltip for the pressed cell: building, ore, forest, or the preview while placing. */
export function tipView(c: ClientCore): GameHud['tip'] {
  const at = c.hoverCell;
  if (!c.pressing || !at || c.screen !== 'game') return null;
  const { x, y } = at;
  const show = (text: string | undefined) => (text ? { text, x, y } : null);
  const { placing, world } = c;
  if (placing) {
    const check = c.canPlace(placing, x, y);
    const player = c.me();
    const main = placing === 'warehouse' && player && needsMainBase(player);
    const forecast =
      placing === 'woodcutter'
        ? forecastText(c, x, y)
        : placing === 'market' || placing === 'chapel'
          ? marketText(c, x, y, placing)
          : placing === 'mine'
            ? `${ironInReach(world, x, y)} iron in reach`
            : usesMeadow(placing)
              ? meadowText(c, x, y)
              : placing === 'warehouse'
                ? `${main ? 'Main base: ' : ''}${warehouseText(c, x, y)}`
                : undefined;
    return show(check.ok ? forecast : check.error);
  }
  if (c.plantFor !== null) return show(plantTip(c, x, y));
  const b = buildingAt(world, x, y);
  const owner = b && world.players.find((p) => p.id === b.owner);
  if (b && owner) return show(`${BUILDING_NAMES[b.type]} · Level ${b.level} · ${owner.name}`);
  if (b && isVillage(b)) return show(`${BUILDING_NAMES[b.type]} · village of ${world.village?.name ?? ''}`);
  return show(cellTip(c, x, y));
}
