// The building panel: ui.ts describe, renderPanel and tickPanel (countdowns tick in Swift).
import {
  BUILDING_NAMES,
  CARAVAN_LEVELS,
  FOOD_PER_RESIDENT,
  FORESTRY_FACTOR,
  HARBOR_LEVELS,
  HOUSE_INTERVAL_MS,
  RECIPES,
  RESOURCE_NAMES,
  SLOW_GATHER_MS,
  SUSTAINABLE_WOOD_LEFT,
  TECHS,
  TRADE_GOODS,
  costFor,
  deepMiningOffer,
  houseCapacity,
  houseTax,
  ironInReach,
  isProducer,
  levelLimit,
  maxLevel,
  meadowFactor,
  meadowFullFor,
  productionMs,
  reachOf,
  reachableWood,
  regrowingCells,
  storageCapacity,
  tradesIn,
  upgradeLock,
  upkeepFor,
  usesMeadow,
  warehouseCapacity,
  type Building,
  type Player,
  type Resource,
  type World,
} from '../../../shared/src/index.ts';
import type { ClientCore } from './core.ts';
import { needsParts } from './buildbar.ts';
import { type RichInput, bold, canAfford, costParts, formatAmount, good, goodsParts, key, makeButton, ordinal, rich, text } from './rich.ts';
import type { Button, PanelView, Part, Rich, Row } from './view.ts';

const UNPAID = () => rich(text('Unpaid: no money for its upkeep', 'bad'));
const row = (label: string, ...value: RichInput[]): Row => ({ label, value: rich(...value) });

function countdown(c: ClientCore, untilMs: number): Part {
  return { countdown: { untilMs, at: c.receivedAt, pace: c.pace() } };
}

