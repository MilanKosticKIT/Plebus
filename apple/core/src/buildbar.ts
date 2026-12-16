// Build bar, build menu, placing pill and confirm bar: ui.ts (CATEGORIES, chainHtml, yieldHtml,
// needsText, infoHtml, renderBuildMenu, updateBuildBar) and main.ts (renderConfirm).
import {
  BOTH_FOODS_MULTIPLIER,
  BUILDING_NAMES,
  BUILDING_TEXT,
  HOUSE_INTERVAL_MS,
  HOUSE_NEEDS,
  HOUSE_RESIDENTS_PER_LEVEL,
  LIBRARY_RESIDENTS,
  RECIPES,
  REQUIRED_NEIGHBOR,
  RESOURCE_NAMES,
  SLOW_GATHER_MS,
  WAREHOUSE_CAPACITY_PER_LEVEL,
  buildingCap,
  costFor,
  houseCapacity,
  ironInReach,
  marketReach,
  maxLevel,
  meadowFactor,
  meadowForecast,
  meadowFullFor,
  needsMainBase,
  productionMs,
  startCheck,
  territoryGainCells,
  usesMeadow,
  woodcutterForecast,
  type BuildingType,
  type Cost,
  type ProducerType,
  type Resource,
} from '../../../shared/src/index.ts';
import type { ClientCore } from './core.ts';
import { button } from './events.ts';
import { bold, canAfford, costParts, formatAmount, good, goodsParts, makeButton, people, rich, text } from './rich.ts';
import type { BuildBarView, BuildMenuView, GameHud, Part, Rich } from './view.ts';

export type Category = 'raw' | 'food' | 'living' | 'storage' | 'workshops' | 'town';

/** The build menu's categories, in the order of the bar. */
export const CATEGORIES: { id: Category; name: string; types: BuildingType[]; about: string }[] = [
  {
    id: 'raw',
    name: 'Raw materials',
    types: ['woodcutter', 'quarry', 'mine', 'sheepfarm'],
    about: 'Wood and stone build and upgrade everything; iron from ore veins goes into nails and windows. A producer waits while your storage is full.',
  },
  {
    id: 'food',
    name: 'Food',
    types: ['fishery', 'farm', 'orchard'],
    about: `Every minute each resident eats 1 fish or bread, half at each meal. Houses that get both kinds pay ${BOTH_FOODS_MULTIPLIER}× the money.`,
  },
  {
    id: 'living',
    name: 'Living',
    types: ['house', 'market', 'chapel'],
    about: `Residents pay money at every meal (every ${HOUSE_INTERVAL_MS / 1000} s), and a fed house gains one, up to ${HOUSE_RESIDENTS_PER_LEVEL} per level.`,
  },
  {
    id: 'storage',
    name: 'Storage',
    types: ['warehouse'],
    about: `Each warehouse level stores ${WAREHOUSE_CAPACITY_PER_LEVEL} more of every resource. Money needs no storage.`,
  },
  {
    id: 'workshops',
    name: 'Workshops',
    types: ['sawmill', 'smithy', 'papermill', 'brickworks', 'glassworks', 'windowworks', 'joinery', 'bookbindery', 'weavery'],
    about: 'Workshops turn goods into building materials. Research each one in the library first; a workshop waits while an ingredient is missing.',
  },
  {
    id: 'town',
    name: 'Library & trade',
    types: ['library', 'harbor', 'caravan'],
    about: `The library opens at ${LIBRARY_RESIDENTS} residents: it raises the level limit of your buildings and researches workshops, the harbor market and the caravan post.`,
  },
];

const NEEDS: Partial<Record<string, string>> = { mountain: 'Next to mountains', water: 'Next to water', ore: 'Next to an ore vein' };
export const needsOf = (type: BuildingType) => (type === 'harbor' ? 'On the shore' : NEEDS[REQUIRED_NEIGHBOR[type] ?? '']);

const perMinute = (type: ProducerType, level: number) => (60_000 / productionMs(type, level)) * RECIPES[type].amount;
const icon = (type: BuildingType): Part => ({ building: type, level: 1 });
const arrow = text(' → ', 'muted');

