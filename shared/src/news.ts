// The news center (#22): what the game tells each person, beyond short toasts. Warnings
// (hungry houses, unpaid upkeep, missing raw goods), the trader's visits and milestones (one's
// own, the rivals', a victory goal in sight). Every message comes once: a warning again only
// after things got better, a milestone never again. Offers and quests (#23, #25) come later
// and lapse after NEWS_OFFER_MS. collectNews runs after every server tick.
// #109: every message has a finer topic; a person chooses which topics to receive (the server
// does not make the others) and deletes messages for good.
import { RECIPES } from './config.ts';
import { regrowingCells } from './forest.ts';
import { BUILDING_NAMES, RESOURCE_NAMES, TECH_NAMES } from './names.ts';
import { population } from './rules.ts';
import { villageNeeds } from './village-trade.ts';
import type { Building, House, NewsItem, NewsKind, NewsMemo, NewsTopic, Player, Producer, Resource, Result, TradeRoute, World } from './types.ts';

/** Messages kept per person. */
export const NEWS_LIMIT = 50;
/** Offers and quests lapse after this much game time. */
export const NEWS_OFFER_MS = 5 * 60_000;
/** Kinds a person may switch off; offers and quests always come. */
export const MUTABLE_NEWS: readonly NewsKind[] = ['warning', 'trader', 'milestone'];

/**
 * The topics (#109) in the order the filters show them, with their kind (icon and group) and
 * whether a person may stop receiving them: the village's offers and quests always come.
 */
export const NEWS_TOPICS: readonly { topic: NewsTopic; kind: NewsKind; name: string; receive: boolean }[] = [
  { topic: 'hungry', kind: 'warning', name: 'Hungry houses', receive: true },
  { topic: 'unpaid', kind: 'warning', name: 'Upkeep not paid', receive: true },
  { topic: 'noOre', kind: 'warning', name: 'Ore used up', receive: true },
  { topic: 'noForest', kind: 'warning', name: 'No forest in reach', receive: true },
  { topic: 'starved', kind: 'warning', name: 'Waiting for ingredients', receive: true },
  { topic: 'traderOwn', kind: 'trader', name: 'Trader at your posts', receive: true },
  { topic: 'traderVillage', kind: 'trader', name: 'Trader of the village', receive: true },
  { topic: 'milestoneOwn', kind: 'milestone', name: 'Your milestones', receive: true },
  { topic: 'milestoneRival', kind: 'milestone', name: 'Rivals’ milestones', receive: true },
  { topic: 'goal', kind: 'milestone', name: 'Victory goal in sight', receive: true },
  { topic: 'village', kind: 'quest', name: 'Village offers and quests', receive: false },
];

/** Topics a person may stop receiving. */
export const RECEIVABLE_TOPICS: readonly NewsTopic[] = NEWS_TOPICS.filter((t) => t.receive).map((t) => t.topic);

/** A message's topic; messages from before #109 have none, so it is told from the kind and text. */
export function newsTopic(n: Pick<NewsItem, 'kind' | 'text' | 'topic'>): NewsTopic {
  if (n.topic) return n.topic;
  const t = n.text;
  switch (n.kind) {
    case 'warning':
      if (t.includes('hungry')) return 'hungry';
      if (t.startsWith('Upkeep not paid')) return 'unpaid';
      if (t.includes('ore veins are empty')) return 'noOre';
      if (t.includes('no forest in reach')) return 'noForest';
      return 'starved';
    case 'trader':
      return t.startsWith('The trader of ') ? 'traderVillage' : 'traderOwn';
    case 'milestone':
      if (t.includes('master builder')) return 'village';
      if (t.includes('goal is in sight') || t.includes('close to the')) return 'goal';
      return /^(Your |Research finished|\d+ residents live in your)/.test(t) ? 'milestoneOwn' : 'milestoneRival';
    default:
      return 'village';
  }
}

/** The topics a person switched off, older saves' switched-off kinds included. */
function offTopics(player: Player): Set<NewsTopic> {
  const off = new Set(player.newsOff ?? []);
  for (const kind of player.newsMuted ?? []) for (const t of NEWS_TOPICS) if (t.kind === kind && t.receive) off.add(t.topic);
  return off;
}

