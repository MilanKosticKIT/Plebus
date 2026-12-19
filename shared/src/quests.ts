// Quests of the NPC village (#25): now and then the village asks a player for goods. Offers
// come through the news center and lapse after NEWS_OFFER_MS; an accepted quest is delivered
// from the store with a button, in parts too, before its time is up. It pays money and
// reputation; too late only costs reputation. Kinds: deliver (goods matching the player's
// progress) and emergency (food, quick, mostly reputation). Higher reputation brings offers
// more often and bigger rewards.
import { TRADE_GOODS } from './config.ts';
import { rng } from './mapgen.ts';
import { NEWS_OFFER_MS, dropNews, postNews } from './news.ts';
import { RESOURCE_NAMES } from './names.ts';
import { REPUTATION_MAX, addReputation, reputationOf } from './village-trade.ts';
import type { Player, Quest, Resource, Result, World } from './types.ts';

/** Time between offers at no reputation and at full reputation (game time). */
export const QUEST_INTERVAL_MS = 8 * 60_000;
export const QUEST_INTERVAL_FULL_MS = 4 * 60_000;
/** The first offer comes this long after the player settled. */
export const QUEST_FIRST_MS = 5 * 60_000;
/** Accepted quests a player can have at once. */
export const MAX_ACTIVE_QUESTS = 2;
export const DELIVER_MS = 10 * 60_000;
export const EMERGENCY_MS = 5 * 60_000;
/** Share of offers that are emergencies. */
export const EMERGENCY_SHARE = 0.3;
/** Reward: this many times what the ordinary trader pays for the goods; emergencies pay less money. */
export const DELIVER_PAY_FACTOR = 2;
export const EMERGENCY_PAY_FACTOR = 1;
export const DELIVER_REPUTATION = 8;
export const EMERGENCY_REPUTATION = 15;
/** Rewards grow by up to this share with reputation. */
export const QUEST_REWARD_BONUS = 0.5;
/** Reputation lost when a quest is not delivered in time. */
export const LATE_REPUTATION = 5;

/** Goods a deliver quest may ask for, by the highest library level the player had. */
const GOODS_BY_LIBRARY: readonly Resource[][] = [
  ['wood', 'stone', 'fish', 'bread'],
  ['wood', 'stone', 'boards'],
  ['boards', 'nails', 'paper'],
  ['boards', 'nails', 'paper', 'tiles'],
  ['tiles', 'glass', 'nails', 'paper'],
  ['glass', 'windows', 'tiles'],
];

const bonus = (player: Player) => 1 + QUEST_REWARD_BONUS * (Math.min(REPUTATION_MAX, reputationOf(player)) / REPUTATION_MAX);

/** Time until the next offer: shorter with reputation. */
export function questInterval(player: Player): number {
  const share = Math.min(REPUTATION_MAX, reputationOf(player)) / REPUTATION_MAX;
  return Math.round(QUEST_INTERVAL_MS - (QUEST_INTERVAL_MS - QUEST_INTERVAL_FULL_MS) * share);
}

/** A new offer for the player; the same game, player and time give the same quest. */
export function makeQuest(world: World, player: Player, id: number): Quest {
  const index = world.players.indexOf(player);
  const random = rng((world.settings.seed ^ 0x9e57) + index * 104729 + Math.floor(world.time / 1000));
  const emergency = random() < EMERGENCY_SHARE;
  if (emergency) {
    const resource: Resource = random() < 0.5 ? 'fish' : 'bread';
    const amount = 10 + 5 * Math.floor(random() * 3);
    return {
      id,
      kind: 'emergency',
      state: 'offered',
      resource,
      amount,
      delivered: 0,
      until: world.time + NEWS_OFFER_MS,
      durationMs: EMERGENCY_MS,
      money: Math.round(amount * TRADE_GOODS[resource]!.sell * EMERGENCY_PAY_FACTOR * bonus(player)),
      reputation: Math.round(EMERGENCY_REPUTATION * bonus(player)),
    };
  }
  const goods = GOODS_BY_LIBRARY[Math.min(player.libraryLevel, GOODS_BY_LIBRARY.length - 1)]!;
  const resource = goods[Math.floor(random() * goods.length)]!;
  const amount = (2 + Math.floor(random() * 3)) * (TRADE_GOODS[resource]!.sell >= 9 ? 3 : 10);
  return {
    id,
    kind: 'deliver',
    state: 'offered',
    resource,
    amount,
    delivered: 0,
    until: world.time + NEWS_OFFER_MS,
    durationMs: DELIVER_MS,
    money: Math.round(amount * TRADE_GOODS[resource]!.sell * DELIVER_PAY_FACTOR * bonus(player)),
    reputation: Math.round(DELIVER_REPUTATION * bonus(player)),
  };
}

