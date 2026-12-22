import {
  BASIC_RESOURCES,
  BOTH_FOODS_MULTIPLIER,
  BUILDING_TYPES,
  HARBOR_LEVELS,
  FOOD_PER_RESIDENT,
  HOUSE_INTERVAL_MS,
  HOUSE_RESIDENTS_PER_LEVEL,
  CARAVAN_LEVELS,
  LIBRARY_RESIDENTS,
  HOUSE_NEEDS,
  CHAPEL_RADIUS,
  MARKET_RADIUS,
  ironInReach,
  houseTax,
  SLOW_GATHER_MS,
  MEADOW_FULL,
  meadowFactor,
  usesMeadow,
  SUSTAINABLE_WOOD_LEFT,
  RECIPES,
  REQUIRED_NEIGHBOR,
  TRADE_GOODS,
  WAREHOUSE_CAPACITY_PER_LEVEL,
  RESOURCES,
  costFor,
  houseCapacity,
  isProducer,
  reachableWood,
  regrowingCells,
  deepMiningOffer,
  FORESTRY_FACTOR,
  tradesIn,
  levelLimit,
  levelLimitFor,
  experience,
  maxLevel,
  productionMs,
  upgradeLock,
  warehouseCapacity,
  type Building,
  type BuildingType,
  type Cost,
  type Economy,
  type GameSettings,
  type Player,
  type ProducerType,
  type Resource,
  type Stock,
  type TradeRoute,
  type Trader,
  type World,
  TECHS,
  BUILDING_TEXT,
  upkeepPerMinute,
  meadowFullFor,
  upkeepFor,
  reachOf,
  TECH_NAMES,
} from '../../shared/src/index.ts';
import { BUILDING_NAMES, PEOPLE_ICON, RESOURCE_ICONS, RESOURCE_NAMES } from './art.ts';

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
/**
 * A finger is the main input: no hover, no keyboard. A coarse pointer, or a touch screen
 * without a fine pointer (some browsers report neither); a laptop with a touch screen
 * keeps its keyboard hints. Sets html.touch for the CSS (.key-hint, .for-touch).
 */
export const TOUCH =
  matchMedia('(pointer: coarse)').matches || (navigator.maxTouchPoints > 0 && !matchMedia('(pointer: fine)').matches);
document.documentElement.classList.toggle('touch', TOUCH);

export const escapeHtml = (s: string) =>
  s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);

/** Replaces an element's HTML only when it changed, so hovered or clicked elements survive updates. */
export function setHtml(el: Element, html: string): void {
  const node = el as HTMLElement;
  if (node.dataset.html === html) return;
  node.innerHTML = html;
  node.dataset.html = html;
}

export const formatAmount = (n: number) => (Number.isInteger(n) ? String(n) : n.toFixed(1));

export function costHtml(cost: Cost, stock?: Stock): string {
  return (Object.entries(cost) as [Resource, number][])
    .map(([r, n]) => {
      const short = stock && stock[r] < n ? ' class="short"' : '';
      return `<span${short} title="${RESOURCE_NAMES[r]}">${RESOURCE_ICONS[r]}${n}</span>`;
    })
    .join('');
}

export const canAfford = (cost: Cost, stock: Stock) => (Object.entries(cost) as [Resource, number][]).every(([r, n]) => stock[r] >= n);

/** The goods a player sees: the basic ones, and the others once owned or within reach (research, trade). */
/**
 * Goods worth showing: the basic ones, what the player has in store and what their buildings
 * make (`made`). A good appears once you have it or make it (#32).
 */
export function visibleGoods(player: Player, made: ReadonlySet<Resource> = new Set()): Resource[] {
  return RESOURCES.filter((r) => BASIC_RESOURCES.includes(r) || player.stock[r] > 0 || made.has(r));
}

/** The top bar's groups; on a phone each folds into one chip that opens on a tap. */
export const GOOD_GROUPS: { id: string; name: string; goods: readonly Resource[] }[] = [
  { id: 'food', name: 'Food', goods: ['fish', 'bread'] },
  { id: 'materials', name: 'Building materials', goods: ['wood', 'stone', 'boards', 'iron', 'nails', 'paper', 'tiles', 'glass', 'windows'] },
  { id: 'luxury', name: 'Luxury goods', goods: ['cider', 'wool', 'cloth', 'furniture', 'books'] },
];

/** Groups opened on a phone; kept across the top bar's redraws. */
const openGroups = new Set<string>();

/** Opens and closes the top bar's groups on a phone (one listener, the chips are redrawn). */
export function bindGoodGroups(): void {
  $('resources').addEventListener('click', (e) => {
    const head = (e.target as Element).closest<HTMLElement>('[data-group-toggle]');
    if (!head) return;
    const id = head.dataset.groupToggle!;
    if (!openGroups.delete(id)) openGroups.add(id);
    head.parentElement?.classList.toggle('open', openGroups.has(id));
    head.setAttribute('aria-expanded', String(openGroups.has(id)));
  });
}

const isProducerType = (type: BuildingType): type is ProducerType => Object.hasOwn(RECIPES, type);

