// Builds the encyclopedia: static HTML pages about every building, good, research and
// rule, with tables and charts computed from the balance values in shared/src/config.ts.
// After a balancing change the pages are right again with the next build.
//
//   node manual/build.ts [out-dir]      (default client/dist/manual, after `vite build`)
//
// The game shows the pages in its help overlay (/manual/); a minor release also attaches
// them to the GitLab release (.gitlab-ci.yml, job version).
import { copyFileSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import {
  ATLASES,
  type AtlasCell,
  type AtlasFile,
  PEOPLE_ICON,
  TRADER_CELLS,
  artStages,
  atlasSvg,
  buildingCell,
  resourceIcons,
} from '../client/src/atlas.ts';
import {
  BASE_LEVEL_LIMIT,
  BOTH_FOODS_MULTIPLIER,
  HOUSE_NEEDS,
  CHAPEL_RADIUS,
  TOWN_CHARTER_BONUS,
  MARKET_RADIUS,
  TAX_PER_RESIDENT,
  BUILDING_NAMES,
  BUILDING_TEXT,
  BUILDING_TYPES,
  CARAVAN_LEVELS,
  CARAVAN_MAX_LEVEL,
  type BuildingType,
  type Cost,
  FOOD_PER_RESIDENT,
  FOOTPRINT,
  FOREST_REGROWTH_MS,
  FOREST_WOOD,
  GOLD_GOALS,
  HARBOR_LEVELS,
  HARBOR_MAX_LEVEL,
  HOUSE_INTERVAL_MS,
  IMPROVEMENT_BUILDING,
  START_MONEY,
  type StartLevel,
  UPKEEP_INTERVAL_MS,
  UPKEEP_PER_LEVEL,
  upkeepPerMinute,
  IMPROVEMENT_TEXT,
  HOUSE_RESIDENTS_PER_LEVEL,
  LIBRARY_LEVELS,
  LIBRARY_MAX_LEVEL,
  LIBRARY_RESIDENTS,
  MAP_SIZES,
  MATERIAL_SURCHARGE,
  ORDINARY_COSTS,
  MAX_LEVEL,
  MAX_PLAYERS,
  MONEY_PER_RESIDENT,
  PEOPLE_GOALS,
  PLANTING_COST,
  PLANTING_MS,
  type ProducerType,
  RECIPES,
  REQUIRED_NEIGHBOR,
  ORE_PER_VEIN,
  DEEP_MINING_COST,
  ORE_VEINS_PER_1000_CELLS,
  RESOURCES,
  RESOURCE_NAMES,
  type Resource,
  SLOW_GATHER_MS,
  SPEEDS,
  START_AMOUNTS,
  START_FOOD,
  SUSTAINABLE_WOOD_LEFT,
  TECHS,
  TECH_NAMES,
  TRADER_AWAY_MS,
  TRADER_DOCKED_MS,
  TRADER_FIRST_VISIT_MS,
  TRADE_GOODS,
  TRADE_LOG_SIZE,
  type TechId,
  WAREHOUSE_CAPACITY_PER_LEVEL,
  WOODCUTTER_RANGE,
  MEADOW_FULL,
  usesMeadow,
  YOUNG_FOREST_WOOD,
  caravanTradesLike,
  costFor,
  houseCapacity,
  levelLimit,
  levelLimitFor,
  libraryForLevel,
  EXPERIENCE_MS,
  libraryFor,
  maxLevel,
  productionMs,
  techForBuilding,
  techForLevel,
  traderOffer,
} from '../shared/src/index.ts';
import { buildVersion } from '../ci/version.ts';

const ROOT = resolve(import.meta.dirname, '..');
const OUT = resolve(process.argv[2] ?? join(ROOT, 'client/dist/manual'));
// The release on main; a development build (x.y.z-dev.N) on develop says so on every page.
const BUILD = buildVersion(ROOT);
const VERSION = BUILD.label;
const FOOTER = BUILD.dev
  ? `Plebus ${VERSION} · development build on the way to ${BUILD.next}, after release ${BUILD.release}; all numbers come from the game's balance table and match this build.`
  : `Plebus ${VERSION} · all numbers come from the game's balance table and match this version.`;

// --- Small helpers --------------------------------------------------------------------

const PRODUCERS = Object.keys(RECIPES) as ProducerType[];
const GOODS = RESOURCES.filter((r) => r !== 'money');
const isProducer = (t: BuildingType): t is ProducerType => t in RECIPES;
const entries = <K extends string, V>(o: Partial<Record<K, V>>) => Object.entries(o) as [K, V][];
const sec = (ms: number) => fmt(ms / 1000);
const min = (ms: number) => fmt(ms / 60_000);

/** Up to two decimals, no trailing zeros. */
function fmt(n: number): string {
  return String(Math.round(n * 100) / 100);
}

const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

const ICONS = resourceIcons((file) => `img/${file}`);
const icon = (r: Resource) => `<span class="ico" title="${RESOURCE_NAMES[r]}">${ICONS[r]}</span>`;
const goodLink = (r: Resource) =>
  r === 'money' ? `${icon(r)}${RESOURCE_NAMES[r]}` : `<a class="good" href="goods.html#${r}">${icon(r)}${RESOURCE_NAMES[r]}</a>`;

const pic = (cell: AtlasCell, cls = 'pic') => `<span class="${cls}">${atlasSvg(`img/${cell.file}`, cell, 6)}</span>`;
const buildingPic = (type: BuildingType, level = 1, cls = 'pic') => pic(buildingCell(type, level), cls);
const buildingHref = (type: BuildingType) => `building-${type}.html`;
const buildingLink = (type: BuildingType) =>
  `<a class="blink" href="${buildingHref(type)}">${buildingPic(type, 1, 'pic tiny')}${BUILDING_NAMES[type]}</a>`;
const techLink = (id: TechId) => `<a href="research.html#${id}">${TECH_NAMES[id]}</a>`;

function costHtml(cost: Cost): string {
  const parts = entries(cost).map(([r, n]) => `<span class="cost">${icon(r)}<b>${n}</b></span>`);
  return parts.length ? parts.join(' ') : '<span class="muted">–</span>';
}

function sumCosts(costs: Cost[]): Cost {
  const out: Cost = {};
  for (const c of costs) for (const [r, n] of entries(c)) out[r] = (out[r] ?? 0) + n;
  return out;
}

/** Units per minute at this level (woodcutter: with forest in reach). */
const perMinute = (type: ProducerType, level: number) => (60_000 / productionMs(type, level)) * RECIPES[type].amount;
const batchesPerMinute = (type: ProducerType, level: number) => 60_000 / productionMs(type, level);
const levels = (n: number) => Array.from({ length: n }, (_, i) => i + 1);
const producerOf = (r: Resource) => PRODUCERS.find((p) => RECIPES[p].output === r);

function table(head: string[], rows: string[][], cls = ''): string {
  return `<div class="tablewrap"><table class="${cls}"><thead><tr>${head.map((h) => `<th>${h}</th>`).join('')}</tr></thead><tbody>${rows
    .map((r) => `<tr>${r.map((c) => `<td>${c}</td>`).join('')}</tr>`)
    .join('')}</tbody></table></div>`;
}

const facts = (items: [string, string][]) =>
  `<dl class="facts">${items.map(([k, v]) => `<div><dt>${k}</dt><dd>${v}</dd></div>`).join('')}</dl>`;

// --- Charts (inline SVG, a <title> on every mark for hover) -----------------------------

const PALETTE = ['#60a5fa', '#f5a524', '#4ade80', '#f87171', '#c084fc', '#2dd4bf'];
/** One colour per good, so the cost charts read the same on every page. */
const GOOD_COLORS: Record<Resource, string> = {
  wood: '#b7793f',
  stone: '#9ca3af',
  fish: '#60a5fa',
  bread: '#f5a524',
  boards: '#e7c08a',
  iron: '#64748b',
  nails: '#e2e8f0',
  paper: '#fef3c7',
  tiles: '#f87171',
  glass: '#2dd4bf',
  windows: '#4ade80',
  cider: '#f59e0b',
  furniture: '#a16207',
  books: '#b91c1c',
  wool: '#e5e7eb',
  cloth: '#7c3aed',
  money: '#facc15',
};

interface Series {
  name: string;
  values: number[];
  color?: string;
}

function niceMax(v: number): number {
  if (v <= 0) return 1;
  const p = 10 ** Math.floor(Math.log10(v));
  const m = v / p;
  return (m <= 1 ? 1 : m <= 2 ? 2 : m <= 2.5 ? 2.5 : m <= 5 ? 5 : 10) * p;
}

/** Grouped bars (kind 'bar') or lines with points (kind 'line') over labelled x positions. */
function chart(kind: 'bar' | 'line', title: string, labels: string[], series: Series[], unit = '', xTitle = ''): string {
  const W = 640;
  const H = 260;
  const L = 48;
  const R = 12;
  const T = 16;
  const B = xTitle ? 46 : 30;
  const top = niceMax(Math.max(...series.flatMap((s) => s.values)));
  const y = (v: number) => T + (H - T - B) * (1 - v / top);
  const band = (W - L - R) / labels.length;
  const ticks = [0, 0.25, 0.5, 0.75, 1].map((f) => f * top);
  let marks = '';
  series.forEach((s, si) => {
    const color = s.color ?? PALETTE[si % PALETTE.length]!;
    if (kind === 'bar') {
      const bw = (band * 0.75) / series.length;
      s.values.forEach((v, i) => {
        const x = L + band * i + band * 0.125 + bw * si;
        marks += `<rect x="${x}" y="${y(v)}" width="${Math.max(1, bw - 2)}" height="${y(0) - y(v)}" rx="2" fill="${color}"><title>${esc(s.name)}, ${labels[i]}: ${fmt(v)}${unit}</title></rect>`;
      });
    } else {
      const pts = s.values.map((v, i) => [L + band * (i + 0.5), y(v)] as const);
      marks += `<polyline fill="none" stroke="${color}" stroke-width="2.5" points="${pts.map((p) => p.join(',')).join(' ')}"/>`;
      marks += pts
        .map(([px, py], i) => `<circle cx="${px}" cy="${py}" r="3.5" fill="${color}"><title>${esc(s.name)}, ${labels[i]}: ${fmt(s.values[i]!)}${unit}</title></circle>`)
        .join('');
    }
  });
  const grid = ticks
    .map((t) => `<line x1="${L}" x2="${W - R}" y1="${y(t)}" y2="${y(t)}" class="grid"/><text x="${L - 6}" y="${y(t) + 4}" class="tick" text-anchor="end">${fmt(t)}</text>`)
    .join('');
  const xs = labels.map((l, i) => `<text x="${L + band * (i + 0.5)}" y="${H - B + 16}" class="tick" text-anchor="middle">${l}</text>`).join('');
  const xt = xTitle ? `<text x="${(L + W - R) / 2}" y="${H - 6}" class="tick" text-anchor="middle">${xTitle}</text>` : '';
  const legend =
    series.length > 1
      ? `<div class="legend">${series.map((s, i) => `<span><i style="background:${s.color ?? PALETTE[i % PALETTE.length]}"></i>${esc(s.name)}</span>`).join('')}</div>`
      : '';
  return `<figure class="chart"><figcaption>${title}</figcaption><svg viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc(title)}">${grid}${marks}${xs}${xt}</svg>${legend}</figure>`;
}

// --- Page frame -----------------------------------------------------------------------

interface Page {
  file: string;
  title: string;
  /** Short line for the start page and search. */
  blurb: string;
  body: () => string;
}

const CHAPTERS: { file: string; title: string }[] = [
  { file: 'index.html', title: 'Start' },
  { file: 'basics.html', title: 'First steps' },
  { file: 'buildings.html', title: 'Buildings' },
  { file: 'goods.html', title: 'Goods' },
  { file: 'chains.html', title: 'Production chains' },
  { file: 'people.html', title: 'Residents & food' },
  { file: 'research.html', title: 'Library & research' },
  { file: 'trade.html', title: 'Trade' },
  { file: 'forestry.html', title: 'Forestry' },
  { file: 'guide.html', title: 'Building your economy' },
];

function frame(page: Page): string {
  const nav = CHAPTERS.map(
    (c) =>
      `<li><a href="${c.file}"${c.file === page.file || (page.file.startsWith('building-') && c.file === 'buildings.html') ? ' aria-current="page"' : ''}>${c.title}</a></li>`,
  ).join('');
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="theme-color" content="#0b1220">
<title>${esc(page.title)} · Plebus encyclopedia</title>
<link rel="stylesheet" href="style.css">
</head>
<body>
<aside class="side">
  <a class="brand" href="index.html"><span>Plebus</span><small>Encyclopedia ${VERSION}</small></a>
  <div class="search"><input id="q" type="search" placeholder="Search buildings, goods, research…" autocomplete="off" aria-label="Search"><ul id="hits" hidden></ul></div>
  <nav><ul>${nav}</ul></nav>
</aside>
<main>
<h1>${esc(page.title)}</h1>
${page.body()}
<footer>${FOOTER}</footer>
</main>
<script src="search.js"></script>
</body>
</html>
`;
}

// --- Texts per building -----------------------------------------------------------------

const PLACEMENT: Partial<Record<BuildingType, string>> = {
  harbor:
    'On the coast, 4×2 in all: the 2×2 market stands half on the shore and half on the shallow water in front of it; beyond the quay it keeps a 2×2 berth of free water, connected to the open sea, where the ship lies.',
  caravan: 'On land, 4×2 in all: the 2×2 post and a 2×2 resting place for the wagon on free land beside it (west first, else another side).',
};

function placementOf(type: BuildingType): string {
  const p = PLACEMENT[type];
  if (p) return p;
  const next = REQUIRED_NEIGHBOR[type];
  const base = `${FOOTPRINT}×${FOOTPRINT} cells on grass or forest`;
  if (next === 'mountain') return `${base}, sharing an edge with a mountain.`;
  if (next === 'water') return `${base}, sharing an edge with water.`;
  if (next === 'ore') return `${base}, sharing an edge with an ore vein that has iron left: a mountain cell with ore. Every map has a few, ${ORE_PER_VEIN[0]}–${ORE_PER_VEIN[1]} iron each (about ${ORE_VEINS_PER_1000_CELLS.land} veins per 1000 cells on land maps, ${ORE_VEINS_PER_1000_CELLS.island} on islands, where iron mostly comes from the trader). The mine digs them out and stands still once they are empty. With the ${techLink('deepMining')} research it can dig an empty vein deeper: the vein gets ${ORE_PER_VEIN[0]}–${ORE_PER_VEIN[1]} iron again, for ${DEEP_MINING_COST} money the first time and ${DEEP_MINING_COST} more every further time at the same vein.`;
  return `${base}.`;
}

function unlockOf(type: BuildingType): string {
  if (type === 'library') return `Once you had ${LIBRARY_RESIDENTS} residents. One per player.`;
  const tech = techForBuilding(type);
  if (!tech) return 'From the start.';
  const t = TECHS[tech];
  const one = type === 'harbor' || type === 'caravan' ? ' One per player.' : '';
  return `Research ${techLink(tech)} (library level ${t.library}).${one}`;
}

/** Which buildings use the output of this producer. */
function consumersOf(r: Resource): ProducerType[] {
  return PRODUCERS.filter((p) => RECIPES[p].inputs[r] !== undefined);
}

function upgradeLevelsUsing(r: Resource): number[] {
  return Object.entries(MATERIAL_SURCHARGE)
    .filter(([, c]) => c[r] !== undefined)
    .map(([l]) => Number(l));
}

function artGallery(type: BuildingType): string {
  const n = artStages(type);
  const items = Array.from({ length: Math.min(n, maxLevel(type)) }, (_, i) => {
    const level = i + 1;
    const label = `Level ${level}`;
    return `<figure>${buildingPic(type, level, 'pic big')}<figcaption>${label}</figcaption></figure>`;
  }).join('');
  return `<div class="gallery">${items}</div>`;
}

function costRows(type: BuildingType): string[][] {
  let total: Cost = {};
  return levels(maxLevel(type)).map((l) => {
    const c = costFor(type, l);
    total = sumCosts([total, c]);
    const lib = type === 'library' ? '–' : type === 'harbor' || type === 'caravan' ? techLink(techForLevel(type, l)) : libraryForLevel(type, l) ? `Library ${libraryForLevel(type, l)}` : '–';
    const upkeep = upkeepPerMinute(type, l);
    return [l === 1 ? '1 (build)' : String(l), costHtml(c), lib, upkeep ? `${fmt(upkeep)} ${icon('money')}` : '–', costHtml(total)];
  });
}

function costChart(type: BuildingType): string {
  const n = maxLevel(type);
  const used = new Set<Resource>();
  for (const l of levels(n)) for (const r of Object.keys(costFor(type, l)) as Resource[]) used.add(r);
  const order = RESOURCES.filter((r) => used.has(r));
  const series: Series[] = order.map((r) => ({
    name: RESOURCE_NAMES[r],
    values: levels(n).map((l) => costFor(type, l)[r] ?? 0),
    color: GOOD_COLORS[r],
  }));
  return chart('bar', `${BUILDING_NAMES[type]}: cost of each level`, levels(n).map(String), series, '', 'level');
}

function producerSection(type: ProducerType): string {
  const recipe = RECIPES[type];
  const inputs = entries(recipe.inputs);
  const rows = levels(MAX_LEVEL).map((l) => [
    String(l),
    `${sec(productionMs(type, l))} s`,
    `${fmt(perMinute(type, l))} ${icon(recipe.output)}`,
    inputs.length ? inputs.map(([r, n]) => `${fmt(n * batchesPerMinute(type, l))} ${icon(r)}`).join(' ') : '–',
  ]);
  const inText = inputs.length ? `${inputs.map(([r, n]) => `${n} ${goodLink(r)}`).join(' + ')} → ` : '';
  const wood =
    type === 'woodcutter'
      ? `<p class="note">The woodcutter fells trees within ${WOODCUTTER_RANGE} cells. Without forest in reach it gathers only 1 wood every ${sec(SLOW_GATHER_MS)} s, at any level. See <a href="forestry.html">Forestry</a>.</p>`
      : usesMeadow(type)
        ? `<p class="note">Works the free meadow within ${WOODCUTTER_RANGE} cells of its footprint: grass without buildings, forest or plantings. With ${MEADOW_FULL} cells or more it works at full speed, with fewer proportionally slower, without any it stands still. Orchards and sheep farms share the cells they both reach. Placing one shows its meadow and speed.</p>`
        : '';
  const users = consumersOf(recipe.output);
  const ups = upgradeLevelsUsing(recipe.output);
  const uses: string[] = [];
  if (recipe.output === 'fish' || recipe.output === 'bread') uses.push(`feeds ${buildingLink('house')}`);
  if (users.length) uses.push(`goes into ${users.map(buildingLink).join(', ')}`);
  if (ups.length) uses.push(`is needed for upgrades to level ${ups[0]} and above`);
  if (entries(TECHS).some(([, t]) => t.cost[recipe.output] !== undefined)) uses.push('pays for research');
  return `<h2>Production</h2>
<p class="recipe">${inText}${buildingPic(type, 1, 'pic tiny')} → ${recipe.amount} ${goodLink(recipe.output)} every ${recipe.seconds} s at level 1; level <i>L</i> works <i>L</i> times as fast.</p>
${wood}
${uses.length ? `<p>${RESOURCE_NAMES[recipe.output]} ${uses.join('; ')}.</p>` : ''}
${table(['Level', 'Batch', 'Output / min', 'Input / min'], rows)}
${chart('bar', `${BUILDING_NAMES[type]}: ${RESOURCE_NAMES[recipe.output].toLowerCase()} per minute`, levels(MAX_LEVEL).map(String), [{ name: RESOURCE_NAMES[recipe.output], values: levels(MAX_LEVEL).map((l) => perMinute(type, l)) }], '/min', 'level')}`;
}

/** A house level's needs on top of food, in words (HOUSE_NEEDS, cumulative). */
function needsOf(level: number): string {
  const parts: string[] = [];
  for (let l = 3; l <= level; l++) {
    const need = HOUSE_NEEDS[l];
    if (!need) continue;
    if (need.bothFoods) parts.push('fish and bread');
    if (need.market) parts.push(`a ${buildingLink('market')} in reach`);
    if (need.chapel) parts.push(`a ${buildingLink('chapel')} in reach`);
    for (const r of Object.keys(need.goods) as Resource[]) parts.push(goodLink(r));
  }
  return parts.join(', ');
}

function needsGoods(): string {
  const meals = 60_000 / HOUSE_INTERVAL_MS;
  return Object.values(HOUSE_NEEDS)
    .flatMap((need) => (Object.entries(need.goods) as [Resource, number][]).map(([r, rate]) => `${fmt(rate * meals * 10)} ${goodLink(r)}`))
    .join(', ');
}

function houseSection(): string {
  const meals = 60_000 / HOUSE_INTERVAL_MS;
  const rows = levels(MAX_LEVEL).map((l) => {
    const n = houseCapacity(l);
    return [String(l), String(n), fmt(n * FOOD_PER_RESIDENT * meals), fmt(n * MONEY_PER_RESIDENT * meals), fmt(n * MONEY_PER_RESIDENT * meals * BOTH_FOODS_MULTIPLIER)];
  });
  return `<h2>Residents</h2>
<p>A new house has 1 resident. Every ${sec(HOUSE_INTERVAL_MS)} s the residents eat ${fmt(FOOD_PER_RESIDENT)} ${goodLink('fish')} or ${goodLink('bread')} each and pay ${fmt(MONEY_PER_RESIDENT)} money, ${fmt(BOTH_FOODS_MULTIPLIER)}× when the house got both kinds. A fed house gains one resident per meal, up to ${HOUSE_RESIDENTS_PER_LEVEL} per level. More in <a href="people.html">Residents &amp; food</a>.</p>
${table(['Level', 'Residents (full)', 'Food / min', 'Money / min (one kind)', 'Money / min (both kinds)'], rows)}`;
}

/** The level limit of a library level, with the one of researched buildings when it is lower (#113). */
function levelText(lib: number): string {
  const researched = levelLimitFor('sawmill', lib);
  return researched < levelLimit(lib) ? `${levelLimit(lib)} (researched ${researched})` : String(levelLimit(lib));
}

function librarySection(): string {
  const rows = levels(LIBRARY_MAX_LEVEL).map((l) => {
    const techs = entries(TECHS)
      .filter(([, t]) => t.library === l)
      .map(([id]) => techLink(id))
      .join(', ');
    return [String(l), String(LIBRARY_LEVELS[l]!.residents), esc(LIBRARY_LEVELS[l]!.material), levelText(l), techs];
  });
  return `<h2>Library levels</h2>
<p>Without a library ordinary buildings stop at level ${BASE_LEVEL_LIMIT}. The library raises that step by step and opens new research; every level needs that many residents. Details in <a href="research.html">Library &amp; research</a>.</p>
${table(['Level', 'Residents', 'Brings', 'Ordinary buildings', 'Research from this level'], rows)}`;
}

function tradePostSection(route: 'harbor' | 'caravan'): string {
  const n = route === 'harbor' ? HARBOR_MAX_LEVEL : CARAVAN_MAX_LEVEL;
  const rows = levels(n).map((l) => {
    const offer = traderOffer(route, l);
    const goods = entries(offer.stock)
      .map(([r, k]) => `<span class="cost">${icon(r)}<b>${k}</b></span>`)
      .join(' ');
    return [String(l), String(offer.budget), goods];
  });
  const like = route === 'caravan' ? `<p>A caravan post of level <i>n</i> trades the goods a harbor of level <i>n</i>+1 trades, with half the supply (rounded down) and a smaller budget.</p>` : '';
  return `<h2>Trader per visit</h2>${like}
${table(['Level', 'Budget (buys your goods)', 'Goods brought'], rows)}
<p>More in <a href="trade.html">Trade</a>.</p>`;
}

function buildingPage(type: BuildingType): Page {
  return {
    file: buildingHref(type),
    title: BUILDING_NAMES[type],
    blurb: BUILDING_TEXT[type],
    body: () => {
      const special =
        isProducer(type)
          ? producerSection(type)
          : type === 'house'
            ? houseSection()
            : type === 'library'
              ? librarySection()
              : type === 'harbor' || type === 'caravan'
                ? tradePostSection(type)
                : `<h2>Storage</h2><p>Every resource can be stored up to the starting amount (${Object.values(START_AMOUNTS).join(', ')} by start setting) plus ${WAREHOUSE_CAPACITY_PER_LEVEL} per warehouse level. Money needs no storage. Producers wait when their good is full.</p>${table(
                    ['Level', 'Adds storage per resource'],
                    levels(MAX_LEVEL).map((l) => [String(l), `+${l * WAREHOUSE_CAPACITY_PER_LEVEL}`]),
                  )}`;
      return `<div class="hero">${buildingPic(type, maxLevel(type), 'pic hero-pic')}<div>
<p class="lead">${esc(BUILDING_TEXT[type])}</p>
${facts([
  ['Placement', placementOf(type)],
  ['Available', unlockOf(type)],
  ['Highest level', String(maxLevel(type))],
  ['Build cost', costHtml(costFor(type, 1))],
  ['Upkeep', UPKEEP_PER_LEVEL[type] ? `${fmt(UPKEEP_PER_LEVEL[type])} ${icon('money')} per minute and level, every ${sec(UPKEEP_INTERVAL_MS)} s${isProducer(type) ? '; none while paused' : ''}` : 'None: the residents pay'],
])}</div></div>
${special}
<h2>Costs by level</h2>
${type === 'library' || type === 'harbor' || type === 'caravan' ? '' : `<p>Every upgrade costs ${costHtml(ORDINARY_COSTS[type].upgrade)} in raw goods and money, the same at every level, plus building materials that grow with the level; each needs a library (see <a href="research.html">Library &amp; research</a>). Higher levels are also cheaper in upkeep per unit, so upgrading beats building another one.</p>`}
${table(['Level', 'Cost', 'Needs', 'Upkeep / min', 'Total so far'], costRows(type))}
${costChart(type)}
<h2>Pictures</h2>
${artGallery(type)}`;
    },
  };
}

// --- Chapters ---------------------------------------------------------------------------

const CATEGORY_LIST: { name: string; types: BuildingType[] }[] = [
  { name: 'Raw materials', types: ['woodcutter', 'quarry'] },
  { name: 'Food', types: ['fishery', 'farm'] },
  { name: 'Living and storage', types: ['house', 'warehouse'] },
  { name: 'Workshops', types: ['sawmill', 'mine', 'smithy', 'papermill', 'brickworks', 'glassworks', 'windowworks'] },
  { name: 'Library and trade', types: ['library', 'harbor', 'caravan'] },
];

function card(type: BuildingType): string {
  const out = isProducer(type) ? `<small>${icon(RECIPES[type].output)} ${fmt(perMinute(type, 1))}/min at level 1</small>` : '';
  return `<a class="card" href="${buildingHref(type)}">${buildingPic(type, 1, 'pic big')}<b>${BUILDING_NAMES[type]}</b><span>${esc(BUILDING_TEXT[type])}</span>${out}</a>`;
}

const startPage: Page = {
  file: 'index.html',
  title: 'Plebus encyclopedia',
  blurb: 'Overview of all chapters',
  body: () => {
    const cards = PAGES_FOR_INDEX.map(
      (p) => `<a class="card chapter" href="${p.file}"><b>${p.title}</b><span>${esc(p.blurb)}</span></a>`,
    ).join('');
    return `<p class="lead">Plebus is a small multiplayer economy game: up to ${MAX_PLAYERS} players build towns on the same map, feed their residents, research building materials and trade with a travelling merchant. This book explains every building, good and rule, and shows how to grow a strong economy.</p>
<div class="hero-row">${(['house', 'woodcutter', 'library', 'harbor', 'windowworks'] as BuildingType[]).map((t) => buildingPic(t, maxLevel(t), 'pic big')).join('')}</div>
<div class="cards">${cards}</div>
<h2>At a glance</h2>
${facts([
  ['Players', `1 to ${MAX_PLAYERS} on one map`],
  ['Maps', Object.entries(MAP_SIZES).map(([k, v]) => `${k} ${v.width}×${v.height}`).join(', ')],
  ['Start', `${Object.entries(START_AMOUNTS).map(([k, v]) => `${k}: ${v} wood and stone, ${START_MONEY[k as StartLevel]} money`).join('; ')}; ${START_FOOD} fish and bread`],
  ['Buildings', `${BUILDING_TYPES.length} types, ordinary ones up to level ${MAX_LEVEL}`],
  ['Goods', `${GOODS.length} goods plus money`],
  ['Victory', `residents (${PEOPLE_GOALS.filter(Boolean).join(', ')}) or money (${GOLD_GOALS.filter(Boolean).join(', ')}), or endless`],
  ['Speed', SPEEDS.map((s) => `${s}×`).join(', ')],
])}`;
  },
};

const basicsPage: Page = {
  file: 'basics.html',
  title: 'First steps',
  blurb: 'Goal, map, placing buildings, storage and controls',
  body: () => `<h2>The goal</h2>
<p>The first player whose residents reach the people goal, or whose money reaches the gold goal, wins; everyone is told and the game goes on. With both goals off the game is endless. One host creates the game, the others join with the link and a name.</p>
<h2>The map</h2>
<p>The map has grass, forest, mountains, shallow water and sea. Buildings cover ${FOOTPRINT}×${FOOTPRINT} cells on grass or forest (forest under a new building is cleared). Quarry and iron mine must touch a mountain, the fishery must touch water, the harbor market stands on the coast.</p>
<h2>Upkeep</h2>
<p>Every building except houses costs money every ${sec(UPKEEP_INTERVAL_MS)} s, more for each level (see each building's page). Buildings are paid in the order they were built; one you cannot pay for is <b>unpaid</b> until the next time, and a producer stands still meanwhile. Paused producers cost nothing. Houses pay for everything: keep your residents fed.</p>
<h2>Storage and money</h2>
<p>Each resource is stored up to the start amount (${Object.values(START_AMOUNTS).join(' / ')}) plus ${WAREHOUSE_CAPACITY_PER_LEVEL} per ${buildingLink('warehouse')} level. A producer waits while its good is full, so at the start wood and stone only grow once you spend some. Money is unlimited.</p>
<h2>Levels</h2>
<p>Each level makes a producer produce as much as level 1 again (level 3 = 3×) and a house ${HOUSE_RESIDENTS_PER_LEVEL} residents bigger. Without a library buildings stay at level ${BASE_LEVEL_LIMIT}; from level 2 upgrades also need building materials (${upgradeMaterials()}).</p>
<p><b>Experience:</b> a producer must work ${fmt(EXPERIENCE_MS / 60_000)} minutes at its level before it can go up a level; time it stands still (storage full, ingredients missing, paused, unpaid) does not count. The building panel shows the bar. Buildings that need research stay one level below the library's limit until the library reaches level ${LIBRARY_MAX_LEVEL}.</p>
<h2>Controls</h2>
${table(
  ['Keys / mouse', 'Touch', 'What'],
  [
    ['Build bar, click on the map', 'Tap a category, a building, then the map; tap again or Build', 'Place a building'],
    ['<kbd>1</kbd>–<kbd>9</kbd>', '–', 'Open a build category, then pick its building by number (1, 1 = woodcutter)'],
    ['<kbd>B</kbd>, hammer button', 'Hammer button', 'Fold the build bar away or open it again'],
    ['Right click, <kbd>Esc</kbd>', '✕', 'Stop placing, deselect'],
    ['<kbd>U</kbd> <kbd>P</kbd> <kbd>Del</kbd>', 'Panel buttons', 'Upgrade, pause, demolish'],
    ['Drag, wheel, <kbd>+</kbd> <kbd>−</kbd>', 'Drag, pinch', 'Move and zoom'],
    ['<kbd>H</kbd>', 'Centre button', 'Centre on your buildings'],
    ['<kbd>S</kbd>', 'Statistics button', 'Production, use and reserves per resource'],
    ['<kbd>R</kbd> <kbd>M</kbd>', 'Tap library / harbor', 'Research book, market'],
    ['<kbd>E</kbd>, Menu → Encyclopedia', 'Menu → Encyclopedia', 'This encyclopedia'],
    ['<kbd>N</kbd>, Menu → Nerd mode', 'Menu → Nerd mode', 'Frame rate, network, timers, economy per minute, raw data'],
  ],
)}`,
};

function upgradeMaterials(): string {
  const first = new Map<Resource, number>();
  for (const [l, c] of Object.entries(MATERIAL_SURCHARGE)) for (const r of Object.keys(c) as Resource[]) if (!first.has(r)) first.set(r, Number(l));
  return [...first].map(([r, l]) => `${goodLink(r)} from level ${l}`).join(', ');
}

const buildingsPage: Page = {
  file: 'buildings.html',
  title: 'Buildings',
  blurb: 'Every building with costs, production, pictures and requirements',
  body: () =>
    CATEGORY_LIST.map((c) => `<h2>${c.name}</h2><div class="cards">${c.types.map(card).join('')}</div>`).join('') +
    `<h2>Upgrade materials</h2>
<p>Every ordinary upgrade costs wood, stone and money growing with the level, plus these building materials by target level:</p>
${table(
  ['Target level', 'Materials on top', 'Library needed'],
  Object.entries(MATERIAL_SURCHARGE).map(([l, c]) => [l, costHtml(c), `Level ${libraryFor(Number(l))} (researched buildings: ${libraryForLevel('sawmill', Number(l))})`]),
)}`,
};

function goodSection(r: Resource): string {
  const prod = producerOf(r);
  const users = consumersOf(r);
  const builds = BUILDING_TYPES.filter((t) => costFor(t, 1)[r] !== undefined);
  const ups = upgradeLevelsUsing(r);
  const techs = entries(TECHS).filter(([, t]) => t.cost[r] !== undefined);
  const trade = TRADE_GOODS[r];
  const lines: [string, string][] = [];
  if (prod) lines.push(['Made by', `${buildingLink(prod)}: ${fmt(perMinute(prod, 1))}/min at level 1, ${fmt(perMinute(prod, MAX_LEVEL))}/min at level ${MAX_LEVEL}`]);
  if (r === 'fish' || r === 'bread') lines.push(['Eaten by', `${buildingLink('house')}: ${fmt(FOOD_PER_RESIDENT * (60_000 / HOUSE_INTERVAL_MS))} per resident and minute (fish or bread)`]);
  if (users.length) lines.push(['Used by', users.map((u) => `${buildingLink(u)} (${RECIPES[u].inputs[r]} per batch)`).join(', ')]);
  if (builds.length) lines.push(['Building', builds.map(buildingLink).join(', ')]);
  if (ups.length) lines.push(['Upgrades', `to level ${ups.join(', ')}`]);
  if (techs.length) lines.push(['Research', techs.map(([id]) => techLink(id)).join(', ')]);
  if (trade) {
    lines.push([
      'Trade',
      `buy ${trade.buy}, sell ${trade.sell}; harbor level ${trade.harbor}${trade.harbor >= 2 ? `, caravan level ${trade.harbor - 1}` : ', caravan level 1'}; ${trade.supply} per visit (harbor)`,
    ]);
  }
  return `<section id="${r}"><h2>${icon(r)} ${RESOURCE_NAMES[r]}</h2>${facts(lines)}</section>`;
}

const goodsPage: Page = {
  file: 'goods.html',
  title: 'Goods',
  blurb: 'Who makes each good, who needs it, and what it costs at the trader',
  body: () => {
    const priced = GOODS.filter((r) => TRADE_GOODS[r]);
    return `<p class="lead">${GOODS.length} goods: the raw materials wood, stone and iron, the food fish and bread, and the building materials made in workshops.</p>
${GOODS.map(goodSection).join('')}
<h2>Trader prices</h2>
${chart('bar', 'Price per unit at the trader', priced.map((r) => RESOURCE_NAMES[r]), [
  { name: 'You buy for', values: priced.map((r) => TRADE_GOODS[r]!.buy), color: '#f87171' },
  { name: 'You sell for', values: priced.map((r) => TRADE_GOODS[r]!.sell), color: '#4ade80' },
])}`;
  },
};

// --- Production chain graph ---------------------------------------------------------------

/** 0 for raw goods, else one more than the deepest input. */
function depth(r: Resource): number {
  const p = producerOf(r);
  if (!p) return 0;
  const ins = Object.keys(RECIPES[p].inputs) as Resource[];
  return ins.length ? 1 + Math.max(...ins.map(depth)) : 0;
}

function chainGraph(): string {
  const CW = 150;
  const RH = 80;
  const goods = GOODS.filter((r) => producerOf(r));
  const maxDepth = Math.max(...goods.map(depth));
  const sinkCol = 2 * maxDepth + 2;
  const pos = new Map<string, { x: number; y: number }>();
  goods.forEach((r, row) => {
    const d = depth(r);
    pos.set(`b:${producerOf(r)}`, { x: 2 * d * CW + 40, y: row * RH + 36 });
    pos.set(`g:${r}`, { x: (2 * d + 1) * CW + 40, y: row * RH + 36 });
  });
  const sinks: { id: string; label: string; inputs: Resource[]; cell?: AtlasCell }[] = [
    { id: 'house', label: 'Houses', inputs: ['fish', 'bread'], cell: buildingCell('house', 3) },
    {
      id: 'upgrades',
      label: 'Upgrades',
      inputs: GOODS.filter((r) => upgradeLevelsUsing(r).length),
      cell: buildingCell('warehouse', 5),
    },
    {
      id: 'research',
      label: 'Research',
      inputs: GOODS.filter((r) => r !== 'wood' && r !== 'stone' && entries(TECHS).some(([, t]) => t.cost[r] !== undefined)),
      cell: buildingCell('library', 3),
    },
  ];
  const H = goods.length * RH + 20;
  sinks.forEach((s, i) => pos.set(`s:${s.id}`, { x: sinkCol * CW + 40, y: ((i + 0.5) * H) / sinks.length }));
  const W = (sinkCol + 1) * CW + 20;
  const edge = (from: string, to: string, cls: string, title: string) => {
    const a = pos.get(from)!;
    const b = pos.get(to)!;
    const x1 = a.x + 26;
    const x2 = b.x - 26;
    const mx = (x1 + x2) / 2;
    return `<path class="edge ${cls}" d="M${x1},${a.y} C${mx},${a.y} ${mx},${b.y} ${x2},${b.y}"><title>${title}</title></path>`;
  };
  let edges = '';
  for (const p of PRODUCERS) {
    const r = RECIPES[p].output;
    edges += edge(`b:${p}`, `g:${r}`, 'make', `${BUILDING_NAMES[p]} makes ${RESOURCE_NAMES[r]}`);
    for (const [i, n] of entries(RECIPES[p].inputs)) edges += edge(`g:${i}`, `b:${p}`, 'use', `${BUILDING_NAMES[p]} uses ${n} ${RESOURCE_NAMES[i]}`);
  }
  for (const s of sinks) for (const r of s.inputs) edges += edge(`g:${r}`, `s:${s.id}`, 'sink', `${RESOURCE_NAMES[r]} → ${s.label}`);
  const node = (key: string, inner: string, label: string, href: string) => {
    const { x, y } = pos.get(key)!;
    return `<a href="${href}"><g class="node"><rect x="${x - 26}" y="${y - 26}" width="52" height="52" rx="10"/>${inner.replace('<svg ', `<svg x="${x - 23}" y="${y - 23}" width="46" height="46" `)}<text x="${x}" y="${y + 40}" text-anchor="middle">${esc(label)}</text></g></a>`;
  };
  let nodes = '';
  for (const r of goods) {
    const p = producerOf(r)!;
    nodes += node(`b:${p}`, atlasSvg(`img/${buildingCell(p, 1).file}`, buildingCell(p, 1), 6), BUILDING_NAMES[p], buildingHref(p));
    nodes += node(`g:${r}`, ICONS[r], RESOURCE_NAMES[r], `goods.html#${r}`);
  }
  for (const s of sinks) nodes += node(`s:${s.id}`, atlasSvg(`img/${s.cell!.file}`, s.cell!, 6), s.label, s.id === 'house' ? buildingHref('house') : s.id === 'research' ? 'research.html' : 'buildings.html');
  return `<figure class="chart graph"><figcaption>Who makes what, and where it goes (wood and stone also go into every building and upgrade)</figcaption><div class="scroll"><svg viewBox="0 0 ${W} ${H + 30}" style="min-width:${Math.round(W * 0.75)}px">${edges}${nodes}</svg></div>
<div class="legend"><span><i style="background:#4ade80"></i>makes</span><span><i style="background:#60a5fa"></i>is used by</span><span><i style="background:#f5a524"></i>is needed for</span></div></figure>`;
}

/** Producers of each kind needed to keep one building of `type` running, all at `level`. */
function chainNeeds(type: ProducerType, level: number, count = 1, out = new Map<ProducerType, number>()): Map<ProducerType, number> {
  for (const [r, n] of entries(RECIPES[type].inputs)) {
    const p = producerOf(r)!;
    const need = (count * n * batchesPerMinute(type, level)) / perMinute(p, level);
    out.set(p, (out.get(p) ?? 0) + need);
    chainNeeds(p, level, need, out);
  }
  return out;
}

const SHOW_LEVELS = levels(MAX_LEVEL);

const chainsPage: Page = {
  file: 'chains.html',
  title: 'Production chains',
  blurb: 'The dependency graph and how many producers each workshop needs',
  body: () => {
    const workshops = PRODUCERS.filter((p) => Object.keys(RECIPES[p].inputs).length);
    // One row per workshop and supplier, also the suppliers' suppliers (glass needs wood and stone).
    const ratio = workshops.flatMap((w) =>
      [...chainNeeds(w, 1).keys()].map((p, i) => [
        i === 0 ? buildingLink(w) : '',
        buildingLink(p),
        ...SHOW_LEVELS.map((l) => fmt(chainNeeds(w, l).get(p)!)),
      ]),
    );
    const full = (['windowworks', 'glassworks', 'brickworks'] as ProducerType[])
      .map((w) => {
        const needs = [...chainNeeds(w, 1)];
        return `<li>1 ${buildingLink(w)} at level 1 needs ${needs.map(([p, n]) => `${fmt(n)} × ${buildingLink(p)}`).join(', ')}.</li>`;
      })
      .join('');
    return `<p class="lead">Every workshop takes goods from storage for each batch and waits while one is missing. Like in Anno, a chain runs smoothly when the producers before it make at least as much per minute as it uses.</p>
${chainGraph()}
<h2>Producers per workshop</h2>
<p>How many producers keep one workshop busy without stopping, when all buildings of the chain have the same level. Numbers above 1 mean you need several; below 1, one producer can serve several workshops. Woodcutters are counted with forest in reach.</p>
${table(['Workshop', 'needs', ...SHOW_LEVELS.map((l) => `Level ${l}`)], ratio, 'ratios')}
<h2>Whole chains</h2>
<ul>${full}</ul>
<p class="note">Because every level adds the output of a level 1 building, the ratios are the same at every level, as long as the whole chain has the same level. A level 2 woodcutter makes ${fmt(perMinute('woodcutter', 2) / perMinute('woodcutter', 1))}× as much as a level 1 one.</p>`;
  },
};

const peoplePage: Page = {
  file: 'people.html',
  title: 'Residents & food',
  blurb: 'How houses grow, what residents eat and pay, and how much food you need',
  body: () => {
    const meals = 60_000 / HOUSE_INTERVAL_MS;
    const foodPerResident = FOOD_PER_RESIDENT * meals;
    const fill = (l: number) => ((houseCapacity(l) - 1) * HOUSE_INTERVAL_MS) / 60_000;
    const feeds = SHOW_LEVELS.map((l) => [String(l), fmt(perMinute('fishery', l) / foodPerResident), fmt(perMinute('farm', l) / foodPerResident)]);
    const pops = [50, 100, 200, 500, 1000];
    const plan = pops.map((n) => [
      String(n),
      ...SHOW_LEVELS.map((l) => {
        const half = (n * foodPerResident) / 2;
        return `${Math.ceil(half / perMinute('fishery', l))} + ${Math.ceil(half / perMinute('farm', l))}`;
      }),
      fmt(n * MONEY_PER_RESIDENT * meals * BOTH_FOODS_MULTIPLIER),
    ]);
    const residents = [0, 50, 100, 150, 200, 250, 300];
    return `<p class="lead">Residents are your income and your score. They live in ${buildingLink('house')}s, eat ${goodLink('fish')} and ${goodLink('bread')}, and pay money at every meal.</p>
<h2>Meals</h2>
<ul>
<li>Every ${sec(HOUSE_INTERVAL_MS)} s each resident eats ${fmt(FOOD_PER_RESIDENT)} food: ${fmt(foodPerResident)} per minute. Halves are carried over to the next meal, and an odd unit alternates between fish and bread.</li>
<li>Each resident pays ${fmt(MONEY_PER_RESIDENT)} money per meal, ${fmt(MONEY_PER_RESIDENT * BOTH_FOODS_MULTIPLIER)} when the house got both fish and bread: ${fmt(MONEY_PER_RESIDENT * meals)} or ${fmt(MONEY_PER_RESIDENT * meals * BOTH_FOODS_MULTIPLIER)} per minute.</li>
<li>A fed house gains 1 resident per meal, up to ${HOUSE_RESIDENTS_PER_LEVEL} per level. A level 1 house is full after ${fmt(fill(1))} min.</li>
<li>If the store cannot pay a whole meal, nothing is eaten, nothing is paid and nobody moves in: the house is hungry (red mark on the map).</li>
<li>The ${buildingLink('library')} opens once you had ${LIBRARY_RESIDENTS} residents.</li>
</ul>
<h2>Needs</h2>
<p>From level 3 residents want more than food. A house whose needs are all met grows and pays the tax of its level. If one is missing, the house stops growing and pays the tax of the highest level whose needs are met. Nobody moves out.</p>
${table(
  ['Level', 'Needs on top of food', 'Money / resident / min'],
  levels(MAX_LEVEL).map((l) => [String(l), needsOf(l) || 'Fish or bread', l <= 2 ? `${fmt(TAX_PER_RESIDENT[l]! * meals)} (${fmt(TAX_PER_RESIDENT[l]! * meals * BOTH_FOODS_MULTIPLIER)} with both)` : fmt(TAX_PER_RESIDENT[l]! * meals)]),
)}
<p>A ${buildingLink('market')} serves the houses within ${MARKET_RADIUS} cells, a ${buildingLink('chapel')} those within ${CHAPEL_RADIUS}; the ${techLink('townCharter')} research adds ${TOWN_CHARTER_BONUS} cells to both. Goods are per 10 residents and minute: ${needsGoods()}.</p>
${chart('line', 'Money per minute by residents', residents.map(String), [
  { name: 'Both fish and bread', values: residents.map((n) => n * MONEY_PER_RESIDENT * meals * BOTH_FOODS_MULTIPLIER), color: '#facc15' },
  { name: 'One kind only', values: residents.map((n) => n * MONEY_PER_RESIDENT * meals), color: '#94a3b8' },
], '/min', 'residents')}
<h2>Residents fed by one producer</h2>
${table(['Level', `Fishery ${icon('fish')}`, `Farm ${icon('bread')}`], feeds)}
<h2>Food plan</h2>
<p>Fisheries + farms needed to feed a town with both kinds (half each), all at the same level, and the money it pays:</p>
${table(['Residents', ...SHOW_LEVELS.map((l) => `Level ${l}`), 'Money / min'], plan)}
<h2>House growth</h2>
${chart('bar', 'Minutes until a house is full, from 1 resident', levels(MAX_LEVEL).map(String), [{ name: 'Minutes', values: levels(MAX_LEVEL).map(fill) }], ' min', 'house level')}
<p class="note">Upgrading a house keeps its residents and lets it grow further, so a few big houses grow faster than many small ones only once the small ones are full.</p>`;
  },
};

// --- Research ------------------------------------------------------------------------------

function unlockText(id: TechId): string {
  const u = TECHS[id].unlocks;
  if ('building' in u) return `Allows the ${buildingLink(u.building)}`;
  if ('improvement' in u) return `${esc(IMPROVEMENT_TEXT[u.improvement])} (${buildingLink(IMPROVEMENT_BUILDING[u.improvement])})`;
  if ('harbor' in u) return u.harbor === 1 ? `Allows the ${buildingLink('harbor')}` : `Harbor market level ${u.harbor}`;
  return u.caravan === 1 ? `Allows the ${buildingLink('caravan')}` : `Caravan post level ${u.caravan}`;
}

function techTree(): string {
  const BW = 150;
  const BH = 44;
  const CW = 190;
  const ids = Object.keys(TECHS) as TechId[];
  const cols = new Map<number, TechId[]>();
  // Within a column, a research follows the one it requires.
  const sorted = [...ids].sort((a, b) => TECHS[a].library - TECHS[b].library);
  for (const id of sorted) {
    const col = cols.get(TECHS[id].library) ?? [];
    const req = TECHS[id].requires;
    const i = req ? col.indexOf(req) : -1;
    if (i >= 0) col.splice(i + 1, 0, id);
    else col.push(id);
    cols.set(TECHS[id].library, col);
  }
  const pos = new Map<TechId, { x: number; y: number }>();
  let rows = 0;
  for (const [lib, col] of cols) {
    col.forEach((id, i) => pos.set(id, { x: (lib - 1) * CW + 10, y: i * (BH + 18) + 40 }));
    rows = Math.max(rows, col.length);
  }
  const W = LIBRARY_MAX_LEVEL * CW;
  const H = rows * (BH + 18) + 50;
  let svg = '';
  for (let l = 1; l <= LIBRARY_MAX_LEVEL; l++) svg += `<text x="${(l - 1) * CW + 10 + BW / 2}" y="20" text-anchor="middle" class="colhead">Library ${l}</text>`;
  for (const id of ids) {
    const req = TECHS[id].requires;
    if (!req) continue;
    const a = pos.get(req)!;
    const b = pos.get(id)!;
    const d =
      a.x === b.x
        ? `M${a.x + BW / 2},${a.y + BH} L${b.x + BW / 2},${b.y - 1}`
        : `M${a.x + BW},${a.y + BH / 2} C${a.x + BW + 30},${a.y + BH / 2} ${b.x - 30},${b.y + BH / 2} ${b.x},${b.y + BH / 2}`;
    svg += `<path class="edge use" d="${d}" marker-end="url(#arrow)"/>`;
  }
  for (const id of ids) {
    const { x, y } = pos.get(id)!;
    const u = TECHS[id].unlocks;
    const kind = 'building' in u ? 'workshop' : 'improvement' in u ? 'improvement' : 'harbor' in u ? 'harbor' : 'caravan';
    const cell =
      'building' in u
        ? buildingCell(u.building, 1)
        : 'improvement' in u
          ? buildingCell(IMPROVEMENT_BUILDING[u.improvement], 5)
          : 'harbor' in u
            ? buildingCell('harbor', u.harbor)
            : buildingCell('caravan', u.caravan);
    svg += `<a href="#${id}"><g class="tech ${kind}"><rect x="${x}" y="${y}" width="${BW}" height="${BH}" rx="8"/>${atlasSvg(`img/${cell.file}`, cell, 6, ` x="${x + 4}" y="${y + 4}" width="36" height="36"`)}<text x="${x + 46}" y="${y + 27}">${esc(TECH_NAMES[id])}</text></g></a>`;
  }
  return `<figure class="chart graph"><figcaption>Research tree: columns are the library level a research needs, arrows what has to be researched first</figcaption><div class="scroll"><svg viewBox="0 0 ${W} ${H}" style="min-width:${Math.round(W * 0.8)}px"><defs><marker id="arrow" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto"><path d="M0,0 L10,5 L0,10z" fill="#60a5fa"/></marker></defs>${svg}</svg></div>
<div class="legend"><span><i style="background:#a16207"></i>workshop</span><span><i style="background:#0e7490"></i>harbor</span><span><i style="background:#7c3aed"></i>caravan</span><span><i style="background:#16a34a"></i>improvement</span></div></figure>`;
}

const researchPage: Page = {
  file: 'research.html',
  title: 'Library & research',
  blurb: 'Library levels, level limits and the research tree',
  body: () => {
    const libRows = levels(LIBRARY_MAX_LEVEL).map((l) => [String(l), String(LIBRARY_LEVELS[l]!.residents), costHtml(LIBRARY_LEVELS[l]!.cost), esc(LIBRARY_LEVELS[l]!.material), `level ${levelText(l)}`]);
    const techRows = (Object.keys(TECHS) as TechId[])
      .sort((a, b) => TECHS[a].library - TECHS[b].library)
      .map((id) => {
        const t = TECHS[id];
        return [`<span id="${id}">${TECH_NAMES[id]}</span>`, String(t.library), t.requires ? techLink(t.requires) : '–', costHtml(t.cost), unlockText(id)];
      });
    return `<p class="lead">The ${buildingLink('library')} opens once you had ${LIBRARY_RESIDENTS} residents (one per player). Every further level needs more residents at the time of the upgrade. It raises the level limit of ordinary buildings and researches workshops, the harbor market and the caravan post. Buildings that need research stay one level below the limit until library level ${LIBRARY_MAX_LEVEL}. Open it with <kbd>R</kbd> or by tapping the library.</p>
<h2>Library levels</h2>
${table(['Level', 'Residents', 'Cost', 'Brings', 'Ordinary buildings up to'], [['–', '–', '–', 'No library', `level ${BASE_LEVEL_LIMIT}`], ...libRows])}
${chart('line', 'Highest level of ordinary buildings by library level', ['none', ...levels(LIBRARY_MAX_LEVEL).map(String)], [{ name: 'Basic buildings', values: [0, ...levels(LIBRARY_MAX_LEVEL)].map(levelLimit) }, { name: 'Researched buildings', values: [0, ...levels(LIBRARY_MAX_LEVEL)].map((l) => levelLimitFor('sawmill', l)) }], '', 'library level')}
<h2>Research tree</h2>
${techTree()}
${table(['Research', 'Library', 'Requires', 'Cost', 'Gives'], techRows)}`;
  },
};

// --- Trade ------------------------------------------------------------------------------------

function traderTimeline(): string {
  const W = 640;
  const total = TRADER_FIRST_VISIT_MS + 2 * (TRADER_DOCKED_MS + TRADER_AWAY_MS);
  const x = (ms: number) => 10 + ((W - 20) * ms) / total;
  const segs: [number, number, string, string][] = [];
  let t = 0;
  segs.push([t, (t += TRADER_FIRST_VISIT_MS), 'away', 'Arriving']);
  for (let i = 0; i < 2; i++) {
    segs.push([t, (t += TRADER_DOCKED_MS), 'docked', 'Docked: trade']);
    segs.push([t, (t += TRADER_AWAY_MS), 'away', 'Away']);
  }
  const bars = segs
    .map(([a, b, cls, label]) => `<rect class="${cls}" x="${x(a)}" y="30" width="${x(b) - x(a)}" height="26" rx="4"><title>${label}: ${sec(b - a)} s</title></rect>${x(b) - x(a) > 50 ? `<text x="${(x(a) + x(b)) / 2}" y="48" text-anchor="middle">${label}</text>` : ''}`)
    .join('');
  const ticks = [0, ...segs.map((s) => s[1])].map((ms) => `<text x="${x(ms)}" y="76" class="tick" text-anchor="middle">${min(ms)}</text>`).join('');
  return `<figure class="chart"><figcaption>A trader's rhythm after you build its trade post (minutes)</figcaption><svg viewBox="0 0 ${W} 86" class="timeline">${bars}${ticks}</svg></figure>`;
}

const tradePage: Page = {
  file: 'trade.html',
  title: 'Trade',
  blurb: 'The trader, harbor market and caravan post, prices, auto-sell and reserves',
  body: () => {
    const goods = GOODS.filter((r) => TRADE_GOODS[r]);
    const rows = goods.map((r) => {
      const g = TRADE_GOODS[r]!;
      const caravan = levels(CARAVAN_MAX_LEVEL).find((l) => caravanTradesLike(l) >= g.harbor);
      return [goodLink(r), String(g.buy), String(g.sell), String(g.harbor), caravan ? String(caravan) : '–', String(g.supply), String(Math.floor(g.supply / 2))];
    });
    const budgets = chart('line', 'Trader budget per visit by level', levels(HARBOR_MAX_LEVEL).map(String), [
      { name: 'Harbor market', values: levels(HARBOR_MAX_LEVEL).map((l) => HARBOR_LEVELS[l]!.budget), color: '#22d3ee' },
      { name: 'Caravan post', values: levels(HARBOR_MAX_LEVEL).map((l) => CARAVAN_LEVELS[l]?.budget ?? 0), color: '#c084fc' },
    ], '', 'level');
    return `<p class="lead">Every trade post has its own trader: one comes by ship to your ${buildingLink('harbor')}, another by wagon to your ${buildingLink('caravan')}. Each brings goods to buy and money to buy yours. Open the market with <kbd>M</kbd> or by tapping the post; with both posts, switch between their markets at the top.</p>
<div class="hero-row">${pic(TRADER_CELLS.shipComing as AtlasCell, 'pic big')}${pic(TRADER_CELLS.shipHere as AtlasCell, 'pic big')}${pic(TRADER_CELLS.wagonComing as AtlasCell, 'pic big')}${pic(TRADER_CELLS.wagonHere as AtlasCell, 'pic big')}</div>
${traderTimeline()}
<ul>
<li>The first visit is ${sec(TRADER_FIRST_VISIT_MS)} s after a trade post is built; then its trader stays ${sec(TRADER_DOCKED_MS)} s and is away ${min(TRADER_AWAY_MS)} min.</li>
<li>With both posts both traders come, each on its own rhythm. A demolished post loses its trader; a new post brings a new one.</li>
<li>The trader's <b>budget</b> limits how much it buys from you per visit; what you buy is limited by its stock and your money and storage.</li>
<li>Buying is always dearer than selling, so trading back and forth earns nothing.</li>
<li><b>Auto-sell</b> sells a good on arrival down to a minimum you set (and at most a number per visit). It never touches your storage <b>reserve</b>.</li>
<li><b>Reserves</b> (statistics, <kbd>S</kbd>) protect goods from auto-sell: the trader never buys them below the reserve. Workshops and building use everything; selling by hand is still possible.</li>
<li>The market logs your last ${TRADE_LOG_SIZE} trades.</li>
</ul>
<h2>Goods and prices</h2>
${table(['Good', 'Buy', 'Sell', 'Harbor level', 'Caravan level', 'Supply (harbor)', 'Supply (caravan)'], rows)}
<p>Each post level adds supply on top: harbor ${levels(HARBOR_MAX_LEVEL).map((l) => `+${HARBOR_LEVELS[l]!.extraSupply}`).join(', ')}; caravan ${levels(CARAVAN_MAX_LEVEL).map((l) => `+${CARAVAN_LEVELS[l]!.extraSupply}`).join(', ')}.</p>
${budgets}
<h2>Harbor market or caravan post?</h2>
${table(
  ['', 'Harbor market', 'Caravan post'],
  [
    ['Research', `${techLink('coastalTrade')} (library ${TECHS.coastalTrade.library})`, `${techLink('caravanPost')} (library ${TECHS.caravanPost.library})`],
    ['Place', 'Coast, ship berth in open water', 'Any land, wagon space beside it'],
    ['Levels', String(HARBOR_MAX_LEVEL), String(CARAVAN_MAX_LEVEL)],
    ['Budget', `${HARBOR_LEVELS[1]!.budget}–${HARBOR_LEVELS[HARBOR_MAX_LEVEL]!.budget}`, `${CARAVAN_LEVELS[1]!.budget}–${CARAVAN_LEVELS[CARAVAN_MAX_LEVEL]!.budget}`],
    ['Goods', 'Full supply', 'Half supply, one harbor level ahead'],
  ],
)}`;
  },
};

// --- Forestry ---------------------------------------------------------------------------------

/** Cells a woodcutter reaches on open land (no water, mountains or buildings in the way). */
function openReach(): { cells: [number, number, number][]; size: number } {
  const size = FOOTPRINT + 2 * WOODCUTTER_RANGE;
  const cells: [number, number, number][] = [];
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const dx = Math.max(0, WOODCUTTER_RANGE - x, x - (WOODCUTTER_RANGE + FOOTPRINT - 1));
      const dy = Math.max(0, WOODCUTTER_RANGE - y, y - (WOODCUTTER_RANGE + FOOTPRINT - 1));
      cells.push([x, y, dx + dy]);
    }
  }
  return { cells, size };
}