/** What a building turns into what, as a short chain of icons (ui.ts chainHtml). */
export function chainParts(type: BuildingType): Rich {
  if (type === 'house') return rich(good('fish'), good('bread'), arrow, icon('house'), arrow, good('money'));
  if (type === 'warehouse') return rich(icon('warehouse'), arrow, bold(`+${WAREHOUSE_CAPACITY_PER_LEVEL}`), ' storage per level');
  if (type === 'library') return rich(people(), bold(String(LIBRARY_RESIDENTS)), arrow, icon('library'), arrow, 'research');
  if (type === 'harbor' || type === 'caravan') return rich(good('wood'), good('fish'), icon(type), text(' ⇄ ', 'muted'), good('money'));
  if (type === 'market') return rich(icon('market'), arrow, icon('house'), ' citizens');
  if (type === 'chapel') return rich(icon('chapel'), arrow, icon('house'), ' level 4');
  const recipe = RECIPES[type];
  const r = recipe.output;
  const inputs = Object.keys(recipe.inputs).length ? [...goodsParts(recipe.inputs), arrow] : [];
  const eaten = r === 'fish' || r === 'bread' ? [arrow, icon('house')] : [];
  return rich(inputs, icon(type), arrow, good(r), bold(`${formatAmount(perMinute(type, 1))}/min`), eaten);
}

/** One line under a card: what it yields at level 1 (ui.ts yieldHtml). */
export function yieldParts(type: BuildingType): Rich {
  if (type === 'house') return rich(people(), `up to ${houseCapacity(1)}`);
  if (type === 'warehouse') return rich(`+${WAREHOUSE_CAPACITY_PER_LEVEL} storage`);
  if (type === 'library') return rich('Research');
  if (type === 'harbor' || type === 'caravan') return rich('Trade');
  if (type === 'market' || type === 'chapel') return rich('Service');
  return rich(good(RECIPES[type].output), `${formatAmount(perMinute(type, 1))}/min`);
}

/** What a house of this level wants on top of food (HOUSE_NEEDS), or [] below level 3. */
export function needsParts(level: number): Rich {
  const parts: Part[][] = [];
  for (let l = 3; l <= level; l++) {
    const need = HOUSE_NEEDS[l];
    if (!need) continue;
    if (need.bothFoods) parts.push([text('fish and bread')]);
    if (need.market) parts.push([text('a market in reach')]);
    if (need.chapel) parts.push([text('a chapel in reach')]);
    for (const r of Object.keys(need.goods) as Resource[]) parts.push([good(r), text(` ${RESOURCE_NAMES[r].toLowerCase()}`)]);
  }
  return rich(parts.flatMap((p, i) => (i ? [text(', '), ...p] : p)));
}

/** ui.ts infoHtml: the category's about text, or the card's details. */
function info(c: ClientCore, category: (typeof CATEGORIES)[number]): BuildMenuView['info'] {
  if (!c.hovered || !category.types.includes(c.hovered)) return { title: null, chain: [], text: [rich(category.about)] };
  const type = c.hovered;
  const needs = needsOf(type);
  const upgrade =
    type === 'house'
      ? `Each level: ${HOUSE_RESIDENTS_PER_LEVEL} more residents.`
      : type === 'warehouse' || type === 'library' || type === 'market' || type === 'chapel'
        ? ''
        : type === 'harbor' || type === 'caravan'
          ? 'Each level: a bigger budget, more goods per visit.'
          : type === 'woodcutter'
            ? `Fells forest within 2 cells; each level makes as much as level 1 again; without forest 1 wood per ${SLOW_GATHER_MS / 1000} s.`
            : `Each level makes as much as level 1 again: ${formatAmount(perMinute(type, maxLevel(type)))}/min at level ${maxLevel(type)}.`;
  const place =
    type === 'harbor'
      ? '2 shore cells with the shallow water in front, and 2×2 open water beyond for the ship'
      : type === 'caravan'
        ? '2×2 grassland or forest, and 2×2 free land beside it for the wagon'
        : '2×2 grassland or forest';
  const lock = c.lockOf(type);
  const lines: Rich[] = [
    rich(`${BUILDING_TEXT[type]} ${upgrade}`),
    rich(text(`${place}${needs && type !== 'harbor' ? ` · ${needs}` : ''}`, 'muted')),
  ];
  if (lock) lines.push(rich(text(`🔒 ${lock}`, 'bad')));
  return { title: BUILDING_NAMES[type], chain: chainParts(type), text: lines };
}

export function buildBarView(c: ClientCore): BuildBarView {
  return {
    open: c.buildBarOpen,
    toggle: makeButton('build.toggle', c.buildBarOpen ? 'Hide the build bar' : 'Build'),
    tabs: CATEGORIES.map((cat, i) => {
      // The tab of the building being placed shows that building.
      const active = c.placing !== null && cat.types.includes(c.placing);
      return {
        id: cat.id,
        key: String(i + 1),
        name: cat.name,
        icon: { building: active && c.placing ? c.placing : cat.types[0]!, level: 1 },
        active,
        open: c.openCategory === cat.id,
        action: button(`build.tab:${cat.id}`),
      };
    }),
  };
}