/** Resources with storage limits, money towards the gold goal and residents towards the people goal. */
export function renderTopBar(
  me: Player,
  players: Player[],
  capacity: number,
  peopleOf: (playerId: string) => number,
  settings: GameSettings,
  made: ReadonlySet<Resource>,
): void {
  const people = peopleOf(me.id);
  setHtml(
    $('me'),
    `<button type="button" class="player" data-player="${me.id}" title="Your statistics"><span class="dot" style="background:${me.color}"></span>${escapeHtml(me.name)}</button>`,
  );
  const shown = new Set(visibleGoods(me, made));
  const chip = (r: Resource) => {
    const n = me.stock[r];
    if (r === 'money') {
      const goal = settings.goldGoal ? `<span class="cap">/ ${settings.goldGoal / 1000}k</span>` : '';
      const title = settings.goldGoal ? `Money (victory at ${settings.goldGoal.toLocaleString('en-US')})` : 'Money';
      return `<div class="res" title="${title}">${RESOURCE_ICONS[r]}<b>${formatAmount(Math.floor(n * 10) / 10)}</b>${goal}</div>`;
    }
    const full = n >= capacity ? ' full' : '';
    return `<div class="res${full}" title="${RESOURCE_NAMES[r]}">${RESOURCE_ICONS[r]}<b>${n}</b><span class="cap">/ ${capacity}</span></div>`;
  };
  const groups = GOOD_GROUPS.map((g) => {
    const goods = g.goods.filter((r) => shown.has(r));
    if (!goods.length) return '';
    const full = goods.some((r) => me.stock[r] >= capacity) ? ' full' : '';
    const head = `<button type="button" class="res res-head${full}" data-group-toggle="${g.id}" title="${g.name}" aria-expanded="${openGroups.has(g.id)}">${RESOURCE_ICONS[goods[0]!]}<b>${goods.length}</b><span class="cap">${g.name.split(' ')[0]}</span></button>`;
    return `<div class="res-group${openGroups.has(g.id) ? ' open' : ''}" data-group="${g.id}">${head}${goods.map(chip).join('')}</div>`;
  }).join('');
  const resources = chip('money') + groups;
  const peopleGoal = settings.peopleGoal ? `<span class="cap">/ ${settings.peopleGoal}</span>` : '';
  const peopleTitle = settings.peopleGoal ? `Residents (victory at ${settings.peopleGoal})` : 'Residents';
  setHtml($('resources'), `${resources}<div class="res" title="${peopleTitle}">${PEOPLE_ICON}<b>${people}</b>${peopleGoal}</div>`);
  const others = players
    .filter((p) => p.id !== me.id)
    .map(
      (p) =>
        `<button type="button" class="player" data-player="${p.id}" title="${escapeHtml(p.name)}: ${peopleOf(p.id)} residents. Click for statistics"><i class="dot" style="background:${p.color}"></i>${escapeHtml(p.name)} ${PEOPLE_ICON}${peopleOf(p.id)}</button>`,
    )
    .join('');
  setHtml($('players'), others);
}

type Category = 'raw' | 'food' | 'living' | 'storage' | 'workshops' | 'town';