const forestryPage: Page = {
  file: 'forestry.html',
  title: 'Forestry',
  blurb: 'How woodcutters fell, how forest grows back, and how to plant',
  body: () => {
    const { cells, size } = openReach();
    const reach = cells.filter(([, , d]) => d > 0 && d <= WOODCUTTER_RANGE).length;
    const C = 34;
    const grid = cells
      .map(([x, y, d]) => {
        const cls = d === 0 ? 'hut' : d <= WOODCUTTER_RANGE ? `r${d}` : 'out';
        return `<rect x="${x * C}" y="${y * C}" width="${C - 2}" height="${C - 2}" rx="4" class="${cls}"><title>${d === 0 ? 'Woodcutter' : d <= WOODCUTTER_RANGE ? `${d} step${d > 1 ? 's' : ''}: in reach` : 'Out of reach'}</title></rect>`;
      })
      .join('');
    const regrowPerCell = 60_000 / FOREST_REGROWTH_MS;
    const sustain = reach * regrowPerCell;
    const rows = SHOW_LEVELS.map((l) => {
      const cut = perMinute('woodcutter', l);
      return [String(l), fmt(cut), fmt(sustain), cut <= sustain ? '<span class="good-txt">lasts</span>' : `<span class="bad-txt">thins out (×${fmt(cut / sustain)})</span>`];
    });
    const firstOver = levels(MAX_LEVEL).find((l) => perMinute('woodcutter', l) > sustain);
    return `<p class="lead">Forest is a resource on the map. Each forest cell holds ${FOREST_WOOD} wood that ${buildingLink('woodcutter')}s fell one unit at a time, and it grows back.</p>
<div class="split"><figure class="chart reach"><figcaption>Reach on open land: ${reach} cells</figcaption><svg viewBox="0 0 ${size * C} ${size * C}">${grid}</svg></figure>
<ul>
<li>A woodcutter works the free land up to ${WOODCUTTER_RANGE} steps from its ${FOOTPRINT}×${FOOTPRINT} footprint. Water and mountains block the way; cells under buildings do not count.</li>
<li>It fells the nearest tree first, then the one with more wood.</li>
<li><b>Sustainable</b> mode (default) leaves ${SUSTAINABLE_WOOD_LEFT} wood on every cell, so the forest regrows. <b>Clear-cut</b> takes everything.</li>
<li>A cell with 1 to ${FOREST_WOOD - 1} wood regains 1 wood every ${sec(FOREST_REGROWTH_MS)} s. A cell cut to 0 stays a clearing.</li>
<li>Without forest in reach a woodcutter gathers 1 wood every ${sec(SLOW_GATHER_MS)} s.</li>
<li><b>Plant trees</b> (woodcutter panel) costs ${costHtml(PLANTING_COST)}: the woodcutter rests ${sec(PLANTING_MS)} s, then the cell is young forest with ${YOUNG_FOREST_WOOD} wood.</li>
<li>After the ${techLink('replanting')} research (library ${TECHS.replanting.library}) a woodcutter can replant by itself: it plants every cell in its reach that it felled bare, as soon as it is bare; with nothing left to fell at all it also plants open meadow, nearest first.</li>
<li>Selected, a woodcutter shows its reach on the map.</li>
</ul></div>
<h2>Does the forest last?</h2>
<p>With every cell of the reach forested and in sustainable mode, the forest regrows about ${fmt(sustain)} wood per minute (${reach} cells × ${fmt(regrowPerCell)}). A woodcutter that fells more than that slowly uses its forest up${firstOver ? `: from level ${firstOver} on` : ''}. Give strong woodcutters their own forest, or plant.</p>
${table(['Level', 'Fells / min', 'Regrowth / min (full reach)', 'Forest'], rows)}
${chart('bar', 'Wood per minute: felling vs regrowth of a full reach', levels(MAX_LEVEL).map(String), [
  { name: 'Felled', values: levels(MAX_LEVEL).map((l) => perMinute('woodcutter', l)), color: '#a16207' },
  { name: 'Regrowth', values: levels(MAX_LEVEL).map(() => sustain), color: '#4ade80' },
], '/min', 'woodcutter level')}`;
  },
};

