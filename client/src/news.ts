// The news center (#22): the bell in the top bar with the unread count, and the list of
// messages (shared/src/news.ts makes them on the server). Toasts for what is new.
import { MUTABLE_NEWS, type NewsItem, type NewsKind, type Player } from '../../shared/src/index.ts';
import { ago } from './ago.ts';
import { uiEmoji, uiIcon, type UiIcon } from './ui-art.ts';
import { RESOURCE_ICONS, RESOURCE_NAMES } from './art.ts';
import { setHtml, toast } from './ui.ts';

const ICONS: Record<NewsKind, UiIcon> = { warning: 'warning', trader: 'trader', milestone: 'milestone', offer: 'offer', quest: 'quest' };
const KIND_NAMES: Record<NewsKind, string> = { warning: 'Warnings', trader: 'Trader', milestone: 'Milestones', offer: 'Offers', quest: 'Quests' };

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

export const unread = (player: Player) => (player.news ?? []).filter((n) => n.id > (player.newsRead ?? 0)).length;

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
  for (const n of news) if (n.id > toastedUpTo) toast(`${uiEmoji(ICONS[n.kind])} ${n.text}`, n.kind === 'warning' ? 'error' : 'info');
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
    ${show}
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

/** The list, newest first, and the switches for the kinds that can be turned off. */
export function renderNews(player: Player, now: number, unreadFrom: number): void {
  renderQuests(player, now);
  // Quest offers stand above with their buttons.
  const news = [...(player.news ?? [])].filter((n) => !(n.kind === 'quest' && n.expiresAt !== undefined)).reverse();
  setHtml(
    document.getElementById('news-list')!,
    news.length
      ? news.map((n) => item(n, now, unreadFrom)).join('')
      : player.quests?.length
        ? ''
        : '<li class="hint">No news yet. Warnings, the trader, milestones and the village’s quests show up here.</li>',
  );
  const muted = new Set(player.newsMuted ?? []);
  setHtml(
    document.getElementById('news-kinds')!,
    MUTABLE_NEWS.map(
      (k) => `<label class="news-kind"><input type="checkbox" data-news-kind="${k}" ${muted.has(k) ? '' : 'checked'} /> ${uiIcon(ICONS[k])} ${KIND_NAMES[k]}</label>`,
    ).join(''),
  );
}
