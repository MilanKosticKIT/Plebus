// The NPC village's trader (#24): it visits each player's trade post (harbor market or caravan
// post) in its own rhythm. It buys what the village needs (two goods that change every
// VILLAGE_NEED_PERIOD_MS) for more than the ordinary trader pays, and sells fish and bread for
// less. Trading with it earns reputation (0 to 100), which makes its prices better still; full
// reputation sends the village's master builder once (one upgrade for free).
import { TRADE_GOODS } from './config.ts';
import { rng } from './mapgen.ts';
import { postNews } from './news.ts';
import { RESOURCE_NAMES } from './names.ts';
import { harborOf, caravanOf, logTrade, storageCapacity } from './rules.ts';
import type { Player, Resource, Result, Trader, World } from './types.ts';

export const VILLAGE_TRADER_FIRST_MS = 3 * 60_000;
export const VILLAGE_TRADER_AWAY_MS = 8 * 60_000;
export const VILLAGE_TRADER_DOCKED_MS = 90_000;
/** The village's needs change this often (game time). */
export const VILLAGE_NEED_PERIOD_MS = 20 * 60_000;
/** Goods the village may need, two at a time. */
export const VILLAGE_NEED_GOODS: readonly Resource[] = ['boards', 'nails', 'paper', 'tiles', 'glass', 'iron', 'windows'];
/** What the village's trader sells. */
export const VILLAGE_SELLS: readonly Resource[] = ['fish', 'bread'];
export const VILLAGE_SUPPLY = 15;
/** Money it brings per visit: a base and more with reputation. */
export const VILLAGE_BUDGET = 200;
export const VILLAGE_BUDGET_PER_REPUTATION = 4;
/** What it pays for a needed good, times the ordinary trader's price; what it asks for food. */
export const VILLAGE_NEED_FACTOR = 1.6;
export const VILLAGE_OFFER_FACTOR = 0.75;
/** Prices get up to this much better at full reputation. */
export const REPUTATION_PRICE_BONUS = 0.2;
export const REPUTATION_MAX = 100;
/** Money traded with the village per point of reputation. */
export const MONEY_PER_REPUTATION = 20;

export const reputationOf = (player: Player) => player.reputation ?? 0;

/** The two goods the village needs now; the same for every player and game time period. */
export function villageNeeds(world: World): Resource[] {
  const period = Math.floor(world.time / VILLAGE_NEED_PERIOD_MS);
  const random = rng((world.settings.seed ^ 0x7e11a9) + period * 7919);
  const pool = [...VILLAGE_NEED_GOODS];
  const first = pool.splice(Math.floor(random() * pool.length), 1)[0]!;
  const second = pool[Math.floor(random() * pool.length)]!;
  return [first, second];
}

/** What the village pays for a needed good (`sell`) or asks for its food (`buy`), with the player's reputation. */
export function villagePrice(resource: Resource, side: 'buy' | 'sell', reputation: number): number {
  const good = TRADE_GOODS[resource]!;
  const bonus = REPUTATION_PRICE_BONUS * (Math.min(REPUTATION_MAX, reputation) / REPUTATION_MAX);
  if (side === 'sell') return Math.round(good.sell * VILLAGE_NEED_FACTOR * (1 + bonus));
  return Math.max(1, Math.round(good.buy * VILLAGE_OFFER_FACTOR * (1 - bonus)));
}

const hasPost = (world: World, player: Player) => Boolean(harborOf(world, player.id) ?? caravanOf(world, player.id));

function arriving(world: World, player: Player): Trader {
  return {
    docked: true,
    timerMs: VILLAGE_TRADER_DOCKED_MS,
    stock: Object.fromEntries(VILLAGE_SELLS.map((r) => [r, VILLAGE_SUPPLY])),
    budget: VILLAGE_BUDGET + Math.floor(reputationOf(player)) * VILLAGE_BUDGET_PER_REPUTATION,
  };
}

/** Moves every player's village trader on; it comes only to players with a trade post and while the map has a village. */
export function runVillageTraders(world: World, dt: number): void {
  if (!world.village) return;
  for (const player of world.players) {
    if (player.bot || !hasPost(world, player)) {
      delete player.villageTrader;
      continue;
    }
    let t = (player.villageTrader ??= { docked: false, timerMs: VILLAGE_TRADER_FIRST_MS, stock: {}, budget: 0 });
    t.timerMs -= dt;
    while (t.timerMs <= 0) {
      const over = t.timerMs;
      t = t.docked ? { docked: false, timerMs: VILLAGE_TRADER_AWAY_MS, stock: {}, budget: 0 } : arriving(world, player);
      t.timerMs += over;
      player.villageTrader = t;
    }
  }
}

/** More reputation (trade, quests #25); full reputation sends the master builder once. */
export function addReputation(world: World, player: Player, points: number): void {
  player.reputation = Math.min(REPUTATION_MAX, reputationOf(player) + points);
  if (player.reputation >= REPUTATION_MAX && !player.masterBuilder) {
    player.masterBuilder = 'ready';
    postNews(world, player, 'milestone', `The village of ${world.village?.name ?? ''} sends you its master builder: one upgrade is free`, undefined, undefined, 'village');
  }
}

/** Buys food from (amount > 0) or sells a needed good to (amount < 0) the village's trader at the player's post. */
export function villageTrade(world: World, playerId: string, resource: Resource, amount: number): Result {
  const player = world.players.find((p) => p.id === playerId);
  if (!player) return { ok: false, error: 'Unknown player' };
  const trader = player.villageTrader;
  if (!world.village || !trader?.docked) return { ok: false, error: "The village's trader is not here" };
  if (!Number.isInteger(amount) || amount === 0) return { ok: false, error: 'Choose an amount' };
  const rep = reputationOf(player);
  if (amount > 0) {
    if (!VILLAGE_SELLS.includes(resource)) return { ok: false, error: `The village does not sell ${RESOURCE_NAMES[resource].toLowerCase()}` };
    const left = trader.stock[resource] ?? 0;
    const price = villagePrice(resource, 'buy', rep) * amount;
    if (amount > left) return { ok: false, error: left ? `The trader has only ${left} left` : 'The trader has sold out' };
    if (player.stock.money < price) return { ok: false, error: 'Not enough money' };
    if (player.stock[resource] + amount > storageCapacity(world, playerId)) return { ok: false, error: 'Not enough storage' };
    player.stock.money -= price;
    player.stock[resource] += amount;
    trader.stock[resource] = left - amount;
    logTrade(world, player, resource, amount, -price, false);
    addReputation(world, player, price / MONEY_PER_REPUTATION);
    return { ok: true };
  }
  const n = -amount;
  if (!villageNeeds(world).includes(resource)) return { ok: false, error: `The village does not need ${RESOURCE_NAMES[resource].toLowerCase()} now` };
  if (player.stock[resource] < n) return { ok: false, error: 'You do not have that many' };
  const price = villagePrice(resource, 'sell', rep) * n;
  if (price > trader.budget) return { ok: false, error: `The trader has only ${trader.budget} money left` };
  player.stock[resource] -= n;
  player.stock.money += price;
  trader.budget -= price;
  logTrade(world, player, resource, -n, price, false);
  addReputation(world, player, price / MONEY_PER_REPUTATION);
  return { ok: true };
}
