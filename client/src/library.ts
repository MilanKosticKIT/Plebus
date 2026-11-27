// The research book: opened from the library. Shows the library level, the level limit
// of ordinary buildings, every research with its state, and the selected one in detail.
import {
  CARAVAN_LEVELS,
  HARBOR_LEVELS,
  LIBRARY_LEVELS,
  LIBRARY_MAX_LEVEL,
  TECHS,
  TRADE_GOODS,
  caravanTradesLike,
  costFor,
  levelLimit,
  researchLock,
  type Building,
  type BuildingType,
  type Cost,
  type Player,
  type Resource,
  type TechId,
  type World,
  BUILDING_TEXT,
  IMPROVEMENT_BUILDING,
  IMPROVEMENT_TEXT,
} from '../../shared/src/index.ts';
import { BUILDING_NAMES, RESOURCE_ICONS, RESOURCE_NAMES, TECH_NAMES } from './art.ts';
import { canAfford, costHtml, setHtml } from './ui.ts';

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;

export interface BookIcons {
  building: Record<BuildingType, string>;
  /** Library levels 1-5, harbor levels 1-5, caravan post levels 1-4. */
  library: string[];
  harbor: string[];
  caravan: string[];
}

const WORKSHOP_TECHS: TechId[] = ['sawmill', 'mine', 'smithy', 'papermill', 'brickworks', 'glassworks', 'windowworks'];
const HARBOR_TECHS: TechId[] = ['coastalTrade', 'quay', 'storageQuay', 'tradingPost', 'merchantGuild'];
const CARAVAN_TECHS: TechId[] = ['caravanPost', 'caravanRoutes', 'caravanserai', 'tradeLeague', 'caravanGuild'];
/** Library level 5: improvements of how buildings work. */
const IMPROVEMENT_TECHS = (Object.keys(TECHS) as TechId[]).filter((t) => 'improvement' in TECHS[t].unlocks);

let selected: TechId | null = null;

/** What is still missing for a cost, as text: "41 wood and 37 stone". */
export function missingText(cost: Cost, player: Player): string {
  const parts = (Object.entries(cost) as [Resource, number][])
    .filter(([r, n]) => player.stock[r] < n)
    .map(([r, n]) => `${Math.ceil(n - player.stock[r])} ${RESOURCE_NAMES[r].toLowerCase()}`);
  return parts.length > 1 ? `${parts.slice(0, -1).join(', ')} and ${parts.at(-1)}` : (parts[0] ?? '');
}

const img = (src: string | undefined) => (src ? `<img src="${src}" alt="" />` : '');

function techIcon(tech: TechId, icons: BookIcons): string {
  const unlocks = TECHS[tech].unlocks;
  if ('building' in unlocks) return img(icons.building[unlocks.building]);
  if ('improvement' in unlocks) return img(icons.building[IMPROVEMENT_BUILDING[unlocks.improvement]]);
  return 'harbor' in unlocks ? img(icons.harbor[unlocks.harbor - 1]) : img(icons.caravan[unlocks.caravan - 1]);
}

/** The goods a harbor level adds to the trade. */
const goodsFrom = (level: number) =>
  (Object.entries(TRADE_GOODS) as [Resource, { harbor: number }][]).filter(([, g]) => g.harbor === level).map(([r]) => r);

function describeTech(tech: TechId): string {
  const unlocks = TECHS[tech].unlocks;
  if ('building' in unlocks) return `Allows the ${BUILDING_NAMES[unlocks.building].toLowerCase()}. ${BUILDING_TEXT[unlocks.building]}`;
  if ('improvement' in unlocks) return IMPROVEMENT_TEXT[unlocks.improvement];
  if ('caravan' in unlocks) {
    const level = unlocks.caravan;
    const trades = goodsFrom(caravanTradesLike(level)).map((r) => RESOURCE_NAMES[r].toLowerCase());
    const first = level === 1 ? `Allows the caravan post: the trader comes by land, for towns away from the sea.` : `Allows the caravan post upgrade to level ${level}.`;
    return `${first}${trades.length ? ` From this level the caravan deals in ${trades.join(', ')}.` : ''}`;
  }
  const level = unlocks.harbor;
  const trades = goodsFrom(level).map((r) => RESOURCE_NAMES[r].toLowerCase());
  const first = level === 1 ? 'Allows the harbor market, where a trader ship calls every few minutes.' : `Allows the harbor upgrade to level ${level}.`;
  return `${first}${trades.length ? ` From this level the trader deals in ${trades.join(', ')}.` : ''}`;
}