/** Whether the person receives a topic: the server makes no message of a topic switched off. */
export function receivesNews(player: Player, topic: NewsTopic): boolean {
  return !RECEIVABLE_TOPICS.includes(topic) || !offTopics(player).has(topic);
}

const KIND_TOPIC: Record<NewsKind, NewsTopic> = { warning: 'starved', trader: 'traderOwn', milestone: 'milestoneOwn', offer: 'village', quest: 'village' };
/** Residents that count as a milestone, one's own and the rivals'. */
export const PEOPLE_MILESTONES = [50, 100, 250, 500, 1000, 1500];
/** Share of a victory goal that puts it in sight. */
export const GOAL_IN_SIGHT = 0.75;
/** How long a warning's condition must hold before it comes (game time): short dips stay quiet. */
export const WARNING_DELAY_MS = { hungry: 60_000, unpaid: 0, noOre: 0, noForest: 60_000, starved: 120_000 };

const ROUTE_NAMES: Record<TradeRoute, string> = { harbor: 'harbor market', caravan: 'caravan post' };

const centre = (b: Building) => ({ x: b.x + 1, y: b.y + 1 });

function memoOf(player: Player): NewsMemo {
  return (player.newsMemo ??= { nextId: 1, active: [], since: {}, reached: [], docked: {} });
}

/** Adds a message, unless the person switched its topic off (#109); returns its id. */
export function postNews(
  world: World,
  player: Player,
  kind: NewsKind,
  text: string,
  at?: { x: number; y: number },
  expiresAt?: number,
  topic: NewsTopic = KIND_TOPIC[kind],
): number | undefined {
  if (!receivesNews(player, topic)) return undefined;
  const memo = memoOf(player);
  const news = (player.news ??= []);
  const id = memo.nextId++;
  news.push({ id, time: world.time, kind, topic, text, ...(at ? { at } : {}), ...(expiresAt !== undefined ? { expiresAt } : {}) });
  if (news.length > NEWS_LIMIT) news.splice(0, news.length - NEWS_LIMIT);
  return id;
}

/** Takes a message out again, e.g. an offer that was answered. */
export function dropNews(player: Player, id: number | undefined): void {
  if (id !== undefined && player.news) player.news = player.news.filter((n) => n.id !== id);
}

interface Warning {
  key: string;
  topic: NewsTopic;
  delay: number;
  text: string;
  at?: { x: number; y: number };
}

/** What is wrong right now for a person, each with its own key. */
function warnings(world: World, player: Player): Warning[] {
  const own = world.buildings.filter((b) => b.owner === player.id);
  const list: Warning[] = [];
  const hungry = own.filter((b): b is House => b.type === 'house' && b.lastMeal === 'hungry');
  if (hungry.length) {
    list.push({
      key: 'hungry',
      topic: 'hungry',
      delay: WARNING_DELAY_MS.hungry,
      text: `${hungry.length === 1 ? 'A house is' : `${hungry.length} houses are`} hungry: no fish or bread, so no money from ${hungry.length === 1 ? 'it' : 'them'}`,
      at: centre(hungry[0]!),
    });
  }
  const unpaid = own.filter((b) => 'unpaid' in b && b.unpaid);
  if (unpaid.length) {
    list.push({ key: 'unpaid', topic: 'unpaid', delay: WARNING_DELAY_MS.unpaid, text: 'Upkeep not paid: your producers stand still until there is money again', at: centre(unpaid[0]!) });
  }
  for (const b of own) {
    if (!('progressMs' in b)) continue;
    const p = b as Producer;
    if (p.paused) continue;
    if (p.noOre) {
      list.push({ key: `noOre:${p.id}`, topic: 'noOre', delay: WARNING_DELAY_MS.noOre, text: `${BUILDING_NAMES.mine}: its ore veins are empty`, at: centre(p) });
    } else if (p.type === 'woodcutter' && p.slow && !regrowingCells(world, p)) {
      list.push({ key: `noForest:${p.id}`, topic: 'noForest', delay: WARNING_DELAY_MS.noForest, text: `${BUILDING_NAMES.woodcutter}: no forest in reach, it only gathers slowly`, at: centre(p) });
    } else if (p.starved) {
      const missing = (Object.entries(RECIPES[p.type].inputs) as [Resource, number][])
        .filter(([r, n]) => player.stock[r] < n)
        .map(([r]) => RESOURCE_NAMES[r].toLowerCase());
      const what = missing.length ? missing.join(' and ') : 'its ingredients';
      list.push({ key: `starved:${p.id}`, topic: 'starved', delay: WARNING_DELAY_MS.starved, text: `${BUILDING_NAMES[p.type]} waits for ${what}`, at: centre(p) });
    }
  }
  return list;
}

