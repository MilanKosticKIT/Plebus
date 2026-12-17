// The top bar: ui.ts renderTopBar, visibleGoods, GOOD_GROUPS; main.ts renderPause and the
// speed control.
import {
  BASIC_RESOURCES,
  RECIPES,
  RESOURCES,
  RESOURCE_NAMES,
  SPEEDS,
  isProducer,
  population,
  storageCapacity,
  type Player,
  type Producer,
  type Resource,
} from '../../../shared/src/index.ts';
import type { ClientCore } from './core.ts';
import { button } from './events.ts';
import { bellCount } from './news.ts';
import { dot, formatAmount, good, makeButton, people, rich, text } from './rich.ts';
import type { Chip, GameHud, TopBarView } from './view.ts';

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

export function topBarView(c: ClientCore): TopBarView | null {
  const me = c.me();
  if (!me) return null;
  const { world } = c;
  const capacity = storageCapacity(world, me.id);
  const made = new Set(world.buildings.filter((b) => b.owner === me.id && isProducer(b)).map((b) => RECIPES[(b as Producer).type].output));
  const peopleOf = (id: string) => population(world, id);
  const settings = world.settings;
  const shown = new Set(visibleGoods(me, made));
  const chip = (r: Resource): Chip => {
    const n = me.stock[r];
    if (r === 'money') {
      const amount = formatAmount(Math.floor(n * 10) / 10);
      return {
        icon: good(r),
        amount,
        cap: settings.goldGoal ? `/ ${settings.goldGoal / 1000}k` : null,
        full: false,
        title: settings.goldGoal ? `Money ${amount} (victory at ${settings.goldGoal.toLocaleString('en-US')})` : `Money ${amount}`,
      };
    }
    return { icon: good(r), amount: String(n), cap: `/ ${capacity}`, full: n >= capacity, title: `${RESOURCE_NAMES[r]} ${n} of ${capacity}` };
  };
  const groups = GOOD_GROUPS.flatMap((g) => {
    const goods = g.goods.filter((r) => shown.has(r));
    if (!goods.length) return [];
    const full = goods.some((r) => me.stock[r] >= capacity);
    return [
      {
        id: g.id,
        name: g.name,
        open: c.openGroups.has(g.id),
        full,
        head: { icon: good(goods[0]!), amount: String(goods.length), cap: g.name.split(' ')[0]!, full, title: g.name },
        chips: goods.map(chip),
        toggle: makeButton(`top.group:${g.id}`, g.name),
        state: c.openGroups.has(g.id) ? 'open' : 'closed',
      },
    ];
  });
  const residents = peopleOf(me.id);
  const paused = world.pausedBy !== undefined;
  const isHost = c.host !== undefined && c.host === c.myId;
  const verb = paused ? 'Resume' : 'Pause';
  return {
    me: makeButton('top.me', rich(dot(me.color), me.name)),
    money: chip('money'),
    groups,
    people: {
      icon: people(),
      amount: String(residents),
      cap: settings.peopleGoal ? `/ ${settings.peopleGoal}` : null,
      full: false,
      title: settings.peopleGoal ? `Residents ${residents} (victory at ${settings.peopleGoal})` : `Residents ${residents}`,
    },
    players: world.players
      .filter((p) => p.id !== me.id)
      .map((p) => makeButton(`top.player:${p.id}`, rich(dot(p.color), `${p.name} `, people(), String(peopleOf(p.id))))),
    speed: {
      paused,
      // aria-disabled in the browser: still clickable, it then says who may pause.
      pause: makeButton('top.pause', isHost ? verb : `Only ${c.nameOf(c.host) ?? 'the host'} can ${verb.toLowerCase()} the game`, true),
      canPause: isHost,
      options: SPEEDS.map((s) => ({ label: `${s}×`, title: `Speed ${s}×`, a11y: `Speed ${s} times`, active: s === world.speed, action: button(`top.speed:${s}`) })),
    },
    // index.html #news-btn, between the speed and the statistics (#22).
    news: makeButton('top.news', 'News'),
    newsCount: bellCount(me),
    stats: makeButton('top.stats', 'Statistics'),
    menu: makeButton('top.menu', 'Menu'),
  };
}

/** main.ts renderPause: the banner while the game stands still (#49). */
export function pauseBannerView(c: ClientCore): GameHud['pauseBanner'] {
  const { world } = c;
  if (world.pausedBy === undefined) return null;
  const isHost = c.host !== undefined && c.host === c.myId;
  const by = world.pausedBy === 'admin' ? 'the server admin' : world.pausedBy === c.myId ? 'you' : (c.nameOf(world.pausedBy) ?? 'the host');
  // The browser's hint names the Space key; without a keyboard the Resume button takes its place.
  const hint = isHost ? (c.keyboard ? 'Space to resume' : 'tap Resume') : 'look around, plan';
  return {
    text: rich(`Paused by ${by} `, text(`· ${hint}`, 'muted')),
    resume: isHost ? makeButton('pause.resume', 'Resume', true, 'primary') : null,
  };
}
