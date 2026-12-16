// The research book: client/src/library.ts (renderResearch, techState, techCard, detailHtml,
// describeTech, missingText) as a view model.
import {
  BUILDING_NAMES,
  BUILDING_TEXT,
  CARAVAN_LEVELS,
  HARBOR_LEVELS,
  IMPROVEMENT_BUILDING,
  IMPROVEMENT_TEXT,
  LIBRARY_LEVELS,
  LIBRARY_MAX_LEVEL,
  RESOURCE_NAMES,
  TECHS,
  TECH_NAMES,
  TRADE_GOODS,
  caravanTradesLike,
  costFor,
  levelLimit,
  libraryOf,
  researchLock,
  type BuildingType,
  type Cost,
  type Player,
  type Resource,
  type TechId,
} from '../../../shared/src/index.ts';
import { TECH_GROUPS } from '../../../client/src/tech-groups.ts';
import type { ClientCore } from './core.ts';
import { button } from './events.ts';
import { bold, costParts, good, makeButton, rich } from './rich.ts';
import type { Chip, ResearchView, Tone } from './view.ts';

type Icon = { building: BuildingType; level: number };

/** What is still missing for a cost, as text: "41 wood and 37 stone". */
export function missingText(cost: Cost, player: Player): string {
  const parts = (Object.entries(cost) as [Resource, number][])
    .filter(([r, n]) => player.stock[r] < n)
    .map(([r, n]) => `${Math.ceil(n - player.stock[r])} ${RESOURCE_NAMES[r].toLowerCase()}`);
  return parts.length > 1 ? `${parts.slice(0, -1).join(', ')} and ${parts.at(-1)}` : (parts[0] ?? '');
}

/** library.ts techIcon; the browser's book icons per level are the buildings' pictures. */
function techIcon(tech: TechId): Icon {
  const unlocks = TECHS[tech].unlocks;
  if ('building' in unlocks) return { building: unlocks.building, level: 1 };
  if ('improvement' in unlocks) return { building: IMPROVEMENT_BUILDING[unlocks.improvement], level: 1 };
  return 'harbor' in unlocks ? { building: 'harbor', level: unlocks.harbor } : { building: 'caravan', level: unlocks.caravan };
}

/** The goods a harbor level adds to the trade. */
const goodsFrom = (level: number) =>
  (Object.entries(TRADE_GOODS) as [Resource, { harbor: number }][]).filter(([, g]) => g.harbor === level).map(([r]) => r);

