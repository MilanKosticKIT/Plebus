// The news center (#22) and the village's quests (#25): client/src/news.ts (renderBell, toastNew,
// renderNews, renderQuests) as a view model. The toasts and the read mark live in core.ts.
import { MUTABLE_NEWS, RESOURCE_NAMES, type NewsItem, type NewsKind, type Player, type Quest } from '../../../shared/src/index.ts';
import { ago } from '../../../client/src/ago.ts';
import { uiEmoji, type UiIcon } from '../../../client/src/ui-icons.ts';
import type { ClientCore } from './core.ts';
import { button } from './events.ts';
import { good, makeButton, rich, text } from './rich.ts';
import type { NewsEntry, NewsView, QuestCard } from './view.ts';

/** news.ts ICONS and KIND_NAMES. */
export const NEWS_ICONS: Record<NewsKind, UiIcon> = { warning: 'warning', trader: 'trader', milestone: 'milestone', offer: 'offer', quest: 'quest' };
const KIND_NAMES: Record<NewsKind, string> = { warning: 'Warnings', trader: 'Trader', milestone: 'Milestones', offer: 'Offers', quest: 'Quests' };

export const unread = (player: Player) => (player.news ?? []).filter((n) => n.id > (player.newsRead ?? 0)).length;

/** The bell's count; null without unread news. */
export function bellCount(player: Player | undefined): string | null {
  const count = player ? unread(player) : 0;
  return count === 0 ? null : count > 9 ? '9+' : String(count);
}

/** A kind from a newer server has no icon here: a plain newspaper instead of "undefined" (#104). */
const newsIcon = (kind: NewsKind) => (NEWS_ICONS[kind] ? uiEmoji(NEWS_ICONS[kind]) : '📰');

/** news.ts toastNew: the text of a new message's toast. */
export const newsToast = (n: NewsItem) => `${newsIcon(n.kind)} ${n.text}`;

function entry(n: NewsItem, now: number, unreadFrom: number): NewsEntry {
  const lapses = n.expiresAt !== undefined ? ` · lapses in ${Math.max(0, Math.ceil((n.expiresAt - now) / 60_000))} min` : '';
  return {
    id: n.id,
    kind: n.kind,
    icon: newsIcon(n.kind),
    text: n.text,
    small: `${ago(now - n.time)}${lapses}`,
    unread: n.id > unreadFrom,
    show: n.at ? makeButton(`news.show:${n.at.x},${n.at.y}`, 'Show', true, 'action') : null,
  };
}

/** news.ts renderQuests. */
function quest(q: Quest, player: Player, now: number): QuestCard {
  const left = Math.max(0, Math.ceil((q.until - now) / 60_000));
  const what = rich(`${q.amount} `, good(q.resource), ` ${RESOURCE_NAMES[q.resource]}`);
  const reward = rich(`+${q.money} `, good('money'), ` · +${q.reputation} reputation`);
  const icon = uiEmoji(q.kind === 'emergency' ? 'emergency' : 'quest');
  if (q.state === 'offered') {
    return {
      id: q.id,
      icon,
      text: rich(q.kind === 'emergency' ? 'Emergency: ' : '', what, ` within ${Math.round(q.durationMs / 60_000)} min`),
      small: rich(reward, ` · offer lapses in ${left} min`),
      progress: null,
      buttons: [makeButton(`news.quest:questAccept:${q.id}`, 'Accept', true, 'primaryAction'), makeButton(`news.quest:questDecline:${q.id}`, 'No', true, 'action')],
    };
  }
  const have = Math.floor(player.stock[q.resource]);
  return {
    id: q.id,
    icon,
    text: rich(`${q.delivered} / `, what),
    small: rich(reward, ` · ${left} min left · ${have} in store`),
    progress: q.delivered / q.amount,
    buttons: [makeButton(`news.quest:questDeliver:${q.id}`, 'Deliver', have > 0, 'primaryAction')],
  };
}

/** news.ts renderNews: the list, newest first, and the switches for the kinds that can be turned off. */
export function newsView(c: ClientCore): NewsView | null {
  const player = c.me();
  if (c.newsUnreadFrom === null || !player) return null;
  const now = c.world.time;
  const quests = (player.quests ?? []).map((q) => quest(q, player, now));
  // Quest offers stand above with their buttons.
  const items = [...(player.news ?? [])].filter((n) => !(n.kind === 'quest' && n.expiresAt !== undefined)).reverse();
  const muted = new Set(player.newsMuted ?? []);
  return {
    title: 'News',
    quests,
    items: items.map((n) => entry(n, now, c.newsUnreadFrom!)),
    empty: items.length || quests.length ? null : 'No news yet. Warnings, the trader, milestones and the village’s quests show up here.',
    kinds: MUTABLE_NEWS.map((k) => ({ kind: k, label: rich(text(`${uiEmoji(NEWS_ICONS[k])} ${KIND_NAMES[k]}`)), on: !muted.has(k), action: button(`news.mute:${k}`) })),
    hint: 'Each warning comes once and again only after things got better. Offers and quests always come.',
    close: makeButton('news.close', 'Back to the game', true, 'primary'),
  };
}
