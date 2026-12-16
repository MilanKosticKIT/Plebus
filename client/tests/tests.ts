// The Plebus test page on dev (#73): the manual tests of the new features (tests/manual/) to
// tick off while playing them through. Ticks are stored on the server (/api/tests,
// server/src/manual-tests.ts); a test with every step ticked gets a comment on its ticket.

/** As in ci/manual-tests.ts and server/src/manual-tests.ts (those use Node, this page does not). */
interface ManualTest {
  file: string;
  title: string;
  ticket?: number;
  steps: { id: string; text: string }[];
}

interface ManualTestResults {
  ticks: Record<string, Record<string, { at: string; version: string }>>;
  reported: Record<string, string>;
}

interface View {
  version: string;
  dev: boolean;
  comments: boolean;
  tests: ManualTest[];
  results: ManualTestResults;
}

const ISSUES = 'https://git.milan-kostic.ch/misc/plebus/-/issues/';
const $ = (id: string) => document.getElementById(id)!;
const esc = (s: string) => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
/** `code` in a step's text, the rest escaped. */
const rich = (s: string) => esc(s).replace(/`([^`]+)`/g, '<code>$1</code>');
let view: View | undefined;

function problem(text: string | null): void {
  $('problem').hidden = !text;
  $('problem').textContent = text ?? '';
}

async function load(): Promise<void> {
  const res = await fetch('/api/tests');
  const data = (await res.json().catch(() => ({}))) as View & { error?: string };
  if (!res.ok) {
    problem(data.error ?? `Fehler ${res.status}`);
    $('note').textContent = '';
    return;
  }
  problem(null);
  view = data;
  render();
}

const when = (iso: string) => new Date(iso).toLocaleString('de-CH', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' });

function card(test: ManualTest, v: View): string {
  const ticks = v.results.ticks[test.file] ?? {};
  const done = test.steps.filter((s) => ticks[s.id]).length;
  const reported = v.results.reported[test.file];
  const badge =
    done === test.steps.length
      ? reported
        ? '<span class="badge ok">im Ticket vermerkt</span>'
        : `<span class="badge ok">fertig${v.comments && test.ticket ? ', Kommentar folgt' : ''}</span>`
      : `<span class="badge${done ? ' warn' : ''}">${done} von ${test.steps.length}</span>`;
  const ticket = test.ticket ? ` <a href="${ISSUES}${test.ticket}" target="_blank" rel="noopener">#${test.ticket}</a>` : '';
  const steps = test.steps
    .map((s) => {
      const tick = ticks[s.id];
      return `<li class="${tick ? 'ticked' : ''}"><label>
        <input type="checkbox" data-file="${esc(test.file)}" data-step="${s.id}" ${tick ? 'checked' : ''} />
        <span class="text">${rich(s.text)}</span>
        ${tick ? `<span class="when muted small">abgehakt ${when(tick.at)} auf ${esc(tick.version)}</span>` : ''}
      </label></li>`;
    })
    .join('');
  return `<section class="card${done === test.steps.length ? ' on' : ''}">
    <div class="card-head"><h2>${esc(test.title.replace(/\s*\(#\d+\)\s*$/, ''))}${ticket}</h2><span class="badges">${badge}</span></div>
    <ul class="steps">${steps}</ul>
  </section>`;
}

function render(): void {
  if (!view) return;
  const v = view;
  const finished = (t: ManualTest) => t.steps.every((s) => v.results.ticks[t.file]?.[s.id]);
  const open = v.tests.filter((t) => !finished(t));
  const done = v.tests.filter(finished);
  const steps = v.tests.reduce((n, t) => n + t.steps.length, 0);
  const ticked = v.tests.reduce((n, t) => n + t.steps.filter((s) => v.results.ticks[t.file]?.[s.id]).length, 0);
  $('note').textContent =
    `Build ${v.version} · ${open.length} offen, ${done.length} erledigt · ${ticked} von ${steps} Schritten` +
    (v.comments ? ' · fertige Tests werden nach 2 min im Ticket vermerkt' : ' · Ticket-Kommentare aus (kein GITLAB_TESTS_TOKEN)');
  ($('bar') as HTMLElement).style.width = `${steps ? (100 * ticked) / steps : 0}%`;
  $('open').innerHTML = open.length ? open.map((t) => card(t, v)).join('') : '<p class="muted">Alles getestet. 🎉</p>';
  $('done').innerHTML = done.length ? done.map((t) => card(t, v)).join('') : '<p class="muted">Noch nichts fertig getestet.</p>';
}

document.addEventListener('change', async (e) => {
  const box = e.target as HTMLInputElement;
  if (!box.dataset.step || !view) return;
  const res = await fetch('/api/tests/tick', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'X-Plebus-Admin': '1' },
    body: JSON.stringify({ file: box.dataset.file, step: box.dataset.step, done: box.checked }),
  });
  if (!res.ok) problem(((await res.json().catch(() => ({}))) as { error?: string }).error ?? `Fehler ${res.status}`);
  await load();
});

function showTab(): void {
  const tab = (location.hash || '#offen').slice(1);
  for (const s of document.querySelectorAll<HTMLElement>('[data-tab]')) s.hidden = s.dataset.tab !== tab;
  for (const a of document.querySelectorAll<HTMLAnchorElement>('nav a')) a.classList.toggle('active', a.hash === `#${tab}`);
}
addEventListener('hashchange', showTab);
showTab();
void load();
// Someone else may tick on another device.
setInterval(() => {
  if (!document.hidden) void load();
}, 30_000);