export function questText(world: World, q: Quest): string {
  const what = `${q.amount} ${RESOURCE_NAMES[q.resource].toLowerCase()}`;
  const village = world.village?.name ?? 'the village';
  const minutes = Math.round(q.durationMs / 60_000);
  return q.kind === 'emergency'
    ? `Emergency in ${village}: ${what} within ${minutes} min, for ${q.money} money and ${q.reputation} reputation`
    : `${village} asks for ${what} within ${minutes} min, for ${q.money} money and ${q.reputation} reputation`;
}

function loseReputation(player: Player, points: number): void {
  player.reputation = Math.max(0, reputationOf(player) - points);
}

/** Offers come, lapse and fall due for every person who settled, while the map has a village. */
export function runQuests(world: World): void {
  if (!world.village) return;
  for (const player of world.players) {
    if (player.bot || player.kicked || !player.home) continue;
    const quests = (player.quests ??= []);
    for (const q of [...quests]) {
      if (world.time < q.until) continue;
      quests.splice(quests.indexOf(q), 1);
      if (q.state === 'active') {
        loseReputation(player, LATE_REPUTATION);
        postNews(world, player, 'quest', `Too late for ${world.village.name}: ${q.delivered} of ${q.amount} ${RESOURCE_NAMES[q.resource].toLowerCase()} came; reputation −${LATE_REPUTATION}`, undefined, undefined, 'village');
      }
    }
    player.nextQuestAt ??= world.time + QUEST_FIRST_MS;
    if (world.time < player.nextQuestAt) continue;
    player.nextQuestAt = world.time + questInterval(player);
    const busy = quests.filter((q) => q.state === 'active').length >= MAX_ACTIVE_QUESTS || quests.some((q) => q.state === 'offered');
    if (busy) continue;
    const quest = makeQuest(world, player, world.nextId++);
    quests.push(quest);
    quest.newsId = postNews(world, player, 'quest', questText(world, quest), undefined, quest.until, 'village');
  }
}

function questOf(world: World, playerId: string, id: number): { player: Player; quest: Quest } | { error: string } {
  const player = world.players.find((p) => p.id === playerId);
  const quest = player?.quests?.find((q) => q.id === id);
  if (!player || !quest) return { error: 'This quest is gone' };
  return { player, quest };
}

/** Takes an offered quest on: its time to deliver starts now. */
export function acceptQuest(world: World, playerId: string, id: number): Result {
  const found = questOf(world, playerId, id);
  if ('error' in found) return { ok: false, error: found.error };
  const { player, quest } = found;
  if (quest.state !== 'offered') return { ok: false, error: 'Already accepted' };
  if (player.quests!.filter((q) => q.state === 'active').length >= MAX_ACTIVE_QUESTS) {
    return { ok: false, error: `At most ${MAX_ACTIVE_QUESTS} quests at a time` };
  }
  quest.state = 'active';
  quest.until = world.time + quest.durationMs;
  dropNews(player, quest.newsId);
  return { ok: true };
}

/** Turns an offer down; no harm done. */
export function declineQuest(world: World, playerId: string, id: number): Result {
  const found = questOf(world, playerId, id);
  if ('error' in found) return { ok: false, error: found.error };
  if (found.quest.state !== 'offered') return { ok: false, error: 'Accepted quests cannot be turned down' };
  found.player.quests = found.player.quests!.filter((q) => q !== found.quest);
  dropNews(found.player, found.quest.newsId);
  return { ok: true };
}

/** Delivers what the store has towards an accepted quest; the last part pays the reward. */
export function deliverQuest(world: World, playerId: string, id: number): Result {
  const found = questOf(world, playerId, id);
  if ('error' in found) return { ok: false, error: found.error };
  const { player, quest } = found;
  if (quest.state !== 'active') return { ok: false, error: 'Accept the quest first' };
  const n = Math.min(Math.floor(player.stock[quest.resource]), quest.amount - quest.delivered);
  if (n <= 0) return { ok: false, error: `No ${RESOURCE_NAMES[quest.resource].toLowerCase()} in store` };
  player.stock[quest.resource] -= n;
  quest.delivered += n;
  if (quest.delivered < quest.amount) return { ok: true };
  player.quests = player.quests!.filter((q) => q !== quest);
  player.stock.money += quest.money;
  addReputation(world, player, quest.reputation);
  postNews(world, player, 'quest', `${world.village?.name ?? 'The village'} thanks you: +${quest.money} money, +${quest.reputation} reputation`, undefined, undefined, 'village');
  return { ok: true };
}
