// The market of the harbor or caravan post: client/src/market.ts (postToShow, renderMarket,
// logHtml, rulesFrom) as a view model.
import {
  RESOURCES,
  RESOURCE_NAMES,
  TRADE_GOODS,
  TRADE_ROUTES,
  caravanTradesLike,
  caravanOf,
  harborOf,
  storageCapacity,
  tradePostOf,
  traderOffer,
  tradesIn,
  type AutoSell,
  type Player,
  type Resource,
  type TradeRecord,
  type TradeRoute,
} from '../../../shared/src/index.ts';
import { ago } from '../../../client/src/ago.ts';
import type { ClientCore } from './core.ts';
import { bold, good, makeButton, rich, text } from './rich.ts';
import type { Button, MarketGood, MarketView, Part, Rich } from './view.ts';

const TRADED = RESOURCES.filter((r) => TRADE_GOODS[r]);
const STEPS = [1, 10];
const POST_NAMES: Record<TradeRoute, string> = { harbor: 'Harbor market', caravan: 'Caravan post' };

/** The post to show: the chosen one if it stands, else one with its trader here, else any. */
export function postToShow(c: ClientCore, player: Player): TradeRoute | undefined {
  const built = TRADE_ROUTES.filter((r) => tradePostOf(c.world, player.id, r));
  if (c.shownRoute && built.includes(c.shownRoute)) return c.shownRoute;
  return built.find((r) => player.traders[r]?.docked) ?? built[0];
}

function log(trades: TradeRecord[], now: number): Pick<MarketView, 'totals' | 'log'> {
  if (!trades.length) return { totals: null, log: [] };
  const spent = trades.reduce((sum, t) => sum + Math.max(0, -t.money), 0);
  const earned = trades.reduce((sum, t) => sum + Math.max(0, t.money), 0);
  const auto = trades.filter((t) => t.auto).reduce((sum, t) => sum + t.money, 0);
  return {
    totals: rich(`Last ${trades.length} trades: spent `, bold(String(spent)), ' ', good('money'), ' · earned ', bold(String(earned)), ' ', good('money'), auto ? ` (auto-sell ${auto})` : ''),
    log: [...trades].reverse().map((t) => ({
      ago: ago(now - t.time),
      text: rich(`${t.amount > 0 ? 'Bought' : 'Sold'} `, bold(String(Math.abs(t.amount))), ' ', good(t.resource), ` ${RESOURCE_NAMES[t.resource]}`, t.auto ? text(' auto', 'muted') : ''),
      money: rich(`${t.money > 0 ? '+' : '−'}${Math.abs(t.money)} `, good('money')),
      tone: t.money >= 0 ? ('good' as const) : ('bad' as const),
    })),
  };
}

/** The countdown to the trader's next move, ticking in Swift. */
function countdown(c: ClientCore, timerMs: number): Part {
  return { countdown: { untilMs: timerMs, at: c.receivedAt, pace: c.pace() } };
}

