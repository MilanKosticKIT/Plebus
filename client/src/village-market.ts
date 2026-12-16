// The NPC village's trader in the market (#24): what the village needs and pays, its fish and
// bread, the player's reputation and the master builder.
import {
  REPUTATION_MAX,
  REPUTATION_PRICE_BONUS,
  VILLAGE_SELLS,
  reputationOf,
  villageNeeds,
  villagePrice,
  type Player,
  type Resource,
  type World,
} from '../../shared/src/index.ts';
import { RESOURCE_ICONS, RESOURCE_NAMES } from './art.ts';
import { setHtml } from './ui.ts';
import { uiIcon } from './ui-art.ts';

const $ = (id: string) => document.getElementById(id)!;
const STEPS = [1, 10];

function row(r: Resource, side: 'buy' | 'sell', price: number, have: number, capacity: number, enabled: (n: number) => boolean, note: string): string {
  const buttons = STEPS.map((n) => {
    const amount = side === 'buy' ? n : -n;
    return `<button type="button" class="action" data-vtrade="${r}:${amount}" ${enabled(n) ? '' : 'disabled'}>${side === 'buy' ? '+' : '−'}${n}</button>`;
  }).join('');
  return `<div class="trade-row">
    <div class="trade-good">${RESOURCE_ICONS[r]}<b>${RESOURCE_NAMES[r]}</b></div>
    <div class="trade-main">
      <span class="have" title="Your stock">${Math.floor(have)}<small>/${capacity}</small></span>
      <span class="offer">${note}</span>
      <span class="price">${side === 'buy' ? 'Buy' : 'Sell'} ${price}${RESOURCE_ICONS.money}</span><span class="btns">${buttons}</span>
    </div>
  </div>`;
}

export function renderVillageMarket(world: World, player: Player, capacity: number): void {
  const section = $('village-market');
  const trader = player.villageTrader;
  section.hidden = !world.village;
  if (!world.village) return;
  const rep = reputationOf(player);
  const bonus = Math.round(REPUTATION_PRICE_BONUS * 100 * (Math.min(rep, REPUTATION_MAX) / REPUTATION_MAX));
  const builder =
    player.masterBuilder === 'ready'
      ? ` · <span class="status-good">${uiIcon('masterBuilder')} master builder ready: “Upgrade free” in a building’s panel</span>`
      : player.masterBuilder === 'used'
        ? ' · master builder came'
        : '';
  setHtml($('village-title'), `${uiIcon('village')} Trader of ${world.village.name}`);
  setHtml(
    $('village-status'),
    `${
      !trader
        ? 'Comes to your trade post once you have one.'
        : trader.docked
          ? `<span class="status-good">Here</span>, leaves in ${Math.ceil(trader.timerMs / 1000)} s · buys for <b>${trader.budget}</b> ${RESOURCE_ICONS.money} more`
          : `Arrives in ${Math.ceil(trader.timerMs / 1000)} s`
    }<br>${uiIcon('reputation')} Reputation <b>${Math.floor(rep)}</b> / ${REPUTATION_MAX}${bonus ? ` · prices ${bonus} % better` : ''}${builder}
    <span class="rep-bar"><i style="width:${Math.min(100, rep)}%"></i></span>`,
  );
  const docked = trader?.docked === true;
  const needs = villageNeeds(world);
  const rows = [
    ...needs.map((r) => {
      const price = villagePrice(r, 'sell', rep);
      return row(r, 'sell', price, player.stock[r], capacity, (n) => docked && player.stock[r] >= n && n * price <= trader!.budget, 'needed');
    }),
    ...VILLAGE_SELLS.map((r) => {
      const price = villagePrice(r, 'buy', rep);
      const left = docked ? (trader!.stock[r] ?? 0) : 0;
      return row(r, 'buy', price, player.stock[r], capacity, (n) => docked && n <= left && player.stock.money >= n * price && player.stock[r] + n <= capacity, docked ? `${left} left` : '–');
    }),
  ];
  setHtml($('village-goods'), rows.join(''));
}

/** Buy and sell buttons of the village's trader. */
export function initVillageMarket(onTrade: (resource: Resource, amount: number) => void): void {
  $('village-goods').addEventListener('click', (e) => {
    const value = (e.target as HTMLElement).closest<HTMLElement>('[data-vtrade]')?.dataset.vtrade;
    if (!value) return;
    const [resource, amount] = value.split(':') as [Resource, string];
    onTrade(resource, Number(amount));
  });
}