// --- The economy guide -----------------------------------------------------------------------

function valueAdded(): string[][] {
  return PRODUCERS.filter((p) => TRADE_GOODS[RECIPES[p].output])
    .map((p) => {
      const r = RECIPES[p];
      const out = r.amount * TRADE_GOODS[r.output]!.sell;
      const inCost = entries(r.inputs).reduce((s, [i, n]) => s + n * (TRADE_GOODS[i]?.sell ?? 0), 0);
      const perMin = (out - inCost) * batchesPerMinute(p, 1);
      return { p, perMin, out, inCost };
    })
    .sort((a, b) => b.perMin - a.perMin)
    .map(({ p, perMin, out, inCost }) => [buildingLink(p), fmt(out), fmt(inCost), `<b>${fmt(perMin)}</b>`]);
}

const guidePage: Page = {
  file: 'guide.html',
  title: 'Building your economy',
  blurb: 'A strategy guide in stages, from the first huts to windows and trade',
  body: () => {
    const lib1 = LIBRARY_LEVELS[1]!.cost;
    const sawNeeds = [...chainNeeds('sawmill', 1)].map(([p, n]) => `${fmt(n)} ${BUILDING_NAMES[p].toLowerCase()}s`).join(', ');
    const meals = 60_000 / HOUSE_INTERVAL_MS;
    const foodPerResident = FOOD_PER_RESIDENT * meals;
    const startBuild = (['woodcutter', 'quarry', 'fishery', 'farm', 'house'] as BuildingType[]).map((t) => [buildingLink(t), costHtml(costFor(t, 1))]);
    return `<p class="lead">Like the economy guides for the Anno games, this chapter walks through a game in stages. The numbers come from the game; the plan is a suggestion, not the only way.</p>
<h2>Stage 1 · The settlement</h2>
<p>You start with ${Object.values(START_AMOUNTS)[0]} to ${Object.values(START_AMOUNTS).at(-1)} wood, stone and money and ${START_FOOD} fish and bread. Storage is small, so spend early instead of hoarding.</p>
${table(['Building', 'Cost'], startBuild)}
<ol>
<li>Place a ${buildingLink('woodcutter')} next to a large forest and a ${buildingLink('quarry')} at a mountain: everything costs wood and stone.</li>
<li>Build a ${buildingLink('fishery')} and a ${buildingLink('farm')} before the food runs out: each resident eats ${fmt(foodPerResident)} food per minute, one level 1 fishery feeds ${fmt(perMinute('fishery', 1) / foodPerResident)} residents.</li>
<li>Add ${buildingLink('house')}s. Feed them both fish and bread for ${fmt(BOTH_FOODS_MULTIPLIER)}× the money.</li>
<li>Without a library every building stays at level ${levelLimit(0)}: grow by building more, and plan room around your woodcutters, fisheries and houses for later upgrades.</li>
<li>A ${buildingLink('warehouse')} lifts the storage limit once wood or stone keep hitting it.</li>
</ol>
<h2>Stage 2 · ${LIBRARY_RESIDENTS} residents and the library</h2>
<p>At ${LIBRARY_RESIDENTS} residents the ${buildingLink('library')} opens. It costs ${costHtml(lib1)}, so save up as you approach. ${LIBRARY_RESIDENTS} residents eat ${fmt(LIBRARY_RESIDENTS * foodPerResident)} food per minute: about ${Math.ceil((LIBRARY_RESIDENTS * foodPerResident) / 2 / perMinute('fishery', 1))} fisheries and as many farms at level 1.</p>
<p>From now on every library level up to ${LIBRARY_MAX_LEVEL - 1} allows one more building level, and the research for the material that level needs:</p>
${table(
  ['Library', 'Buildings up to', 'Material', 'Made in'],
  levels(LIBRARY_MAX_LEVEL - 1).map((lib) => {
    const level = levelLimit(lib);
    const material = (Object.keys(MATERIAL_SURCHARGE[level] ?? {}) as Resource[]).filter((r) => (MATERIAL_SURCHARGE[level - 1]?.[r] ?? 0) === 0);
    const makers = (Object.keys(TECHS) as TechId[]).filter((id) => TECHS[id].library === lib && 'building' in TECHS[id].unlocks).map((id) => {
      const u = TECHS[id].unlocks as { building: BuildingType };
      return buildingLink(u.building);
    });
    return [String(lib), `level ${level}`, material.map(goodLink).join(', '), makers.join(', ')];
  }),
)}
<ul>
<li>Library level 1: build a ${buildingLink('sawmill')} right away, upgrades to level 2 need boards. The sawmill itself stays at level 1 until library level 2: build a second one if boards run short. One sawmill needs ${sawNeeds} of the same level. ${techLink('coastalTrade')} allows the harbor market, where you can buy what you lack.</li>
<li>Upgrade now: level 2 makes twice as much, for ${costHtml(costFor('woodcutter', 2))} (woodcutter) instead of a new building's ${costHtml(costFor('woodcutter', 1))}, and needs no new ground or forest.</li>
</ul>
<h2>Stage 3 · Nails, paper and roof tiles</h2>
<ul>
<li>Library level 2: ${buildingLink('mine')} → ${buildingLink('smithy')} for nails, and the ${buildingLink('papermill')}: paper pays for the later research.</li>
<li>Library level 3: the ${buildingLink('brickworks')} for roof tiles, and ${techLink('replanting')}: woodcutters plant their clearings again by themselves.</li>
<li>Use <b>priority</b> on the workshop that matters most, so it gets shared ingredients first, and set <b>reserves</b> so auto-sell does not sell what you need for the next upgrade.</li>
</ul>
<h2>Stage 4 · Glass and windows</h2>
<p>Library level 4 opens the ${buildingLink('glassworks')} and the ${buildingLink('windowworks')}: windows for level ${upgradeLevelsUsing('windows')[0]}, and the top trade post levels. Windows are the longest chain: ${[...chainNeeds('windowworks', 1)].map(([p, n]) => `${fmt(n)} × ${buildingLink(p)}`).join(', ')} per level 1 window workshop.</p>
<h2>Trade for profit</h2>
<p>Selling what a workshop makes earns more than selling its inputs. Value added per minute of one level 1 workshop when you sell its output instead of its inputs:</p>
${table(['Building', 'Output sells for (per batch)', 'Inputs would sell for', 'Gain / min'], valueAdded())}
<p class="note">The trader's budget per visit is the limit: a level 1 harbor buys for ${HARBOR_LEVELS[1]!.budget} money per visit, about ${fmt(HARBOR_LEVELS[1]!.budget / ((TRADER_DOCKED_MS + TRADER_AWAY_MS) / 60_000))} per minute. Upgrade the harbor if you sell a lot.</p>
<h2>Rules of thumb</h2>
<ul>
<li>Watch the statistics (<kbd>S</kbd>): a red balance means a chain is short.</li>
<li>Hungry houses pay nothing; keep a food reserve before building more houses.</li>
<li>Strong woodcutters need forest: from level ${levels(MAX_LEVEL).find((l) => perMinute('woodcutter', l) > openReach().cells.filter(([, , d]) => d > 0 && d <= WOODCUTTER_RANGE).length * (60_000 / FOREST_REGROWTH_MS)) ?? MAX_LEVEL} a woodcutter fells faster than its full reach regrows.</li>
<li>The caravan post needs no coast and comes one library level later; its trader brings half the goods.</li>
</ul>`;
  },
};