/** Every milestone key a player has reached, with its text for oneself and for the rivals. */
function milestones(world: World, player: Player): { key: string; own: string; rival: string }[] {
  const list: { key: string; own: string; rival: string }[] = [];
  const people = population(world, player.id);
  for (const n of PEOPLE_MILESTONES) {
    if (people >= n) list.push({ key: `people:${n}`, own: `${n} residents live in your town`, rival: `${player.name} has ${n} residents` });
  }
  for (let level = 1; level <= player.libraryLevel; level++) {
    list.push({ key: `library:${level}`, own: `Your library reached level ${level}`, rival: `${player.name}'s library reached level ${level}` });
  }
  const houses = world.buildings.filter((b) => b.owner === player.id && b.type === 'house');
  if (houses.some((h) => h.level >= 3)) list.push({ key: 'citizens', own: 'Your first citizens moved in (house level 3)', rival: `${player.name} has citizens` });
  if (houses.some((h) => h.level >= 5)) list.push({ key: 'patricians', own: 'Your first patricians moved in (house level 5)', rival: `${player.name} has patricians` });
  for (const tech of player.research) list.push({ key: `research:${tech}`, own: `Research finished: ${TECH_NAMES[tech]}`, rival: '' });
  const { peopleGoal, goldGoal } = world.settings;
  if (peopleGoal && people >= peopleGoal * GOAL_IN_SIGHT && people < peopleGoal) {
    list.push({
      key: 'goal:people',
      own: `The people goal is in sight: ${people} of ${peopleGoal} residents`,
      rival: `${player.name} is close to the people goal: ${people} of ${peopleGoal} residents`,
    });
  }
  if (goldGoal && player.stock.money >= goldGoal * GOAL_IN_SIGHT && player.stock.money < goldGoal) {
    list.push({
      key: 'goal:gold',
      own: `The gold goal is in sight: ${Math.floor(player.stock.money)} of ${goldGoal}`,
      rival: `${player.name} is close to the gold goal: ${Math.floor(player.stock.money)} of ${goldGoal}`,
    });
  }
  return list;
}

/** The person's own warnings: new ones come after their delay, gone ones are forgotten. */
function collectWarnings(world: World, player: Player, memo: NewsMemo): void {
  const now = warnings(world, player);
  const keys = new Set(now.map((w) => w.key));
  memo.active = memo.active.filter((k) => keys.has(k));
  for (const k of Object.keys(memo.since)) if (!keys.has(k)) delete memo.since[k];
  for (const w of now) {
    if (memo.active.includes(w.key)) continue;
    const since = (memo.since[w.key] ??= world.time);
    if (world.time - since < w.delay) continue;
    memo.active.push(w.key);
    delete memo.since[w.key];
    postNews(world, player, 'warning', w.text, w.at, undefined, w.topic);
  }
}

/** The trader arrives at or leaves one of the person's trade posts; on leaving, what auto-sell sold. */
function collectTrader(world: World, player: Player, memo: NewsMemo): void {
  // The village's trader (#24): it says what the village needs.
  const village = player.villageTrader;
  if (village && world.village) {
    const was = memo.docked.village ?? false;
    memo.docked.village = village.docked;
    if (village.docked && !was) {
      const needs = villageNeeds(world).map((r) => RESOURCE_NAMES[r].toLowerCase()).join(' and ');
      postNews(world, player, 'trader', `The trader of ${world.village.name} is at your trade post for ${Math.ceil(village.timerMs / 1000)} s: the village needs ${needs}`, undefined, undefined, 'traderVillage');
    }
  }
  for (const route of ['harbor', 'caravan'] as const) {
    const trader = player.traders[route];
    const docked = trader?.docked ?? false;
    const was = memo.docked[route] ?? false;
    memo.docked[route] = docked;
    if (docked === was || !trader) continue;
    const post = world.buildings.find((b) => b.owner === player.id && b.type === route);
    const at = post ? centre(post) : undefined;
    if (docked) {
      postNews(world, player, 'trader', `The trader arrived at your ${ROUTE_NAMES[route]}: ${Math.ceil(trader.timerMs / 1000)} s to trade`, at);
    } else {
      postNews(world, player, 'trader', `The trader left your ${ROUTE_NAMES[route]}`, at);
    }
  }
}