export function buildMenuView(c: ClientCore): BuildMenuView | null {
  const category = CATEGORIES.find((cat) => cat.id === c.openCategory);
  const player = c.me();
  if (!category || !player) return null;
  return {
    title: category.name,
    cards: category.types.map((type, i) => {
      const cost = costFor(type, 1);
      const lock = c.lockOf(type);
      const cap = buildingCap(type, player.libraryLevel);
      const needs = needsOf(type);
      return {
        type,
        key: String(i + 1),
        name: BUILDING_NAMES[type],
        icon: icon(type) as { building: BuildingType; level: number },
        cost: costParts(cost, player.stock),
        yield: yieldParts(type),
        needs: lock ? rich(text(`🔒 ${lock}`, 'bad')) : rich(needs ?? ''),
        cap: cap === undefined ? '' : `${c.world.buildings.filter((b) => b.owner === player.id && b.type === type).length}/${cap}`,
        locked: lock !== undefined,
        poor: !lock && !canAfford(cost, player.stock),
        active: type === c.placing,
        action: button(`build.pick:${type}`),
      };
    }),
    info: info(c, category),
  };
}

export function placingPillView(c: ClientCore): GameHud['placingPill'] {
  const player = c.me();
  if (!c.placing || !player) return null;
  const cost: Cost = costFor(c.placing, 1);
  return {
    type: c.placing,
    what: rich('Placing ', bold(BUILDING_NAMES[c.placing])),
    cost: costParts(cost, player.stock),
    stop: makeButton('placing.stop', 'Stop placing'),
  };
}

// --- forecasts (main.ts) ---

/** What a warehouse at (x, y) brings, in words: the main base's start area, or new territory. */
export function warehouseText(c: ClientCore, x: number, y: number): string {
  const player = c.me();
  if (!player || !c.myId) return '';
  if (!needsMainBase(player)) return `+${territoryGainCells(c.world, c.myId, x, y).length} cells of territory`;
  const { wood, mountains, water } = startCheck(c.world, x, y);
  return `Free · ${wood} wood · ${mountains} mountain · ${water} water cells in its area`;
}

/** The meadow an orchard or sheep farm at (x, y) would work, in words (#42). */
export function meadowText(c: ClientCore, x: number, y: number): string {
  const { meadow } = meadowForecast(c.world, x, y);
  if (meadow <= 0) return 'No free meadow in reach: it would stand still.';
  const cells = Math.round(meadow * 10) / 10;
  const full = meadowFullFor(c.me()?.research ?? []);
  return `${cells} meadow cells in reach (${full} for full speed): ${Math.round(meadowFactor(meadow, full) * 100)} % speed.`;
}

/** How many of my houses a market at (x, y) would serve. */
export function marketText(c: ClientCore, x: number, y: number, service: 'market' | 'chapel' = 'market'): string {
  const n = marketReach(c.world, c.myId ?? '', x, y, service).houses.length;
  return `${n} ${n === 1 ? 'house' : 'houses'} in reach`;
}

/** The forecast of a woodcutter at (x, y) in words: wood it could fell, and what it shares. */
export function forecastText(c: ClientCore, x: number, y: number): string {
  const { wood, shared } = woodcutterForecast(c.world, c.myId ?? '', x, y);
  if (!wood) return `No forest in reach: 1 wood per ${SLOW_GATHER_MS / 1000} s`;
  return `${wood} wood in reach${shared ? `, ${shared} of it shared with your other woodcutters` : ''}`;
}

/** The bar that confirms a spot chosen by touch, with the reason when it does not fit (renderConfirm). */
export function confirmView(c: ClientCore): GameHud['confirm'] {
  const { placing, pending } = c;
  if (!placing || !pending || c.screen !== 'game') return null;
  const check = c.canPlace(placing, pending.x, pending.y);
  const player = c.me();
  const mainBase = placing === 'warehouse' && !!player && needsMainBase(player);
  const { x, y } = pending;
  const detail =
    placing === 'woodcutter'
      ? ` ${forecastText(c, x, y)}`
      : placing === 'market' || placing === 'chapel'
        ? ` ${marketText(c, x, y, placing)}`
        : placing === 'mine'
          ? ` ${ironInReach(c.world, x, y)} iron in reach.`
          : usesMeadow(placing)
            ? ` ${meadowText(c, x, y)}`
            : placing === 'warehouse'
              ? ` ${warehouseText(c, x, y)}`
              : '';
  return {
    text: check.ok ? `${mainBase ? 'Main base' : BUILDING_NAMES[placing]} here?${detail}` : check.error,
    ok: check.ok,
    cancel: makeButton('confirm.cancel', 'Cancel', true, 'action'),
    build: makeButton('confirm.build', 'Build', check.ok, 'primary'),
  };
}
