// The harbor market: trade with the docked trader and set what the harbor sells by itself.
import {
  HARBOR_LEVELS,
  RESOURCES,
  TRADE_GOODS,
  type AutoSell,
  type Harbor,
  type Player,
  type Resource,
  type TradeRecord,
} from '../../shared/src/index.ts';
import { RESOURCE_ICONS, RESOURCE_NAMES } from './art.ts';
import { setHtml } from './ui.ts';

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const TRADED = RESOURCES.filter((r) => TRADE_GOODS[r]);
const STEPS = [1, 10];

/** The goods rows are built once per harbor level, so typing in them survives state updates. */
let builtFor = -1;

function buildRows(level: number): void {
  builtFor = level;
  $('market-goods').innerHTML = TRADED.map(
    (r) => `<div class="trade-row" data-r="${r}">
      <div class="trade-good">${RESOURCE_ICONS[r]}<b>${RESOURCE_NAMES[r]}</b></div>
      <div class="trade-main"></div>
      <div class="trade-auto"></div>
    </div>`,
  ).join('');
}

/** Game time as a clock: 4:05, or 1:04:05 after an hour. */
function clock(ms: number): string {
  const s = Math.floor(ms / 1000);
  const mm = String(Math.floor(s / 60) % 60);
  const ss = String(s % 60).padStart(2, '0');
  return s >= 3600 ? `${Math.floor(s / 3600)}:${mm.padStart(2, '0')}:${ss}` : `${mm}:${ss}`;
}

function logHtml(trades: TradeRecord[]): string {
  if (!trades.length) return '<p class="empty">No trades yet. Buys, sales and automatic sales show up here.</p>';
  const spent = trades.reduce((sum, t) => sum + Math.max(0, -t.money), 0);
  const earned = trades.reduce((sum, t) => sum + Math.max(0, t.money), 0);
  const auto = trades.filter((t) => t.auto).reduce((sum, t) => sum + t.money, 0);
  const rows = [...trades]
    .reverse()
    .map((t) => {
      const what = t.amount > 0 ? 'Bought' : 'Sold';
      const cls = t.money >= 0 ? 'status-good' : 'status-bad';
      return `<li><time>${clock(t.time)}</time>
        <span class="what">${what} <b>${Math.abs(t.amount)}</b> ${RESOURCE_ICONS[t.resource]} ${RESOURCE_NAMES[t.resource]}${t.auto ? ' <i class="tag">auto</i>' : ''}</span>
        <span class="money ${cls}">${t.money > 0 ? '+' : '−'}${Math.abs(t.money)} ${RESOURCE_ICONS.money}</span></li>`;
    })
    .join('');
  return `<p class="totals">Last ${trades.length} trades: spent <b>${spent}</b> ${RESOURCE_ICONS.money} · earned <b>${earned}</b> ${RESOURCE_ICONS.money}${auto ? ` (auto-sell ${auto})` : ''}</p>
    <ol class="log">${rows}</ol>`;
}