/** The build menu's categories, in the order of the bar. */
const CATEGORIES: { id: Category; name: string; types: BuildingType[]; about: string }[] = [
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
const needsOf = (type: BuildingType) => (type === 'harbor' ? 'On the shore' : NEEDS[REQUIRED_NEIGHBOR[type] ?? '']);

/** Building pictures as data URLs, made once by the scene (createBuildBar). */
let buildingIcons: Record<BuildingType, string> | undefined;
/** Why each building type cannot be built yet (research, residents), from the last updateBuildBar. */
let locks: Partial<Record<BuildingType, string>> = {};
let openCategory: Category | null = null;
/** The card under the mouse, whose details the menu shows; null shows the category. */
let hovered: BuildingType | null = null;

const iconImg = (type: BuildingType) => (buildingIcons ? `<img src="${buildingIcons[type]}" alt="" />` : '');
const perMinute = (type: ProducerType, level: number) => (60_000 / productionMs(type, level)) * RECIPES[type].amount;
const goods = (cost: Cost) =>
  (Object.entries(cost) as [Resource, number][]).map(([r, n]) => `${n > 1 ? `<b>${n}</b>` : ''}${RESOURCE_ICONS[r]}`).join('');

/** What a building turns into what, as a short chain of icons. */
function chainHtml(type: BuildingType): string {
  const arrow = '<i class="arrow">→</i>';
  if (type === 'house') {
    return `${RESOURCE_ICONS.fish}${RESOURCE_ICONS.bread}${arrow}${iconImg('house')}${arrow}${RESOURCE_ICONS.money}`;
  }
  if (type === 'warehouse') return `${iconImg('warehouse')}${arrow}<b>+${WAREHOUSE_CAPACITY_PER_LEVEL}</b> storage per level`;
  if (type === 'library') return `${PEOPLE_ICON}<b>${LIBRARY_RESIDENTS}</b>${arrow}${iconImg('library')}${arrow}research`;
  if (type === 'harbor' || type === 'caravan') {
    return `${RESOURCE_ICONS.wood}${RESOURCE_ICONS.fish}${iconImg(type)}<i class="arrow">⇄</i>${RESOURCE_ICONS.money}`;
  }
  if (type === 'market') return `${iconImg('market')}${arrow}${iconImg('house')} citizens`;
  if (type === 'chapel') return `${iconImg('chapel')}${arrow}${iconImg('house')} level 4`;
  const recipe = RECIPES[type];
  const r = recipe.output;
  const inputs = Object.keys(recipe.inputs).length ? `${goods(recipe.inputs)}${arrow}` : '';
  const eaten = r === 'fish' || r === 'bread' ? `${arrow}${iconImg('house')}` : '';
  return `${inputs}${iconImg(type)}${arrow}${RESOURCE_ICONS[r]}<b>${formatAmount(perMinute(type, 1))}/min</b>${eaten}`;
}

/** One line under a card: what it yields at level 1. */
function yieldHtml(type: BuildingType): string {
  if (type === 'house') return `${PEOPLE_ICON}up to ${houseCapacity(1)}`;
  if (type === 'warehouse') return `+${WAREHOUSE_CAPACITY_PER_LEVEL} storage`;
  if (type === 'library') return 'Research';
  if (type === 'harbor' || type === 'caravan') return 'Trade';
  if (type === 'market' || type === 'chapel') return 'Service';
  return `${RESOURCE_ICONS[RECIPES[type].output]}${formatAmount(perMinute(type, 1))}/min`;
}

/** What a house of this level wants on top of food (HOUSE_NEEDS), or '' below level 3. */
export function needsText(level: number): string {
  const parts: string[] = [];
  for (let l = 3; l <= level; l++) {
    const need = HOUSE_NEEDS[l];
    if (!need) continue;
    if (need.bothFoods) parts.push('fish and bread');
    if (need.market) parts.push('a market in reach');
    if (need.chapel) parts.push('a chapel in reach');
    for (const r of Object.keys(need.goods) as Resource[]) parts.push(`${RESOURCE_ICONS[r]} ${RESOURCE_NAMES[r].toLowerCase()}`);
  }
  return parts.join(', ');
}

function infoHtml(category: (typeof CATEGORIES)[number]): string {
  if (!hovered) return `<p class="about">${category.about}</p>`;
  const type = hovered;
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
  const lock = locks[type] ? `<p class="lock">🔒 ${locks[type]}</p>` : '';
  return `<h4>${BUILDING_NAMES[type]}</h4>
    <div class="chain">${chainHtml(type)}</div>
    <p>${BUILDING_TEXT[type]} ${upgrade}</p>
    <p class="needs">${place}${needs && type !== 'harbor' ? ` · ${needs}` : ''}</p>${lock}`;
}

function renderBuildMenu(): void {
  const menu = $('buildmenu');
  const category = CATEGORIES.find((c) => c.id === openCategory);
  menu.hidden = !category;
  if (!category) return;
  setHtml(
    menu.querySelector('.build-cards')!,
    category.types
      .map((type) => {
        const key = category.types.indexOf(type) + 1;
        const needs = needsOf(type);
        const keyHint = key <= 9 ? `<span class="key">${key}</span>` : '';
        return `
        <button class="card-btn" data-type="${type}" title="${BUILDING_NAMES[type]}${key <= 9 ? ` (key ${key})` : ''}">
          ${keyHint}
          <span class="count" title="Built / allowed"></span>
          ${iconImg(type)}
          <div class="name">${BUILDING_NAMES[type]}</div>
          <div class="cost"></div>
          <div class="yield">${yieldHtml(type)}</div>
          <div class="needs" data-needs="${needs ?? ''}"></div>
        </button>`;
      })
      .join(''),
  );
  setHtml(menu.querySelector('.build-title')!, category.name);
  setHtml(menu.querySelector('.build-info')!, infoHtml(category));
}

export function closeBuildMenu(): void {
  openCategory = null;
  hovered = null;
  renderBuildMenu();
  for (const tab of $('buildbar').querySelectorAll('.build-tab')) tab.classList.remove('open');
}

export const isBuildMenuOpen = () => openCategory !== null;

let callbacks: { onPick: (type: BuildingType) => void; onOpen: () => void; onLocked: (reason: string) => void } | undefined;

/** Opens a category above the bar, or closes it when it is the open one. */
function toggleCategory(category: Category): void {
  const wasOpen = openCategory === category;
  closeBuildMenu();
  if (wasOpen) return;
  if (!isBuildBarOpen()) setBuildBarOpen(true);
  openCategory = category;
  $('buildbar').querySelector(`[data-cat="${category}"]`)?.classList.add('open');
  renderBuildMenu();
  callbacks?.onOpen();
}

/** Starts placing a building from the open menu, unless it is still locked. */
function pick(type: BuildingType): void {
  const lock = locks[type];
  if (lock) return callbacks?.onLocked(lock);
  closeBuildMenu();
  callbacks?.onPick(type);
}

/**
 * Number keys, like in Anno: without an open category, 1–6 open the categories of the bar in
 * order; with one open, they pick its buildings in order (1 then 1 = woodcutter). Returns
 * false when the number means nothing here.
 */
export function buildKey(n: number): boolean {
  const category = CATEGORIES.find((c) => c.id === openCategory);
  if (category) {
    const type = category.types[n - 1];
    if (!type) return false;
    pick(type);
    return true;
  }
  const next = CATEGORIES[n - 1];
  if (!next) return false;
  toggleCategory(next.id);
  return true;
}

const BAR_KEY = 'plebus.buildbar';
const HAMMER = `<svg class="when-closed" viewBox="0 0 24 24"><g transform="rotate(45 12 12)" fill="currentColor"><rect x="5.5" y="2.5" width="13" height="5.5" rx="1.2"/><rect x="10.6" y="7.5" width="2.8" height="14" rx="1.4" opacity=".8"/></g></svg>`;
const CHEVRON = `<svg class="when-open" viewBox="0 0 24 24"><path d="M6 9l6 6 6-6" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/></svg>`;

export const isBuildBarOpen = () => !$('buildbar').classList.contains('collapsed');

/** Shows the category tabs, or folds the bar down to its build button (like in Anno). */
export function setBuildBarOpen(open: boolean): void {
  const bar = $('buildbar');
  bar.classList.toggle('collapsed', !open);
  const toggle = bar.querySelector<HTMLElement>('.build-toggle');
  if (toggle) {
    toggle.setAttribute('aria-expanded', String(open));
    toggle.title = open ? 'Hide the build bar (B)' : 'Build (B)';
  }
  if (!open) closeBuildMenu();
  try {
    localStorage.setItem(BAR_KEY, open ? 'open' : 'closed');
  } catch {
    // Without storage the bar just opens again next time.
  }
}

/**
 * Builds the category bar once; updateBuildBar keeps it current. A category opens its
 * buildings above the bar (onOpen); picking one starts placing it and closes the menu.
 */
export function createBuildBar(
  icons: Record<BuildingType, string>,
  onPick: (type: BuildingType) => void,
  onOpen: () => void,
  onLocked: (reason: string) => void,
): void {
  buildingIcons = icons;
  callbacks = { onPick, onOpen, onLocked };
  const bar = $('buildbar');
  bar.innerHTML =
    `<button class="build-toggle" type="button" aria-label="Build bar" aria-expanded="true">${HAMMER}${CHEVRON}</button>` +
    CATEGORIES.map(
      (c, i) => `
      <button class="build-tab" data-cat="${c.id}" title="${c.name} (key ${i + 1})">
        <span class="key">${i + 1}</span>
        <img src="${icons[c.types[0]!]}" alt="" />
        <span>${c.name}</span>
      </button>`,
    ).join('');
  let stored: string | null = null;
  try {
    stored = localStorage.getItem(BAR_KEY);
  } catch {
    // Private mode or blocked storage: start open.
  }
  setBuildBarOpen(stored !== 'closed');
  bar.addEventListener('click', (e) => {
    if ((e.target as HTMLElement).closest('.build-toggle')) return setBuildBarOpen(!isBuildBarOpen());
    const tab = (e.target as HTMLElement).closest<HTMLElement>('[data-cat]');
    if (!tab) return;
    toggleCategory(tab.dataset.cat as Category);
  });
  const menu = $('buildmenu');
  menu.addEventListener('click', (e) => {
    const btn = (e.target as HTMLElement).closest<HTMLElement>('[data-type]');
    if (!btn) return;
    pick(btn.dataset.type as BuildingType);
  });
  // With a mouse, the card under it shows its details; touch shows the category text.
  menu.addEventListener('pointerover', (e) => {
    if (e.pointerType !== 'mouse') return;
    const type = ((e.target as HTMLElement).closest<HTMLElement>('[data-type]')?.dataset.type as BuildingType) ?? null;
    if (type === hovered) return;
    hovered = type;
    renderBuildMenu();
  });
  menu.addEventListener('pointerleave', () => {
    if (hovered === null) return;
    hovered = null;
    renderBuildMenu();
  });
}

export function updateBuildBar(
  stock: Stock,
  placing: BuildingType | null,
  lockOf: (type: BuildingType) => string | undefined,
  countOf: (type: BuildingType) => string = () => '',
): void {
  const previous = JSON.stringify(locks);
  locks = Object.fromEntries(BUILDING_TYPES.map((t) => [t, lockOf(t)]).filter(([, lock]) => lock));
  if (JSON.stringify(locks) !== previous && openCategory) renderBuildMenu();
  for (const btn of $('buildmenu').querySelectorAll<HTMLElement>('[data-type]')) {
    const type = btn.dataset.type as BuildingType;
    const cost = costFor(type, 1);
    const lock = locks[type];
    btn.classList.toggle('active', type === placing);
    btn.classList.toggle('locked', lock !== undefined);
    btn.classList.toggle('poor', !lock && !canAfford(cost, stock));
    setHtml(btn.querySelector('.cost')!, costHtml(cost, stock));
    setHtml(btn.querySelector('.count')!, countOf(type));
    const needs = btn.querySelector<HTMLElement>('.needs')!;
    setHtml(needs, lock ? `🔒 ${lock}` : (needs.dataset.needs ?? ''));
    needs.classList.toggle('lock', lock !== undefined);
  }
  // The tab of the building being placed shows that building.
  for (const tab of $('buildbar').querySelectorAll<HTMLElement>('[data-cat]')) {
    const category = CATEGORIES.find((c) => c.id === tab.dataset.cat)!;
    const active = placing !== null && category.types.includes(placing);
    tab.classList.toggle('active', active);
    const img = tab.querySelector('img')!;
    const src = buildingIcons?.[active && placing ? placing : category.types[0]!];
    if (src && img.getAttribute('src') !== src) img.setAttribute('src', src);
  }
  const pill = $('placing');
  pill.hidden = placing === null;
  if (placing) {
    const cost = costFor(placing, 1);
    setHtml(
      pill.querySelector('.placing-what')!,
      `${iconImg(placing)}<span>Placing <b>${BUILDING_NAMES[placing]}</b></span><span class="cost">${costHtml(cost, stock)}</span>`,
    );
  }
}

export type PanelAction =
  | 'upgrade'
  | 'toggle'
  | 'demolish'
  | 'research'
  | 'market'
  | 'priority'
  | 'fullCut'
  | 'autoPlant'
  | 'digDeeper'
  | 'upgradeFree'
  | 'plant'
  | 'reserves'
  | 'help';

/** 1st, 2nd, 3rd, 4th … 11th, 12th, 13th, 21st … */
export function ordinal(n: number): string {
  const teen = n % 100 >= 11 && n % 100 <= 13;
  const suffix = teen ? 'th' : ({ 1: 'st', 2: 'nd', 3: 'rd' } as Record<number, string>)[n % 10] ?? 'th';
  return `${n}${suffix}`;
}

const seconds = (ms: number) => `${Math.max(0, Math.ceil(ms / 1000))}`;
const UNPAID = '<span class="status-bad">Unpaid: no money for its upkeep</span>';

function describe(world: World, b: Building, capacity: number, owner: Player): [string, string][] {
  if (b.type === 'market') return [['Serves', `Houses from level 3 within ${reachOf('market', owner.research)} cells`]];
  if (b.type === 'chapel') return [['Serves', `Houses from level 4 within ${reachOf('chapel', owner.research)} cells`]];
  if (b.type === 'library') {
    return [
      ['Building levels', `up to ${levelLimit(owner.libraryLevel)}${levelLimitFor('sawmill', owner.libraryLevel) < levelLimit(owner.libraryLevel) ? `, researched ones up to ${levelLimitFor('sawmill', owner.libraryLevel)}` : ''}`],
      ['Research', `${owner.research.length} of ${Object.keys(TECHS).length} done`],
    ];
  }
  if (b.type === 'harbor' || b.type === 'caravan') {
    // Every trade post has its own trader (#52).
    const route = b.type;
    const trader = owner.traders[route];
    const goodsHere = (Object.keys(TRADE_GOODS) as Resource[])
      .filter((r) => tradesIn(route, b.level, r))
      .map((r) => RESOURCE_ICONS[r])
      .join('');
    const budget = (route === 'harbor' ? HARBOR_LEVELS : CARAVAN_LEVELS)[b.level]!.budget;
    const status = !trader
      ? 'Not yet'
      : trader.docked
        ? `<span class="status-good">Here</span>, leaves in <span data-k="trader-${route}"></span> s`
        : `Arrives in <span data-k="trader-${route}"></span> s`;
    return [
      ['Trader', status],
      ['Budget', trader?.docked ? `${trader.budget} ${RESOURCE_ICONS.money} left` : `${budget} ${RESOURCE_ICONS.money} per visit`],
      ['Trades', `<span class="goods">${goodsHere}</span>`],
    ];
  }
  if (b.type === 'woodcutter') {
    // Thinned to the limit, the cells still show trees: the woodcutter waits for them to grow back.
    const regrowing = regrowingCells(world, b);
    const regrowth = regrowing * (owner.research.includes('forestry') ? FORESTRY_FACTOR : 1);
    const status = b.paused
      ? 'Paused'
      : b.unpaid
        ? UNPAID
        : b.plantingMs
        ? `<span class="status-good">Planting trees, ${Math.ceil(b.plantingMs / 1000)} s</span>`
        : b.blocked
          ? '<span class="status-bad">Storage full</span>'
          : b.slow && regrowing
            ? b.fullCut
              ? 'Forest felled: waits for it to grow back'
              : `Forest thinned to ${SUSTAINABLE_WOOD_LEFT} ${RESOURCE_ICONS.wood} per cell: fells what grows back`
            : b.slow
              ? '<span class="status-bad">No forest in reach: gathers slowly</span>'
              : '<span class="status-good">Felling</span>';
    const per = b.slow ? SLOW_GATHER_MS : productionMs('woodcutter', b.level);
    return [
      [
        'Produces',
        b.slow && regrowing
          ? `about ${Math.min(regrowth, 60_000 / productionMs('woodcutter', b.level))} <span class="goods">${RESOURCE_ICONS.wood}</span> / min`
          : `<span class="goods">${RESOURCE_ICONS.wood}</span> / ${per / 1000} s`,
      ],
      ['Forest in reach', `${reachableWood(world, b)} ${RESOURCE_ICONS.wood} to fell`],
      ...(regrowing ? [['Grows back', `${regrowing} cells, +${regrowth} ${RESOURCE_ICONS.wood} / min`] as [string, string]] : []),
      ['Mode', b.fullCut ? 'Full cut: fells cells bare' : `Sustainable: leaves ${SUSTAINABLE_WOOD_LEFT} wood per cell`],
      ...(owner.research.includes('replanting') ? [['Replanting', b.autoPlant ? 'Automatic: plants every bare clearing at once' : 'By hand'] as [string, string]] : []),
      ['Status', status],
    ];
  }
  if (b.type === 'warehouse') {
    return [
      ['Adds storage', `+${warehouseCapacity(b.level)}`],
      ['Your storage', `${capacity} each`],
    ];
  }
  if (b.type === 'house') {
    const meal = {
      none: 'Not yet',
      hungry: '<span class="status-bad">Hungry: no money</span>',
      'one-kind': `<span class="status-good">${houseTax(b.needsMet ?? 1, false)} money each</span>`,
      'both-kinds': `<span class="status-good">${houseTax(b.needsMet ?? 2, true)} money each</span>`,
    }[b.lastMeal];
    const needs = needsText(b.level);
    const lacking = b.missing?.map((m) => (m in RESOURCE_NAMES ? RESOURCE_NAMES[m as Resource].toLowerCase() : m === 'market' || m === 'chapel' ? `a ${m} in reach` : m));
    return [
      ['Residents', `${b.residents} / ${houseCapacity(b.level)}`],
      ['Eats', `${FOOD_PER_RESIDENT} fish or bread each`],
      ...(needs ? [['Needs', needs] as [string, string]] : []),
      ['Next meal', `in <span data-k="countdown"></span> s`],
      ['Last meal', meal],
      ...(lacking?.length ? [['Not growing', `<span class="status-bad">Lacks ${lacking.join(', ')}</span>`] as [string, string]] : []),
    ];
  }
  const recipe = RECIPES[b.type];
  const missing = (Object.entries(recipe.inputs) as [Resource, number][])
    .filter(([r, n]) => owner.stock[r] < n)
    .map(([r]) => RESOURCE_NAMES[r].toLowerCase());
  const status = b.paused
    ? 'Paused'
    : b.unpaid
      ? UNPAID
      : b.blocked
      ? '<span class="status-bad">Storage full</span>'
      : b.noOre
      ? owner.research.includes('deepMining')
        ? '<span class="status-bad">Ore veins empty: dig deeper or build a mine at another vein</span>'
        : `<span class="status-bad">Ore veins empty: research ${TECH_NAMES.deepMining} to dig deeper, or build a mine at another vein</span>`
      : usesMeadow(b.type) && b.meadow === 0
      ? '<span class="status-bad">No free meadow in reach: stands still</span>'
      : b.starved
        ? `<span class="status-bad">Waiting for ${missing.join(' and ') || 'ingredients'}</span>`
        : '<span class="status-good">Working</span>';
  const inputs = Object.keys(recipe.inputs).length ? `${goods(recipe.inputs)} → ` : '';
  const rows: [string, string][] = [
    ['Produces', `<span class="goods">${inputs}${recipe.amount > 1 ? `<b>${recipe.amount}</b>` : ''}${RESOURCE_ICONS[recipe.output]}</span> / ${productionMs(b.type, b.level) / 1000} s`],
    ['Status', status],
  ];
  if (b.type === 'mine') {
    rows.splice(1, 0, ['Ore in reach', `${ironInReach(world, b.x, b.y)} ${RESOURCE_ICONS.iron} left in its veins`]);
    // Deep mining (#61): what digging deeper costs here, once the veins are empty.
    const offer = owner.research.includes('deepMining') ? deepMiningOffer(world, owner, b) : undefined;
    if (offer && 'cost' in offer) rows.push(['Dig deeper', `${offer.cost} ${RESOURCE_ICONS.money}, ${ordinal(offer.digs + 1)} time at this vein`]);
  }
  if (usesMeadow(b.type) && b.meadow !== undefined) {
    const full = meadowFullFor(owner.research);
    const speed = Math.round(meadowFactor(b.meadow, full) * 100);
    rows.splice(1, 0, [
      'Meadow in reach',
      `${b.meadow} cells (${full} for full speed): <span class="${speed < 100 ? 'status-bad' : 'status-good'}">${speed} % speed</span>`,
    ]);
  }
  if (inputs) rows.push(['Priority', b.priority ? '<span class="status-good">First for its ingredients</span>' : 'Takes turns with the others']);
  return rows;
}

export function renderPanel(
  world: World,
  b: Building | undefined,
  owner: Player | undefined,
  me: Player | undefined,
  capacity: number,
  confirmDemolish: boolean,
): void {
  const panel = $('panel');
  if (!b || !owner) {
    panel.hidden = true;
    setHtml(panel, '');
    return;
  }
  panel.hidden = false;
  const mine = me?.id === owner.id;
  const upkeep = upkeepFor(owner.research, b.type, b.level);
  const upkeepRow: [string, string][] = upkeep
    ? [['Upkeep', `${formatAmount(upkeep)} ${RESOURCE_ICONS.money} / min${isProducer(b) && b.paused ? ' (none while paused)' : ''}`]]
    : [];
  // Experience (#113): a producer works a while at its level before it may go up.
  const xp = experience(b);
  const xpRow: [string, string][] =
    isProducer(b) && b.level < maxLevel(b.type)
      ? [['Experience', xp < 1
          ? `<span class="xp-bar" title="Work at this level before the next upgrade"><i style="width:${Math.floor(xp * 100)}%"></i></span> ${Math.floor(xp * 100)} %`
          : '<span class="status-good">✓ Ready for the next level</span>']]
      : [];
  const rows = [...describe(world, b, capacity, owner), ...xpRow, ...upkeepRow]
    .map(([k, v]) => `<dt>${k}</dt><dd>${v}</dd>`)
    .join('');
  let actions = '';
  if (mine && me) {
    const lock = upgradeLock(world, me, b);
    const cost = costFor(b.type, b.level + 1);
    // Keep the button in place when it cannot be used, so a fast extra click does not land on Demolish.
    const upgrade =
      b.level >= maxLevel(b.type)
        ? `<button class="action" data-action="upgrade" disabled>Max level reached</button>`
        : lock
          ? `<button class="action" data-action="upgrade" disabled>🔒 ${lock}</button>`
          : `<button class="action" data-action="upgrade" ${canAfford(cost, me.stock) ? '' : 'disabled'}>
             Upgrade <span class="cost">${costHtml(cost, me.stock)}</span></button>`;
    // Full reputation with the village (#24): its master builder upgrades once for free.
    const free =
      me.masterBuilder === 'ready' && !lock && b.level < maxLevel(b.type)
        ? `<button class="action primary-action" data-action="upgradeFree">Upgrade free <span class="cost">master builder</span></button>`
        : '';
    const pause = isProducer(b)
      ? `<button class="action" data-action="toggle">${b.paused ? 'Resume' : 'Pause'} <span class="cost key-hint">P</span></button>`
      : '';
    const woodcutter =
      b.type === 'woodcutter'
        ? `<button class="action" data-action="fullCut">${b.fullCut ? 'Switch to sustainable' : 'Switch to full cut'}</button>
           <button class="action primary-action" data-action="plant" ${b.plantingMs ? 'disabled' : ''}>Plant trees <span class="cost">${RESOURCE_ICONS.wood}1</span></button>${
             me.research.includes('replanting')
               ? `<button class="action" data-action="autoPlant">${b.autoPlant ? 'Stop replanting by itself' : 'Replant by itself'}</button>`
               : ''
           }`
        : '';
    const offer = b.type === 'mine' && me.research.includes('deepMining') ? deepMiningOffer(world, me, b) : undefined;
    const dig =
      offer && 'cost' in offer
        ? `<button class="action primary-action" data-action="digDeeper" ${me.stock.money >= offer.cost ? '' : 'disabled'}>Dig deeper <span class="cost">${costHtml({ money: offer.cost }, me.stock)}</span></button>`
        : '';
    const workshop =
      isProducer(b) && Object.keys(RECIPES[b.type].inputs).length
        ? `<button class="action" data-action="priority">${b.priority ? 'Remove priority' : 'Give priority'}</button>`
        : '';
    const extra =
      pause +
      woodcutter +
      dig +
      workshop +
      (b.type === 'library'
        ? `<button class="action primary-action" data-action="research">Research book <span class="cost key-hint">R</span></button>`
        : b.type === 'harbor' || b.type === 'caravan'
          ? `<button class="action primary-action" data-action="market">Market <span class="cost key-hint">M</span></button>`
          : b.type === 'warehouse'
            ? `<button class="action" data-action="reserves">Reserves per good</button>`
            : '');
    actions = `<div class="actions">${upgrade}${free}${extra}<button class="action danger" data-action="demolish">${confirmDemolish ? `${TOUCH ? 'Tap' : 'Click'} again to demolish` : 'Demolish'}</button></div>`;
  }
  const html = `
    <h2>${BUILDING_NAMES[b.type]} · Level ${b.level}/${maxLevel(b.type)}<button type="button" class="help-link" data-action="help" title="${BUILDING_NAMES[b.type]} in the encyclopedia" aria-label="${BUILDING_NAMES[b.type]} in the encyclopedia">?</button></h2>
    <div class="owner"><span class="dot" style="background:${owner.color}"></span>${escapeHtml(owner.name)}${mine ? ' (you)' : ''}</div>
    <dl>${rows}</dl>${actions}`;
  setHtml(panel, html);
}

/** Updates the per-frame parts of the panel and the market (house and trader countdowns). */
export function tickPanel(b: Building | undefined, traders: Partial<Record<TradeRoute, Trader>>, elapsedMs: number): void {
  const el = $('panel').querySelector('[data-k="countdown"]');
  if (el && b?.type === 'house') el.textContent = seconds(HOUSE_INTERVAL_MS - b.timerMs - elapsedMs);
  for (const [route, trader] of Object.entries(traders) as [TradeRoute, Trader][]) {
    for (const t of document.querySelectorAll(`[data-k="trader-${route}"]`)) t.textContent = seconds(trader.timerMs - elapsedMs);
  }
}

export function toast(message: string, kind: 'error' | 'info' = 'error'): void {
  const el = document.createElement('div');
  el.className = kind === 'info' ? 'toast info' : 'toast';
  el.textContent = message;
  $('toasts').append(el);
  setTimeout(() => el.remove(), 3000);
}

export function showTip(text: string | undefined, x: number, y: number): void {
  const tip = $('tip');
  tip.hidden = !text;
  if (!text) return;
  tip.textContent = text;
  tip.style.left = `${x}px`;
  tip.style.top = `${y}px`;
}

const rate = (n: number) => (n === 0 ? '–' : Number.isInteger(n) ? String(n) : n.toFixed(1));

/** The statistics view: a chip per player, then the chosen player's economy. */
export function renderStats(players: Player[], shown: Player, myId: string | undefined, economyOf: (id: string) => Economy): void {
  setHtml(
    $('stats-players'),
    players
      .map((p) => {
        const active = p.id === shown.id ? ' active' : '';
        const you = p.id === myId ? ' (you)' : '';
        return `<button type="button" class="chip${active}" data-player="${p.id}"><i class="dot" style="background:${p.color}"></i>${escapeHtml(p.name)}${you} ${PEOPLE_ICON}${economyOf(p.id).residents}</button>`;
      })
      .join(''),
  );

  const e = economyOf(shown.id);
  const shownGoods = RESOURCES.filter(
    (r) => BASIC_RESOURCES.includes(r) || shown.stock[r] > 0 || e.flows[r].produced > 0 || e.flows[r].consumed > 0,
  );
  const rows = shownGoods.map((r) => {
    const { produced, consumed } = e.flows[r];
    const net = produced - consumed;
    const stock = shown.stock[r];
    const full = r !== 'money' && stock >= e.capacity;
    const stockCell = r === 'money' ? formatAmount(Math.floor(stock * 10) / 10) : `${stock}<span class="cap">/${e.capacity}</span>`;
    const netClass = net > 0 ? 'status-good' : net < 0 ? 'status-bad' : '';
    return `<tr>
      <th scope="row">${RESOURCE_ICONS[r]}<span class="name">${RESOURCE_NAMES[r]}</span></th>
      <td class="${full ? 'status-bad' : ''}">${stockCell}</td>
      <td>${rate(produced)}</td>
      <td>${rate(consumed)}</td>
      <td class="${netClass}">${net > 0 ? '+' : ''}${rate(net)}</td>
    </tr>`;
  }).join('');

  const problems = [
    e.blocked ? `${e.blocked} waiting for storage` : '',
    e.starved ? `${e.starved} waiting for ingredients` : '',
    e.paused ? `${e.paused} paused` : '',
    e.hungry ? `${e.hungry} ${e.hungry === 1 ? 'house' : 'houses'} hungry` : '',
    e.unpaid ? `${e.unpaid} unpaid: no money for upkeep` : '',
  ].filter(Boolean);
  const status = problems.length
    ? problems.map((p) => `<span class="chip status-bad">${p}</span>`).join('')
    : '<span class="chip status-good">Everything runs</span>';

  const owned = BUILDING_TYPES.filter((t) => e.buildings[t].count > 0);
  const buildings = owned.length
    ? owned
        .map((t) => {
          const { count, levels } = e.buildings[t];
          const icon = buildingIcons ? `<img src="${buildingIcons[t]}" alt="" />` : '';
          const level = formatAmount(Math.round((levels / count) * 10) / 10);
          return `<div class="owned" title="${BUILDING_NAMES[t]}: ${count}, average level ${level}">${icon}<span><b>${count}×</b> ${BUILDING_NAMES[t]}</span><small>Ø level ${level}</small></div>`;
        })
        .join('')
    : '<p class="empty">No buildings yet.</p>';

  setHtml(
    $('stats-body'),
    `<div class="stats-status">${PEOPLE_ICON}<b>${e.residents}</b> residents ${status}</div>
     <table class="flows">
       <thead><tr><th></th><th>Stock</th><th>Made</th><th>Used</th><th>Net</th></tr></thead>
       <tbody>${rows}</tbody>
     </table>
     <h3>Buildings</h3>
     <div class="owned-list">${buildings}</div>`,
  );

  // Own reserves: a separate block, so typing in it survives the state updates of the table.
  const mine = shown.id === myId;
  const goodsKept = visibleGoods(shown).filter((r) => r !== 'money');
  setHtml(
    $('stats-reserves'),
    mine
      ? `<h3>Reserves</h3>
         <p class="hint">Auto-sell never sells below this. Workshops, planting, building and research may use everything; you can still sell by hand.</p>
         <div class="reserves">${goodsKept
           .map(
             (r) => `<label title="${RESOURCE_NAMES[r]}">${RESOURCE_ICONS[r]}<span>${RESOURCE_NAMES[r]}</span>
               <input type="number" inputmode="numeric" min="0" max="10000" data-reserve="${r}" value="${shown.reserve[r] ?? ''}" placeholder="0" /></label>`,
           )
           .join('')}</div>`
      : '',
  );
}