/**
 * Milestones of everyone, told to this person: one's own and the rivals'. The first look at a
 * game (a save from before the news center, a new person) remembers what is reached already
 * without telling it.
 */
function collectMilestones(world: World, player: Player, memo: NewsMemo, first: boolean): void {
  for (const someone of world.players) {
    const self = someone.id === player.id;
    for (const m of milestones(world, someone)) {
      const key = self ? m.key : `${someone.id}:${m.key}`;
      if (memo.reached.includes(key)) continue;
      memo.reached.push(key);
      const text = self ? m.own : m.rival;
      const topic = m.key.startsWith('goal:') ? 'goal' : self ? 'milestoneOwn' : 'milestoneRival';
      if (!first && text) postNews(world, player, 'milestone', text, undefined, undefined, topic);
    }
  }
}

/** Offers and quests that lapsed leave the list. */
function dropLapsed(world: World, player: Player): void {
  if (player.news) player.news = player.news.filter((n) => n.expiresAt === undefined || n.expiresAt > world.time);
}

/** Looks at the game for every person and adds what is new to their news. */
export function collectNews(world: World): void {
  for (const player of world.players) {
    if (player.bot || player.kicked) continue;
    const first = !player.newsMemo;
    const memo = memoOf(player);
    collectWarnings(world, player, memo);
    collectTrader(world, player, memo);
    collectMilestones(world, player, memo, first);
    dropLapsed(world, player);
  }
}

/** The person has seen the news up to this id. */
export function readNews(world: World, playerId: string, upTo: number): Result {
  const player = world.players.find((p) => p.id === playerId);
  if (!player) return { ok: false, error: 'Unknown player' };
  player.newsRead = Math.max(player.newsRead ?? 0, upTo);
  return { ok: true };
}

/** Stores the switched-off topics; older saves' switched-off kinds become topics. */
function setOff(player: Player, off: Set<NewsTopic>): void {
  delete player.newsMuted;
  player.newsOff = RECEIVABLE_TOPICS.filter((t) => off.has(t));
}

/** Switches all topics of a kind off or on again (the clients from before #109). */
export function muteNews(world: World, playerId: string, kind: NewsKind, muted: boolean): Result {
  const player = world.players.find((p) => p.id === playerId);
  if (!player) return { ok: false, error: 'Unknown player' };
  if (!MUTABLE_NEWS.includes(kind)) return { ok: false, error: 'Offers and quests always come' };
  const off = offTopics(player);
  for (const t of NEWS_TOPICS) if (t.kind === kind && t.receive) (muted ? off.add(t.topic) : off.delete(t.topic));
  setOff(player, off);
  return { ok: true };
}

/**
 * Receives a topic again or no more (#109). Switched on again it counts from now on: what
 * happened meanwhile was remembered without a message, so nothing from the past comes.
 */
export function receiveNews(world: World, playerId: string, topic: NewsTopic, on: boolean): Result {
  const player = world.players.find((p) => p.id === playerId);
  if (!player) return { ok: false, error: 'Unknown player' };
  if (!RECEIVABLE_TOPICS.includes(topic)) return { ok: false, error: 'Offers and quests always come' };
  const off = offTopics(player);
  if (on) off.delete(topic);
  else off.add(topic);
  setOff(player, off);
  return { ok: true };
}

/** Deletes messages for good (#109): gone on every device and in the save. */
export function deleteNews(world: World, playerId: string, ids: readonly number[]): Result {
  const player = world.players.find((p) => p.id === playerId);
  if (!player) return { ok: false, error: 'Unknown player' };
  const gone = new Set(ids);
  if (player.news) player.news = player.news.filter((n) => !gone.has(n.id));
  return { ok: true };
}
