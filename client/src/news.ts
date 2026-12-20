// The news center (#22): the bell in the top bar with the unread count, and the list of
// messages (shared/src/news.ts makes them on the server). Toasts for what is new.
// #109: a show filter per topic (this device only: hidden messages stay and come back), the
// topics to receive at all (on the server), and deleting messages for good.
import { NEWS_TOPICS, newsTopic, type NewsItem, type NewsKind, type NewsTopic, type Player } from '../../shared/src/index.ts';
import { ago } from './ago.ts';
import { uiEmoji, uiIcon, type UiIcon } from './ui-art.ts';
import { RESOURCE_ICONS, RESOURCE_NAMES } from './art.ts';
import { setHtml, toast } from './ui.ts';

const ICONS: Record<NewsKind, UiIcon> = { warning: 'warning', trader: 'trader', milestone: 'milestone', offer: 'offer', quest: 'quest' };
const KIND_NAMES: Record<NewsKind, string> = { warning: 'Warnings', trader: 'Trader', milestone: 'Milestones', offer: 'Offers', quest: 'Village' };
/** The filter's groups: a heading per kind, its topics below (NEWS_TOPICS order). */
const GROUPS = [...new Set(NEWS_TOPICS.map((t) => t.kind))];

const HIDDEN_KEY = 'plebus.newsHidden';

/** Topics the show filter hides on this device; new topics are shown. */
let hidden = new Set<NewsTopic>(
  (() => {
    try {
      return JSON.parse(localStorage.getItem(HIDDEN_KEY) ?? '[]') as NewsTopic[];
    } catch {
      return [];
    }
  })(),
);

function storeHidden(): void {
  try {
    localStorage.setItem(HIDDEN_KEY, JSON.stringify([...hidden]));
  } catch {
    // Private mode: the filter holds for this page only.
  }
}

/** Shows or hides a topic, or all of them (`all` / `none`). */
export function setShown(topic: NewsTopic | 'all' | 'none', show?: boolean): void {
  if (topic === 'all') hidden = new Set();
  else if (topic === 'none') hidden = new Set(NEWS_TOPICS.map((t) => t.topic));
  else if (show ?? hidden.has(topic)) hidden.delete(topic);
  else hidden.add(topic);
  storeHidden();
}

export const isShown = (n: Pick<NewsItem, 'kind' | 'text' | 'topic'>) => !hidden.has(newsTopic(n));

/** The messages the list shows, newest first: the show filter, without the quest offers above. */
export function shownNews(player: Player): NewsItem[] {
  return [...(player.news ?? [])].filter((n) => !(n.kind === 'quest' && n.expiresAt !== undefined) && isShown(n)).reverse();
}

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

/** Unread messages the show filter lets through. */
export const unread = (player: Player) => (player.news ?? []).filter((n) => n.id > (player.newsRead ?? 0) && isShown(n)).length;

/** The bell's count; empty without unread news. */
export function renderBell(player: Player | undefined): void {
  const count = player ? unread(player) : 0;
  const badge = document.getElementById('news-count')!;
  badge.hidden = count === 0;
  badge.textContent = count > 9 ? '9+' : String(count);
}

let toastedUpTo: number | undefined;

/** A toast for each message that came in since the last state (not for those already there on joining). */
export function toastNew(player: Player | undefined): void {
  if (!player) return;
  const news = player.news ?? [];
  const last = news.at(-1)?.id ?? 0;
  if (toastedUpTo === undefined) {
    toastedUpTo = last;
    return;
  }
  for (const n of news) if (n.id > toastedUpTo && isShown(n)) toast(`${uiEmoji(ICONS[n.kind])} ${n.text}`, n.kind === 'warning' ? 'error' : 'info');
  toastedUpTo = Math.max(toastedUpTo, last);
}

/** A new game or session starts counting again. */
export function resetNewsToasts(): void {
  toastedUpTo = undefined;
}

function item(n: NewsItem, now: number, unreadFrom: number): string {
  const lapses = n.expiresAt !== undefined ? ` · lapses in ${Math.max(0, Math.ceil((n.expiresAt - now) / 60_000))} min` : '';
  const show = n.at ? `<button type="button" class="action" data-news-show="${n.at.x},${n.at.y}">Show</button>` : '';
  return `<li class="news-item news-${n.kind}${n.id > unreadFrom ? ' unread' : ''}">
    <span class="news-icon">${uiIcon(ICONS[n.kind])}</span>
    <span class="news-text">${esc(n.text)}<small>${ago(now - n.time)}${lapses}</small></span>
    <span class="news-btns">${show}<button type="button" class="action news-delete" data-news-delete="${n.id}" title="Delete" aria-label="Delete this message">${uiIcon('trash')}</button></span>
  </li>`;
}

