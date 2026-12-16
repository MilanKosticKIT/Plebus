// The statistics view with the reserves editor: ui.ts renderStats, main.ts renderStatsView.
import { BASIC_RESOURCES, BUILDING_NAMES, BUILDING_TYPES, RESOURCES, RESOURCE_NAMES, economy } from '../../../shared/src/index.ts';
import type { ClientCore } from './core.ts';
import { dot, formatAmount, makeButton, people, rich } from './rich.ts';
import { visibleGoods } from './topbar.ts';
import type { StatsView, Tone } from './view.ts';

const rate = (n: number) => (n === 0 ? '–' : Number.isInteger(n) ? String(n) : n.toFixed(1));

export function statsView(c: ClientCore): StatsView | null {
  if (c.statsFor === null) return null;
  const { world } = c;
  // A player who left the game falls back to oneself.
  const shown = world.players.find((p) => p.id === c.statsFor) ?? c.me();
  if (!shown) return null;
  const economyOf = (id: string) => economy(world, id);
  const e = economyOf(shown.id);
  const shownGoods = RESOURCES.filter((r) => BASIC_RESOURCES.includes(r) || shown.stock[r] > 0 || e.flows[r].produced > 0 || e.flows[r].consumed > 0);
  const problems = [
    e.blocked ? `${e.blocked} waiting for storage` : '',
    e.starved ? `${e.starved} waiting for ingredients` : '',
    e.paused ? `${e.paused} paused` : '',
    e.hungry ? `${e.hungry} ${e.hungry === 1 ? 'house' : 'houses'} hungry` : '',
    e.unpaid ? `${e.unpaid} unpaid: no money for upkeep` : '',
  ].filter(Boolean);
  const owned = BUILDING_TYPES.filter((t) => e.buildings[t].count > 0);
  const mine = shown.id === c.myId;
  return {
    title: 'Statistics',
    players: world.players.map((p) =>
      makeButton(`stats.player:${p.id}`, rich(dot(p.color), `${p.name}${p.id === c.myId ? ' (you)' : ''} `, people(), String(economyOf(p.id).residents)), true, p.id === shown.id ? 'primary' : 'action'),
    ),
    residents: e.residents,
    residentsLabel: 'residents',
    status: problems.length ? problems.map((p) => ({ text: p, tone: 'bad' as Tone })) : [{ text: 'Everything runs', tone: 'good' }],
    columns: ['Stock', 'Made', 'Used', 'Net'],
    rows: shownGoods.map((r) => {
      const { produced, consumed } = e.flows[r];
      const net = produced - consumed;
      const stock = shown.stock[r];
      return {
        resource: r,
        name: RESOURCE_NAMES[r],
        stock: r === 'money' ? formatAmount(Math.floor(stock * 10) / 10) : String(stock),
        cap: r === 'money' ? null : `/${e.capacity}`,
        full: r !== 'money' && stock >= e.capacity,
        made: rate(produced),
        used: rate(consumed),
        net: `${net > 0 ? '+' : ''}${rate(net)}`,
        netTone: net > 0 ? 'good' : net < 0 ? 'bad' : null,
      };
    }),
    buildingsTitle: 'Buildings',
    buildings: owned.map((t) => {
      const { count, levels } = e.buildings[t];
      const level = formatAmount(Math.round((levels / count) * 10) / 10);
      return { type: t, count: `${count}×`, name: BUILDING_NAMES[t], level: `Ø level ${level}`, title: `${BUILDING_NAMES[t]}: ${count}, average level ${level}` };
    }),
    buildingsEmpty: 'No buildings yet.',
    reserves: mine
      ? {
          title: 'Reserves',
          hint: 'Auto-sell never sells below this. Workshops, planting, building and research may use everything; you can still sell by hand.',
          goods: visibleGoods(shown)
            .filter((r) => r !== 'money')
            .map((r) => ({ resource: r, name: RESOURCE_NAMES[r], value: shown.reserve[r] === undefined ? '' : String(shown.reserve[r]) })),
        }
      : null,
    hint: 'Per minute of game time, from what the buildings do right now. Houses eat once a minute, half fish and half bread when they can, and pay 1.5× when they got both.',
    close: makeButton('stats.close', 'Back to the game', true, 'primary'),
  };
}