export function describeTech(tech: TechId): string {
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

const costText = (cost: Cost) =>
  (Object.entries(cost) as [Resource, number][]).map(([r, n]) => `${n} ${RESOURCE_NAMES[r].toLowerCase()}`).join(' · ');

export function techState(c: ClientCore, player: Player, tech: TechId): { state: 'done' | 'open' | 'locked'; text: string } {
  if (player.research.includes(tech)) return { state: 'done', text: 'Researched' };
  const lock = researchLock(c.world, player, tech);
  if (lock) {
    const spec = TECHS[tech];
    return { state: 'locked', text: spec.requires && lock.startsWith('Research') ? `After ${TECH_NAMES[spec.requires]}` : `Library ${spec.library}` };
  }
  return { state: 'open', text: costText(TECHS[tech].cost) };
}

/** The selected research: the chosen one, else the first open one (renderResearch). */
export function selectedTechFor(c: ClientCore, player: Player): TechId {
  const all = TECH_GROUPS.flatMap((g) => g.techs);
  if (!c.selectedTech || !all.includes(c.selectedTech)) {
    c.selectedTech =
      all.find((t) => !player.research.includes(t) && !researchLock(c.world, player, t)) ?? all.find((t) => !player.research.includes(t)) ?? all[0]!;
  }
  return c.selectedTech;
}

function detail(c: ClientCore, player: Player, tech: TechId): ResearchView['detail'] {
  const spec = TECHS[tech];
  const unlocks = spec.unlocks;
  const lock = researchLock(c.world, player, tech);
  const done = player.research.includes(tech);
  const facts: ResearchView['detail']['facts'] = [];
  let buildCost: Cost | undefined;
  if ('harbor' in unlocks || 'caravan' in unlocks) {
    const table = 'harbor' in unlocks ? HARBOR_LEVELS : CARAVAN_LEVELS;
    const n = 'harbor' in unlocks ? unlocks.harbor : unlocks.caravan;
    const level = table[n]!;
    const before = table[n - 1];
    buildCost = level.cost;
    facts.push(
      { value: rich(bold(`${before ? `${before.budget} → ` : ''}${level.budget} `), good('money')), label: 'Trader budget per visit' },
      { value: rich(bold(`+${level.extraSupply} each`)), label: 'Extra goods per visit' },
    );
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
  const note: { text: string; tone: Tone | null } | null = done
    ? null
    : lock
      ? { text: lock, tone: 'bad' }
      : missing
        ? { text: `Missing ${missing}`, tone: 'bad' }
        : { text: 'Finished at once', tone: null };
  return {
    kicker: 'Selected research',
    icon: techIcon(tech),
    title: TECH_NAMES[tech],
    text: describeTech(tech),
    facts,
    requires: rich(`Needs ${needs}.`, buildCost ? [` ${builds} costs `, costParts(buildCost)] : []),
    cost: costParts(spec.cost, player.stock),
    note,
    research: done
      ? makeButton('research.go', 'Researched', false, 'action')
      : makeButton('research.go', 'Research', !lock && !missing, 'primary'),
  };
}

export function researchView(c: ClientCore): ResearchView | null {
  const player = c.me();
  if (c.book !== 'research' || !player) return null;
  const library = libraryOf(c.world, player.id);
  const level = library?.level ?? 0;
  const next = level + 1;
  const stock: Chip[] = (['wood', 'stone', 'money', 'paper'] as Resource[]).map((r) => ({
    icon: good(r),
    amount: String(Math.floor(player.stock[r])),
    cap: null,
    full: false,
    title: `${RESOURCE_NAMES[r]} ${Math.floor(player.stock[r])}`,
  }));
  let upgrade: ResearchView['head']['next'] = null;
  if (library && next <= LIBRARY_MAX_LEVEL) {
    const cost = LIBRARY_LEVELS[next]!.cost;
    const missing = missingText(cost, player);
    upgrade = {
      title: `Upgrade to level ${next}`,
      cost: costParts(cost, player.stock),
      text: `Building levels up to ${levelLimit(next)} · ${LIBRARY_LEVELS[next]!.material}`,
      missing: missing ? `Missing ${missing}` : null,
      upgrade: makeButton('research.upgrade', 'Upgrade', !missing, 'primary'),
    };
  } else if (library) upgrade = { title: 'Highest level', highest: true };
  const selected = selectedTechFor(c, player);
  return {
    kicker: 'Plebus',
    title: 'Research book',
    stock,
    head: {
      icon: { building: 'library', level: Math.max(1, level) },
      title: library ? `Library · Level ${level}` : 'No library',
      text: `Ordinary buildings up to level ${levelLimit(player.libraryLevel)}`,
      next: upgrade,
    },
    tiers: Array.from({ length: LIBRARY_MAX_LEVEL }, (_, i) => {
      const l = i + 1;
      return {
        label: `Level ${l}`,
        icon: { building: 'library' as BuildingType, level: l },
        lines: [`Buildings up to level ${levelLimit(l)}`, LIBRARY_LEVELS[l]!.material],
        state: l === level ? ('current' as const) : l < level ? ('reached' as const) : ('later' as const),
      };
    }),
    groups: TECH_GROUPS.map((g) => ({
      title: g.title,
      techs: g.techs.map((t) => {
        const state = techState(c, player, t);
        return {
          id: t,
          name: TECH_NAMES[t],
          icon: techIcon(t),
          state: state.state,
          stateText: state.text,
          selected: t === selected,
          action: button(`research.pick:${t}`),
        };
      }),
    })),
    detail: detail(c, player, selected),
    close: makeButton('research.close', 'Back to the game', true, 'primary'),
  };
}

