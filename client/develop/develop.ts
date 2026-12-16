// The merge reports on dev (#74): one tile per merge into develop that Claude wrote up, newest
// first; open one for the whole report and its pictures, tick it as read so it leaves "Neu".
// Talks to /api/reports (server/src/reports.ts); only open in the LAN or VPN.

interface Report {
  id: string;
  mr?: number;
  tickets?: number[];
  title: string;
  summary: string;
  body: string;
  mergedAt: string;
  images: string[];
  readAt?: string;
  comments?: { at: string; by: 'milan' | 'claude'; text: string }[];
}

const GITLAB = 'https://git.milan-kostic.ch/misc/plebus/-/';
const $ = (id: string) => document.getElementById(id)!;
const esc = (s: string) => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
let reports: Report[] = [];
let open: Report | undefined;

function problem(text: string | null): void {
  $('problem').hidden = !text;
  $('problem').textContent = text ?? '';
}

/** Inline Markdown: `code`, **bold**, [text](url), #12 and !34 as links. */
function inline(s: string): string {
  return esc(s)
    .replace(/`([^`]+)`/g, '<code>$1</code>')
    .replace(/\*\*([^*]+)\*\*/g, '<b>$1</b>')
    .replace(/\[([^\]]+)\]\((https?:[^)\s]+)\)/g, '<a href="$2" target="_blank" rel="noopener">$1</a>')
    .replace(/(^|[\s(])#(\d+)\b/g, `$1<a href="${GITLAB}issues/$2" target="_blank" rel="noopener">#$2</a>`)
    .replace(/(^|[\s(])!(\d+)\b/g, `$1<a href="${GITLAB}merge_requests/$2" target="_blank" rel="noopener">!$2</a>`);
}

/** Enough Markdown for a report: headings, lists, paragraphs, pictures of the report by name. */
export function markdown(text: string, imageUrl: (name: string) => string): string {
  const out: string[] = [];
  let list: string[] | undefined;
  let para: string[] = [];
  const flush = () => {
    if (para.length) out.push(`<p>${inline(para.join(' '))}</p>`);
    para = [];
    if (list) out.push(`<ul>${list.map((li) => `<li>${inline(li)}</li>`).join('')}</ul>`);
    list = undefined;
  };
  for (const line of text.split('\n')) {
    const image = line.match(/^!\[([^\]]*)\]\(([a-z0-9_.-]+)\)\s*$/);
    if (image) {
      flush();
      out.push(`<img src="${imageUrl(image[2]!)}" alt="${esc(image[1]!)}" loading="lazy" />`);
    } else if (/^#{1,3} /.test(line)) {
      flush();
      out.push(`<h3>${inline(line.replace(/^#+ /, ''))}</h3>`);
    } else if (/^\s*- /.test(line)) {
      if (para.length) flush();
      (list ??= []).push(line.replace(/^\s*- /, ''));
    } else if (/^\s+\S/.test(line) && list) {
      list[list.length - 1] += ` ${line.trim()}`;
    } else if (!line.trim()) {
      flush();
    } else {
      if (list) flush();
      para.push(line.trim());
    }
  }
  flush();
  return out.join('\n');
}