/** The village's quests (#25): offers to take or turn down, accepted ones with progress and Deliver. */
function renderQuests(player: Player, now: number): void {
  const quests = player.quests ?? [];
  setHtml(
    document.getElementById('quests')!,
    quests
      .map((q) => {
        const left = Math.max(0, Math.ceil((q.until - now) / 60_000));
        const what = `${q.amount} ${RESOURCE_ICONS[q.resource]} ${RESOURCE_NAMES[q.resource]}`;
        const reward = `+${q.money} ${RESOURCE_ICONS.money} · +${q.reputation} reputation`;
        const head = `<span class="news-icon">${uiIcon(q.kind === 'emergency' ? 'emergency' : 'quest')}</span>`;
        if (q.state === 'offered') {
          return `<div class="quest">${head}<span class="news-text">${q.kind === 'emergency' ? 'Emergency: ' : ''}${what} within ${Math.round(q.durationMs / 60_000)} min<small>${reward} · offer lapses in ${left} min</small></span>
            <span class="quest-btns"><button type="button" class="action primary-action" data-quest="questAccept:${q.id}">Accept</button><button type="button" class="action" data-quest="questDecline:${q.id}">No</button></span></div>`;
        }
        const have = Math.floor(player.stock[q.resource]);
        return `<div class="quest active">${head}<span class="news-text">${q.delivered} / ${what}<small>${reward} · ${left} min left · ${have} in store</small>
            <span class="rep-bar"><i style="width:${(100 * q.delivered) / q.amount}%"></i></span></span>
          <span class="quest-btns"><button type="button" class="action primary-action" data-quest="questDeliver:${q.id}" ${have > 0 ? '' : 'disabled'}>Deliver</button></span></div>`;
      })
      .join(''),
  );
}

/** Topics the person does not receive (older saves: whole kinds). */
function offTopics(player: Player): Set<NewsTopic> {
  const off = new Set(player.newsOff ?? []);
  for (const kind of player.newsMuted ?? []) for (const t of NEWS_TOPICS) if (t.kind === kind && t.receive) off.add(t.topic);
  return off;
}

/** The filter: Show (chips, this device) and Receive (checkboxes, the server), grouped by kind. */
function renderFilter(player: Player): void {
  setHtml(document.getElementById('news-filter-icon')!, uiIcon('filter'));
  const off = offTopics(player);
  const groups = GROUPS.map((kind) => {
    const topics = NEWS_TOPICS.filter((t) => t.kind === kind);
    const show = topics
      .map((t) => `<button type="button" class="chip${hidden.has(t.topic) ? '' : ' active'}" data-news-show-topic="${t.topic}" aria-pressed="${!hidden.has(t.topic)}">${t.name}</button>`)
      .join('');
    const receive = topics
      .map((t) =>
        t.receive
          ? `<label class="news-kind"><input type="checkbox" data-news-receive="${t.topic}" ${off.has(t.topic) ? '' : 'checked'} /> ${t.name}</label>`
          : `<label class="news-kind"><input type="checkbox" checked disabled /> ${t.name}</label>`,
      )
      .join('');
    return { kind, show, receive };
  });
  setHtml(
    document.getElementById('news-show')!,
    `<div class="news-all"><button type="button" class="action" data-news-show-topic="all">All</button><button type="button" class="action" data-news-show-topic="none">None</button></div>` +
      groups.map((g) => `<div class="news-group"><h4>${uiIcon(ICONS[g.kind])} ${KIND_NAMES[g.kind]}</h4><div class="chips">${g.show}</div></div>`).join(''),
  );
  setHtml(
    document.getElementById('news-kinds')!,
    groups.map((g) => `<div class="news-group"><h4>${uiIcon(ICONS[g.kind])} ${KIND_NAMES[g.kind]}</h4>${g.receive}</div>`).join(''),
  );
}

/** The list, newest first, the filter and what it hides. */
export function renderNews(player: Player, now: number, unreadFrom: number): void {
  renderQuests(player, now);
  // Quest offers stand above with their buttons.
  const news = shownNews(player);
  const all = (player.news ?? []).filter((n) => !(n.kind === 'quest' && n.expiresAt !== undefined)).length;
  setHtml(
    document.getElementById('news-list')!,
    news.length
      ? news.map((n) => item(n, now, unreadFrom)).join('')
      : all
        ? '<li class="hint">The filter hides every message.</li>'
        : player.quests?.length
          ? ''
          : '<li class="hint">No news yet. Warnings, the trader, milestones and the village’s quests show up here.</li>',
  );
  const hiddenCount = all - news.length;
  const status = document.getElementById('news-status')!;
  status.textContent = hiddenCount ? `${hiddenCount} of ${all} hidden by the filter` : '';
  const del = document.getElementById('news-delete-shown') as HTMLButtonElement;
  del.disabled = news.length === 0;
  del.textContent = news.length ? `Delete ${hiddenCount ? 'shown' : 'all'} (${news.length})` : 'Delete all';
  renderFilter(player);
}