export function renderMarket(harbor: Harbor, player: Player, capacity: number): void {
  setHtml($('market-log'), logHtml(player.trades));
  if (builtFor !== harbor.level || !$('market-goods').firstElementChild) buildRows(harbor.level);
  const { trader } = harbor;
  setHtml($('market-title'), `Harbor market · Level ${harbor.level}`);
  setHtml(
    $('market-status'),
    trader.docked
      ? `<span class="status-good">The trader is in port</span>, leaves in <span data-k="trader"></span> s · buys for <b>${trader.budget}</b> ${RESOURCE_ICONS.money} more`
      : `The trader arrives in <span data-k="trader"></span> s with ${HARBOR_LEVELS[harbor.level]!.budget} ${RESOURCE_ICONS.money} to spend`,
  );
  for (const row of $('market-goods').querySelectorAll<HTMLElement>('[data-r]')) {
    const r = row.dataset.r as Resource;
    const good = TRADE_GOODS[r]!;
    const open = good.harbor <= harbor.level;
    row.classList.toggle('locked', !open);
    const have = `<span class="have" title="Your stock">${Math.floor(player.stock[r])}<small>/${capacity}</small></span>`;
    if (!open) {
      setHtml(row.querySelector('.trade-main')!, `${have}<span class="later">From harbor level ${good.harbor}</span>`);
      setHtml(row.querySelector('.trade-auto')!, '');
      continue;
    }
    const left = trader.docked ? (trader.stock[r] ?? 0) : 0;
    const buy = STEPS.map((n) => {
      const ok = trader.docked && n <= left && player.stock.money >= n * good.buy && player.stock[r] + n <= capacity;
      return `<button type="button" class="action" data-trade="${n}" ${ok ? '' : 'disabled'}>+${n}</button>`;
    }).join('');
    const sell = STEPS.map((n) => {
      const ok = trader.docked && player.stock[r] >= n && n * good.sell <= trader.budget;
      return `<button type="button" class="action" data-trade="${-n}" ${ok ? '' : 'disabled'}>−${n}</button>`;
    }).join('');
    setHtml(
      row.querySelector('.trade-main')!,
      `${have}
       <span class="offer" title="The trader still sells">${trader.docked ? `${left} left` : '–'}</span>
       <span class="price">Buy ${good.buy}${RESOURCE_ICONS.money}</span><span class="btns">${buy}</span>
       <span class="price">Sell ${good.sell}${RESOURCE_ICONS.money}</span><span class="btns">${sell}</span>`,
    );
    const index = player.autoSell.findIndex((a) => a.resource === r);
    const rule = player.autoSell[index];
    setHtml(
      row.querySelector('.trade-auto')!,
      `<label class="auto-on"><input type="checkbox" data-auto="on" ${rule ? 'checked' : ''} /> Auto-sell</label>
       ${rule ? `<label>keep <input type="number" inputmode="numeric" min="0" max="10000" data-auto="keep" value="${rule.keep}" /></label>
       <label>max <input type="number" inputmode="numeric" min="0" max="10000" data-auto="max" value="${rule.max || ''}" placeholder="all" /></label>
       <span class="order">#${index + 1}${index > 0 ? ' <button type="button" class="action" data-auto="up" title="Sell earlier">↑</button>' : ''}</span>` : ''}`,
    );
  }
}

const clamp = (v: string) => Math.max(0, Math.min(10_000, Math.floor(Number(v) || 0)));

/** Reads the rules back from the rows, in the player's order; newly ticked goods go last. */
function rulesFrom(player: Player, changed: Resource, moveUp: boolean): AutoSell[] {
  const rows = new Map([...$('market-goods').querySelectorAll<HTMLElement>('[data-r]')].map((row) => [row.dataset.r as Resource, row]));
  const read = (r: Resource): AutoSell | undefined => {
    const row = rows.get(r)!;
    if (!row.querySelector<HTMLInputElement>('[data-auto="on"]')?.checked) return undefined;
    const keep = row.querySelector<HTMLInputElement>('[data-auto="keep"]');
    const max = row.querySelector<HTMLInputElement>('[data-auto="max"]');
    const old = player.autoSell.find((a) => a.resource === r);
    return { resource: r, keep: keep ? clamp(keep.value) : (old?.keep ?? 0), max: max ? clamp(max.value) : (old?.max ?? 0) };
  };
  const order = player.autoSell.map((a) => a.resource);
  if (!order.includes(changed)) order.push(changed);
  const i = order.indexOf(changed);
  if (moveUp && i > 0) [order[i - 1], order[i]] = [order[i]!, order[i - 1]!];
  return order.map(read).filter((a): a is AutoSell => a !== undefined);
}

/** Wires the market once: buy and sell buttons, and the auto-sell settings. */
export function initMarket(
  onTrade: (resource: Resource, amount: number) => void,
  onAutoSell: (rules: AutoSell[]) => void,
  player: () => Player | undefined,
): void {
  const goods = $('market-goods');
  goods.addEventListener('click', (e) => {
    const target = e.target as HTMLElement;
    const r = target.closest<HTMLElement>('[data-r]')?.dataset.r as Resource | undefined;
    const amount = Number(target.closest<HTMLElement>('[data-trade]')?.dataset.trade);
    const me = player();
    if (r && amount) onTrade(r, amount);
    else if (r && me && target.closest('[data-auto="up"]')) onAutoSell(rulesFrom(me, r, true));
  });
  goods.addEventListener('change', (e) => {
    const r = (e.target as HTMLElement).closest<HTMLElement>('[data-r]')?.dataset.r as Resource | undefined;
    const me = player();
    if (r && me) onAutoSell(rulesFrom(me, r, false));
  });
}