const imageUrl = (r: Report) => (name: string) => `/api/reports/${r.id}/img/${encodeURIComponent(name)}`;
const date = (iso: string) => new Date(iso).toLocaleString('de-CH', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' });

function tile(r: Report): string {
  const tickets = (r.tickets ?? []).map((t) => `<span class="badge">#${t}</span>`).join('');
  const last = r.comments?.at(-1);
  const talk = last
    ? `<span class="badge ${last.by === 'claude' ? 'ok' : 'warn'}">💬 ${r.comments!.length}${last.by === 'milan' ? ' · wartet auf Claude' : ' · Antwort da'}</span>`
    : '';
  const thumb = r.images[0] ? `<img class="thumb" src="${imageUrl(r)(r.images[0])}" alt="" loading="lazy" />` : '';
  return `<section class="card tile${r.readAt ? '' : ' on'}" data-report="${esc(r.id)}" tabindex="0" role="button">
    <div class="card-head"><h2>${esc(r.title)}</h2><span class="badges">${r.mr ? `<span class="badge info">!${r.mr}</span>` : ''}${tickets}${talk}</span></div>
    ${thumb}
    <p>${inline(r.summary)}</p>
    <span class="muted small">gemergt ${date(r.mergedAt)}${r.readAt ? ` · gelesen ${date(r.readAt)}` : ''}</span>
  </section>`;
}

function render(): void {
  const fresh = reports.filter((r) => !r.readAt);
  const read = reports.filter((r) => r.readAt);
  $('new-count').textContent = fresh.length ? `(${fresh.length})` : '';
  $('note').textContent = reports.length ? `${fresh.length} neu, ${read.length} gelesen` : 'Noch keine Berichte.';
  $('new').innerHTML = fresh.length ? fresh.map(tile).join('') : '<p class="muted">Alles gelesen.</p>';
  $('read').innerHTML = read.length ? read.map(tile).join('') : '<p class="muted">Noch nichts gelesen.</p>';
}

async function load(): Promise<void> {
  const res = await fetch('/api/reports');
  const data = (await res.json().catch(() => ({}))) as { reports?: Report[]; error?: string };
  if (!res.ok) {
    problem(data.error ?? `Fehler ${res.status}`);
    $('note').textContent = '';
    return;
  }
  problem(null);
  reports = data.reports ?? [];
  render();
}

function show(r: Report): void {
  open = r;
  const links = [r.mr ? `<a href="${GITLAB}merge_requests/${r.mr}" target="_blank" rel="noopener">MR !${r.mr}</a>` : '', ...(r.tickets ?? []).map((t) => `<a href="${GITLAB}issues/${t}" target="_blank" rel="noopener">#${t}</a>`)]
    .filter(Boolean)
    .join(' · ');
  const shown = new Set([...r.body.matchAll(/!\[[^\]]*\]\(([a-z0-9_.-]+)\)/g)].map((m) => m[1]));
  const rest = r.images.filter((i) => !shown.has(i));
  $('detail-body').innerHTML = `<h2>${esc(r.title)}</h2>
    <p class="muted small">gemergt ${date(r.mergedAt)}${links ? ` · ${links}` : ''}</p>
    ${markdown(r.body, imageUrl(r))}
    ${rest.length ? `<div class="gallery">${rest.map((i) => `<a href="${imageUrl(r)(i)}" target="_blank" rel="noopener"><img src="${imageUrl(r)(i)}" alt="" loading="lazy" /></a>`).join('')}</div>` : ''}`;
  renderComments(r);
  $('detail-read').textContent = r.readAt ? 'Wieder als neu' : 'Gelesen';
  const dialog = $('detail') as HTMLDialogElement;
  if (!dialog.open) {
    dialog.showModal();
    dialog.querySelector('.detail-scroll')!.scrollTop = 0;
  }
}

function renderComments(r: Report): void {
  $('comments').innerHTML = (r.comments ?? [])
    .map((c) => `<li class="${c.by}"><span class="who">${c.by === 'claude' ? 'Claude' : 'Du'} · ${date(c.at)}</span><p>${esc(c.text)}</p></li>`)
    .join('');
}

$('comment-send').addEventListener('click', async () => {
  const box = $('comment-text') as HTMLTextAreaElement;
  if (!open || !box.value.trim()) return;
  const res = await fetch(`/api/reports/${open.id}/comments`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'X-Plebus-Admin': '1' },
    body: JSON.stringify({ text: box.value, by: 'milan' }),
  });
  const data = (await res.json().catch(() => ({}))) as Report & { error?: string };
  if (!res.ok) return problem(data.error ?? `Fehler ${res.status}`);
  problem(null);
  box.value = '';
  open = data;
  renderComments(data);
  await load();
});

document.addEventListener('click', (e) => {
  const id = (e.target as HTMLElement).closest<HTMLElement>('[data-report]')?.dataset.report;
  const r = reports.find((x) => x.id === id);
  if (r) show(r);
});
document.addEventListener('keydown', (e) => {
  if (e.key !== 'Enter') return;
  const id = (e.target as HTMLElement).closest<HTMLElement>('[data-report]')?.dataset.report;
  const r = reports.find((x) => x.id === id);
  if (r) show(r);
});
$('detail-close').addEventListener('click', () => ($('detail') as HTMLDialogElement).close());
$('detail-read').addEventListener('click', async () => {
  if (!open) return;
  const res = await fetch(`/api/reports/${open.id}/read`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'X-Plebus-Admin': '1' },
    body: JSON.stringify({ read: !open.readAt }),
  });
  if (!res.ok) problem(((await res.json().catch(() => ({}))) as { error?: string }).error ?? `Fehler ${res.status}`);
  ($('detail') as HTMLDialogElement).close();
  await load();
});

function showTab(): void {
  const tab = (location.hash || '#neu').slice(1);
  for (const s of document.querySelectorAll<HTMLElement>('[data-tab]')) s.hidden = s.dataset.tab !== tab;
  for (const a of document.querySelectorAll<HTMLAnchorElement>('nav a')) a.classList.toggle('active', a.hash === `#${tab}`);
}
addEventListener('hashchange', showTab);
showTab();
void load();
setInterval(() => {
  if (!document.hidden) void load();
}, 60_000);