/** ui.ts describe: the rows for a building of `owner`. */
export function describe(c: ClientCore, world: World, b: Building, capacity: number, owner: Player): Row[] {
  if (b.type === 'market') return [row('Serves', `Houses from level 3 within ${reachOf('market', owner.research)} cells`)];
  if (b.type === 'chapel') return [row('Serves', `Houses from level 4 within ${reachOf('chapel', owner.research)} cells`)];
  if (b.type === 'library') {
    return [
      row('Building levels', `up to ${levelLimit(owner.libraryLevel)}`),
      row('Research', `${owner.research.length} of ${Object.keys(TECHS).length} done`),
    ];
  }
  if (b.type === 'harbor' || b.type === 'caravan') {
    // Every trade post has its own trader (#52).
    const route = b.type;
    const trader = owner.traders[route];
    const goodsHere = (Object.keys(TRADE_GOODS) as Resource[]).filter((r) => tradesIn(route, b.level, r)).map((r) => good(r));
    const budget = (route === 'harbor' ? HARBOR_LEVELS : CARAVAN_LEVELS)[b.level]!.budget;
    const status = !trader
      ? rich('Not yet')
      : trader.docked
        ? rich(text('Here', 'good'), ', leaves in ', countdown(c, trader.timerMs), ' s')
        : rich('Arrives in ', countdown(c, trader.timerMs), ' s');
    return [
      { label: 'Trader', value: status },
      row('Budget', trader?.docked ? [`${trader.budget} `, good('money'), ' left'] : [`${budget} `, good('money'), ' per visit']),
      row('Trades', goodsHere),
    ];
  }
  if (b.type === 'woodcutter') {
    // Thinned to the limit, the cells still show trees: the woodcutter waits for them to grow back.
    const regrowing = regrowingCells(world, b);
    const regrowth = regrowing * (owner.research.includes('forestry') ? FORESTRY_FACTOR : 1);
    const status: Rich = b.paused
      ? rich('Paused')
      : b.unpaid
        ? UNPAID()
        : b.plantingMs
          ? rich(text(`Planting trees, ${Math.ceil(b.plantingMs / 1000)} s`, 'good'))
          : b.blocked
            ? rich(text('Storage full', 'bad'))
            : b.slow && regrowing
              ? b.fullCut
                ? rich('Forest felled: waits for it to grow back')
                : rich(`Forest thinned to ${SUSTAINABLE_WOOD_LEFT} `, good('wood'), ' per cell: fells what grows back')
              : b.slow
                ? rich(text('No forest in reach: gathers slowly', 'bad'))
                : rich(text('Felling', 'good'));
    const per = b.slow ? SLOW_GATHER_MS : productionMs('woodcutter', b.level);
    return [
      b.slow && regrowing
        ? row('Produces', `about ${Math.min(regrowth, 60_000 / productionMs('woodcutter', b.level))} `, good('wood'), ' / min')
        : row('Produces', good('wood'), ` / ${per / 1000} s`),
      row('Forest in reach', `${reachableWood(world, b)} `, good('wood'), ' to fell'),
      ...(regrowing ? [row('Grows back', `${regrowing} cells, +${regrowth} `, good('wood'), ' / min')] : []),
      row('Mode', b.fullCut ? 'Full cut: fells cells bare' : `Sustainable: leaves ${SUSTAINABLE_WOOD_LEFT} wood per cell`),
      ...(owner.research.includes('replanting') ? [row('Replanting', b.autoPlant ? 'Automatic: plants every bare clearing at once' : 'By hand')] : []),
      { label: 'Status', value: status },
    ];
  }
  if (b.type === 'warehouse') {
    return [row('Adds storage', `+${warehouseCapacity(b.level)}`), row('Your storage', `${capacity} each`)];
  }
  if (b.type === 'house') {
    const meal = {
      none: rich('Not yet'),
      hungry: rich(text('Hungry: no money', 'bad')),
      'one-kind': rich(text(`${houseTax(b.needsMet ?? 1, false)} money each`, 'good')),
      'both-kinds': rich(text(`${houseTax(b.needsMet ?? 2, true)} money each`, 'good')),
    }[b.lastMeal];
    const needs = needsParts(b.level);
    const lacking = b.missing?.map((m) => (m in RESOURCE_NAMES ? RESOURCE_NAMES[m as Resource].toLowerCase() : m === 'market' || m === 'chapel' ? `a ${m} in reach` : m));
    return [
      row('Residents', `${b.residents} / ${houseCapacity(b.level)}`),
      row('Eats', `${FOOD_PER_RESIDENT} fish or bread each`),
      ...(needs.length ? [{ label: 'Needs', value: needs }] : []),
      row('Next meal', 'in ', countdown(c, HOUSE_INTERVAL_MS - b.timerMs), ' s'),
      { label: 'Last meal', value: meal },
      ...(lacking?.length ? [row('Not growing', text(`Lacks ${lacking.join(', ')}`, 'bad'))] : []),
    ];
  }
  const recipe = RECIPES[b.type];
  const missing = (Object.entries(recipe.inputs) as [Resource, number][])
    .filter(([r, n]) => owner.stock[r] < n)
    .map(([r]) => RESOURCE_NAMES[r].toLowerCase());
  const status: Rich = b.paused
    ? rich('Paused')
    : b.unpaid
      ? UNPAID()
      : b.blocked
        ? rich(text('Storage full', 'bad'))
        : b.noOre
          ? owner.research.includes('deepMining')
            ? rich(text('Ore veins empty: dig deeper or build a mine at another vein', 'bad'))
            : rich(text('Ore veins empty: build a mine at another vein', 'bad'))
          : usesMeadow(b.type) && b.meadow === 0
            ? rich(text('No free meadow in reach: stands still', 'bad'))
            : b.starved
              ? rich(text(`Waiting for ${missing.join(' and ') || 'ingredients'}`, 'bad'))
              : rich(text('Working', 'good'));
  const hasInputs = Object.keys(recipe.inputs).length > 0;
  const rows: Row[] = [
    row('Produces', hasInputs ? [...goodsParts(recipe.inputs), text(' → ')] : [], recipe.amount > 1 ? bold(String(recipe.amount)) : null, good(recipe.output), ` / ${productionMs(b.type, b.level) / 1000} s`),
    { label: 'Status', value: status },
  ];
  if (b.type === 'mine') {
    rows.splice(1, 0, row('Ore in reach', `${ironInReach(world, b.x, b.y)} `, good('iron'), ' left in its veins'));
    // Deep mining (#61): what digging deeper costs here, once the veins are empty.
    const offer = owner.research.includes('deepMining') ? deepMiningOffer(world, owner, b) : undefined;
    if (offer && 'cost' in offer) rows.push(row('Dig deeper', `${offer.cost} `, good('money'), `, ${ordinal(offer.digs + 1)} time at this vein`));
  }
  if (usesMeadow(b.type) && b.meadow !== undefined) {
    const full = meadowFullFor(owner.research);
    const speed = Math.round(meadowFactor(b.meadow, full) * 100);
    rows.splice(1, 0, row('Meadow in reach', `${b.meadow} cells (${full} for full speed): `, text(`${speed} % speed`, speed < 100 ? 'bad' : 'good')));
  }
  if (hasInputs) rows.push(row('Priority', b.priority ? text('First for its ingredients', 'good') : 'Takes turns with the others'));
  return rows;
}