function techState(world: World, player: Player, tech: TechId): { cls: string; text: string } {
  if (player.research.includes(tech)) return { cls: 'done', text: 'Researched' };
  const lock = researchLock(world, player, tech);
  if (lock) {
    const spec = TECHS[tech];
    return { cls: 'locked', text: spec.requires && lock.startsWith('Research') ? `After ${TECH_NAMES[spec.requires]}` : `Library ${spec.library}` };
  }
  return { cls: 'open', text: costText(TECHS[tech].cost) };
}

const costText = (cost: Cost) =>
  (Object.entries(cost) as [Resource, number][]).map(([r, n]) => `${n} ${RESOURCE_NAMES[r].toLowerCase()}`).join(' · ');

function techCard(world: World, player: Player, tech: TechId, icons: BookIcons): string {
  const state = techState(world, player, tech);
  const active = tech === selected ? ' selected' : '';
  return `<button type="button" class="tech ${state.cls}${active}" data-tech="${tech}">
    ${techIcon(tech, icons)}<b>${TECH_NAMES[tech]}</b><small>${state.text}</small></button>`;
}

function detailHtml(world: World, player: Player, tech: TechId, icons: BookIcons): string {
  const spec = TECHS[tech];
  const unlocks = spec.unlocks;
  const lock = researchLock(world, player, tech);
  const done = player.research.includes(tech);
  let facts = '';
  let buildCost: Cost | undefined;
  if ('harbor' in unlocks || 'caravan' in unlocks) {
    const table = 'harbor' in unlocks ? HARBOR_LEVELS : CARAVAN_LEVELS;
    const n = 'harbor' in unlocks ? unlocks.harbor : unlocks.caravan;
    const level = table[n]!;
    const before = table[n - 1];
    buildCost = level.cost;
    facts = `<div class="facts">
      <div><b>${before ? `${before.budget} → ` : ''}${level.budget} ${RESOURCE_ICONS.money}</b><small>Trader budget per visit</small></div>
      <div><b>+${level.extraSupply} each</b><small>Extra goods per visit</small></div></div>`;
  } else if ('building' in unlocks) {
    buildCost = costFor(unlocks.building, 1);
  }
  const needs = [`library ${spec.library}`, spec.requires ? TECH_NAMES[spec.requires] : ''].filter(Boolean).join(' and ');
  const builds =
    'harbor' in unlocks
      ? unlocks.harbor === 1 ? 'Building the harbor market' : `Harbor upgrade to level ${unlocks.harbor}`
      : 'caravan' in unlocks
        ? unlocks.caravan === 1 ? 'Building the caravan post' : `Caravan post upgrade to level ${unlocks.caravan}`
        : 'improvement' in unlocks
          ? ''
          : 'Building it';
  const missing = missingText(spec.cost, player);
  const button = done
    ? '<button type="button" class="action" disabled>Researched</button>'
    : `<button type="button" class="primary" data-book="research" ${lock || missing ? 'disabled' : ''}>Research</button>`;
  const note = done ? '' : lock ? `<p class="status-bad">${lock}</p>` : missing ? `<p class="status-bad">Missing ${missing}</p>` : '<p>Finished at once</p>';
  return `<div class="detail-head">${techIcon(tech, icons)}<div><h3>${TECH_NAMES[tech]}</h3><p>${describeTech(tech)}</p></div></div>
    ${facts}
    <p class="requires">Needs ${needs}.${buildCost ? ` ${builds} costs <span class="cost">${costHtml(buildCost)}</span>` : ''}</p>
    <div class="detail-foot"><div><span class="cost">${costHtml(spec.cost, player.stock)}</span>${note}</div>${button}</div>`;
}