// --- Build ---------------------------------------------------------------------------------

const BUILDING_PAGES = BUILDING_TYPES.map(buildingPage);
const PAGES_FOR_INDEX = [basicsPage, buildingsPage, goodsPage, chainsPage, peoplePage, researchPage, tradePage, forestryPage, guidePage];
const PAGES: Page[] = [startPage, ...PAGES_FOR_INDEX, ...BUILDING_PAGES];

function searchIndex(): string {
  const items = [
    ...PAGES.map((p) => ({ t: p.title, u: p.file, d: p.blurb })),
    ...GOODS.map((r) => ({ t: RESOURCE_NAMES[r], u: `goods.html#${r}`, d: 'Good' })),
    ...(Object.keys(TECHS) as TechId[]).map((id) => ({ t: TECH_NAMES[id], u: `research.html#${id}`, d: `Research, library ${TECHS[id].library}` })),
  ];
  return `// Generated by manual/build.ts.
const INDEX = ${JSON.stringify(items)};
${readFileSync(join(ROOT, 'manual/search.js'), 'utf8')}`;
}

mkdirSync(join(OUT, 'img'), { recursive: true });
for (const file of Object.keys(ATLASES) as AtlasFile[]) copyFileSync(join(ROOT, 'client/src/assets', file), join(OUT, 'img', file));
copyFileSync(join(ROOT, 'manual/style.css'), join(OUT, 'style.css'));
writeFileSync(join(OUT, 'search.js'), searchIndex());
for (const page of PAGES) writeFileSync(join(OUT, page.file), frame(page));
console.log(`encyclopedia ${VERSION}: ${PAGES.length} pages in ${OUT}`);