/** ui.ts renderPanel. The `panelHeld` guard of the browser is not needed: SwiftUI keeps buttons in place. */
export function panelView(c: ClientCore, now: number): PanelView | null {
  const { world } = c;
  const b = c.selected();
  const owner = b && world.players.find((p) => p.id === b.owner);
  const me = c.me();
  if (!b || !owner || !me) return null;
  const capacity = storageCapacity(world, me.id);
  const mine = me.id === owner.id;
  const upkeep = upkeepFor(owner.research, b.type, b.level);
  const upkeepRow: Row[] = upkeep
    ? [row('Upkeep', `${formatAmount(upkeep)} `, good('money'), ` / min${isProducer(b) && b.paused ? ' (none while paused)' : ''}`)]
    : [];
  const actions: Button[] = [];
  if (mine) {
    const lock = upgradeLock(me, b);
    const cost = costFor(b.type, b.level + 1);
    // Keep the button in place when it cannot be used, so a fast extra tap does not land on Demolish.
    actions.push(
      b.level >= maxLevel(b.type)
        ? makeButton('panel.upgrade', 'Max level reached', false, 'action')
        : lock
          ? makeButton('panel.upgrade', `🔒 ${lock}`, false, 'action')
          : makeButton('panel.upgrade', rich('Upgrade ', costParts(cost, me.stock)), canAfford(cost, me.stock), 'action'),
    );
    // Full reputation with the village (#24): its master builder upgrades once for free.
    if (me.masterBuilder === 'ready' && !lock && b.level < maxLevel(b.type)) {
      actions.push(makeButton('panel.upgradeFree', rich('Upgrade free ', text('master builder', 'muted')), true, 'primaryAction'));
    }
    if (isProducer(b)) actions.push(makeButton('panel.toggle', rich(b.paused ? 'Resume' : 'Pause', ' ', key('P')), true, 'action'));
    if (b.type === 'woodcutter') {
      actions.push(makeButton('panel.fullCut', b.fullCut ? 'Switch to sustainable' : 'Switch to full cut', true, 'action'));
      actions.push(makeButton('panel.plant', rich('Plant trees ', good('wood'), '1'), !b.plantingMs, 'primaryAction'));
      if (me.research.includes('replanting')) {
        actions.push(makeButton('panel.autoPlant', b.autoPlant ? 'Stop replanting by itself' : 'Replant by itself', true, 'action'));
      }
    }
    const offer = b.type === 'mine' && me.research.includes('deepMining') ? deepMiningOffer(world, me, b) : undefined;
    if (offer && 'cost' in offer) {
      actions.push(makeButton('panel.digDeeper', rich('Dig deeper ', costParts({ money: offer.cost }, me.stock)), me.stock.money >= offer.cost, 'primaryAction'));
    }
    if (isProducer(b) && Object.keys(RECIPES[b.type].inputs).length) {
      actions.push(makeButton('panel.priority', b.priority ? 'Remove priority' : 'Give priority', true, 'action'));
    }
    if (b.type === 'library') actions.push(makeButton('panel.research', rich('Research book ', key('R')), true, 'primaryAction'));
    else if (b.type === 'harbor' || b.type === 'caravan') actions.push(makeButton('panel.market', rich('Market ', key('M')), true, 'primaryAction'));
    else if (b.type === 'warehouse') actions.push(makeButton('panel.reserves', 'Reserves per good', true, 'action'));
    actions.push(makeButton('panel.demolish', now < c.demolishArmedUntil ? 'Tap again to demolish' : 'Demolish', true, 'danger'));
  }
  return {
    title: `${BUILDING_NAMES[b.type]} · Level ${b.level}/${maxLevel(b.type)}`,
    type: b.type,
    level: b.level,
    help: makeButton('panel.help', `${BUILDING_NAMES[b.type]} in the encyclopedia`),
    owner: { name: owner.name, color: owner.color, you: mine, label: `${owner.name}${mine ? ' (you)' : ''}` },
    rows: [...describe(c, world, b, capacity, owner), ...upkeepRow],
    actions,
  };
}