export function renderResearch(world: World, player: Player, library: Building | undefined, icons: BookIcons): void {
  const level = library?.level ?? 0;
  const next = level + 1;
  const stock = (['wood', 'stone', 'money', 'paper'] as Resource[])
    .map((r) => `<span title="${RESOURCE_NAMES[r]}">${RESOURCE_ICONS[r]}${Math.floor(player.stock[r])}</span>`)
    .join('');
  setHtml($('book-stock'), stock);

  const upgrade =
    library && next <= LIBRARY_MAX_LEVEL
      ? (() => {
          const cost = LIBRARY_LEVELS[next]!.cost;
          const missing = missingText(cost, player);
          return `<div class="book-next">
            <b>Upgrade to level ${next}</b>
            <span class="cost">${costHtml(cost, player.stock)}</span>
            <small>Building levels up to ${levelLimit(next)} · ${LIBRARY_LEVELS[next]!.material}</small>
            ${missing ? `<small class="status-bad">Missing ${missing}</small>` : ''}
            <button type="button" class="primary" data-book="upgrade" ${missing ? 'disabled' : ''}>Upgrade</button>
          </div>`;
        })()
      : library
        ? '<div class="book-next"><b>Highest level</b></div>'
        : '';
  setHtml(
    $('book-head'),
    `<div class="book-emblem">${img(icons.library[Math.max(0, level - 1)])}</div>
     <div class="book-title"><h3>${library ? `Library · Level ${level}` : 'No library'}</h3>
       <p>Ordinary buildings up to level ${levelLimit(player.libraryLevel)}</p></div>${upgrade}`,
  );

  setHtml(
    $('book-tiers'),
    Array.from({ length: LIBRARY_MAX_LEVEL }, (_, i) => {
      const l = i + 1;
      const cls = l === level ? 'current' : l < level ? 'reached' : '';
      return `<div class="tier ${cls}">${img(icons.library[i])}<div><b>Level ${l}</b><small>Buildings up to level ${levelLimit(l)}</small><small>${LIBRARY_LEVELS[l]!.material}</small></div></div>`;
    }).join(''),
  );

  const all = [...WORKSHOP_TECHS, ...HARBOR_TECHS, ...CARAVAN_TECHS, ...IMPROVEMENT_TECHS];
  if (!selected || !all.includes(selected)) {
    selected = all.find((t) => !player.research.includes(t) && !researchLock(world, player, t)) ?? all.find((t) => !player.research.includes(t)) ?? all[0]!;
  }
  setHtml(
    $('book-list'),
    `<h3>Workshops</h3><div class="tech-grid">${WORKSHOP_TECHS.map((t) => techCard(world, player, t, icons)).join('')}</div>
     <h3>Harbor</h3><div class="tech-grid">${HARBOR_TECHS.map((t) => techCard(world, player, t, icons)).join('')}</div>
     <h3>Caravan</h3><div class="tech-grid">${CARAVAN_TECHS.map((t) => techCard(world, player, t, icons)).join('')}</div>
     <h3>Improvements</h3><div class="tech-grid">${IMPROVEMENT_TECHS.map((t) => techCard(world, player, t, icons)).join('')}</div>`,
  );
  setHtml($('book-detail'), `<h4 class="kicker">Selected research</h4>${detailHtml(world, player, selected, icons)}`);
}

/** Wires the book once: picking an entry, researching it and upgrading the library. */
export function initResearch(onResearch: (tech: TechId) => void, onUpgrade: () => void, rerender: () => void): void {
  $('research').addEventListener('click', (e) => {
    const target = e.target as HTMLElement;
    const tech = target.closest<HTMLElement>('[data-tech]')?.dataset.tech as TechId | undefined;
    if (tech) {
      selected = tech;
      return rerender();
    }
    const action = target.closest<HTMLElement>('[data-book]')?.dataset.book;
    if (action === 'research' && selected) onResearch(selected);
    if (action === 'upgrade') onUpgrade();
  });
}