export function marketView(c: ClientCore): MarketView | null {
  const player = c.me();
  if (c.book !== 'market' || !player) return null;
  // main.ts renderBook: without a post the book closes.
  if (!harborOf(c.world, player.id) && !caravanOf(c.world, player.id)) return null;
  const capacity = storageCapacity(c.world, player.id);
  const route = postToShow(c, player);
  const post = route && tradePostOf(c.world, player.id, route);
  const trader = route && player.traders[route];
  const base = {
    logTitle: 'Trade log',
    ...log(player.trades, c.world.time),
    logEmpty: 'No trades yet. Buys, sales and automatic sales show up here.',
    hint: 'Prices are fixed; selling pays less than buying. Auto-sell runs whenever a trader arrives, from #1 down, keeps the amount you set and sells at most “max” per visit. Changes apply from the next visit.',
    close: makeButton('market.close', 'Back to the game', true, 'primary'),
    labels: { have: 'Your stock', offer: 'The trader still sells', keep: 'keep', max: 'max', all: 'all' },
  };
  if (!route || !post) {
    return { ...base, title: 'Market', status: rich('Build a harbor market or a caravan post to trade.'), routes: [], goods: [] };
  }
  const docked = trader?.docked === true;
  const status: Rich = docked
    ? rich(text('The trader is here', 'good'), ', leaves in ', countdown(c, trader!.timerMs), ' s · buys for ', bold(String(trader!.budget)), ' ', good('money'), ' more')
    : trader
      ? rich('The trader arrives in ', countdown(c, trader.timerMs), ` s with ${traderOffer(route, post.level).budget} `, good('money'), ' to spend')
      : [];
  // With both posts: switch between their markets; each chip says whether its trader is there.
  const both = TRADE_ROUTES.every((r) => tradePostOf(c.world, player.id, r));
  const routes: Button[] = both
    ? TRADE_ROUTES.map((r) => {
        const b = makeButton(`market.route:${r}`, rich(POST_NAMES[r], player.traders[r]?.docked ? text(' here', 'good') : ''), true, route === r ? 'primary' : 'action');
        return b;
      })
    : [];
  const goods: MarketGood[] = TRADED.map((r) => {
    const good_ = TRADE_GOODS[r]!;
    const open = tradesIn(route, post.level, r);
    const have = `${Math.floor(player.stock[r])}/${capacity}`;
    const row: MarketGood = {
      resource: r,
      name: RESOURCE_NAMES[r],
      have,
      open,
      later: null,
      offer: '–',
      buyPrice: rich(`Buy ${good_.buy}`, good('money')),
      buy: [],
      sellPrice: rich(`Sell ${good_.sell}`, good('money')),
      sell: [],
      auto: null,
    };
    if (!open) {
      const from = route === 'harbor' ? good_.harbor : Math.max(1, good_.harbor - (caravanTradesLike(1) - 1));
      row.later = `From ${route === 'harbor' ? 'harbor' : 'caravan post'} level ${from}`;
      return row;
    }
    const left = docked ? (trader!.stock[r] ?? 0) : 0;
    row.offer = docked ? `${left} left` : '–';
    row.buy = STEPS.map((n) => {
      const ok = docked && n <= left && player.stock.money >= n * good_.buy && player.stock[r] + n <= capacity;
      return makeButton(`market.trade:${r}:${n}`, `+${n}`, ok, 'action');
    });
    row.sell = STEPS.map((n) => {
      const ok = docked && player.stock[r] >= n && n * good_.sell <= trader!.budget;
      return makeButton(`market.trade:${r}:${-n}`, `−${n}`, ok, 'action');
    });
    const index = player.autoSell.findIndex((a) => a.resource === r);
    const rule = player.autoSell[index];
    row.auto = {
      enabled: rule !== undefined,
      toggle: makeButton(`market.auto:${r}`, 'Auto-sell'),
      keep: rule ? String(rule.keep) : '',
      max: rule && rule.max ? String(rule.max) : '',
      order: rule ? `#${index + 1}` : '',
      up: rule && index > 0 ? makeButton(`market.up:${r}`, '↑', true, 'action') : null,
      note: rule && (player.reserve[r] ?? 0) > rule.keep ? `Your reserve of ${player.reserve[r]} applies` : null,
    };
    return row;
  });
  return { ...base, title: `${POST_NAMES[route]} · Level ${post.level}`, status, routes, goods };
}

const clamp = (v: string) => Math.max(0, Math.min(10_000, Math.floor(Number(v) || 0)));

/**
 * market.ts rulesFrom: the rules in the player's order; newly ticked goods go last. The browser
 * reads the rows' inputs; the app gets the one changed value with the event.
 */
export function rulesFrom(
  player: Player,
  changed: Resource,
  edit: { moveUp?: boolean; toggle?: boolean; keep?: string; max?: string },
): AutoSell[] {
  const read = (r: Resource): AutoSell | undefined => {
    const old = player.autoSell.find((a) => a.resource === r);
    const on = r === changed && edit.toggle ? old === undefined : old !== undefined;
    if (!on) return undefined;
    const keep = r === changed && edit.keep !== undefined ? clamp(edit.keep) : (old?.keep ?? 0);
    const max = r === changed && edit.max !== undefined ? clamp(edit.max) : (old?.max ?? 0);
    return { resource: r, keep, max };
  };
  const order = player.autoSell.map((a) => a.resource);
  if (!order.includes(changed)) order.push(changed);
  const i = order.indexOf(changed);
  if (edit.moveUp && i > 0) [order[i - 1], order[i]] = [order[i]!, order[i - 1]!];
  return order.map(read).filter((a): a is AutoSell => a !== undefined);
}
