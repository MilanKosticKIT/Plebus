// The Plebus admin view (#50): every running game, pause, speed, end, remove players, and the
// saves. Talks to /api/admin/… (server/src/admin.ts); only open in the LAN or VPN.
import type { AdminGame, SaveInfo } from '../../shared/src/index.ts';

const $ = (id: string) => document.getElementById(id)!;
const MAP_TYPES: Record<string, string> = { island: 'Insel', coast: 'Küste', lakes: 'Seen', land: 'Land' };
const SIZES: Record<string, string> = { small: 'klein', medium: 'mittel', large: 'gross', huge: 'riesig' };
const SPEEDS = [1, 2, 5];

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

/** Game time: 1 h 05 min, or 12 min. */
function playTime(ms: number): string {
  const min = Math.floor(ms / 60_000);
  return min >= 60 ? `${Math.floor(min / 60)} h ${String(min % 60).padStart(2, '0')} min` : `${min} min`;
}

function problem(text: string | null): void {
  $('problem').hidden = !text;
  $('problem').textContent = text ?? '';
}

async function api<T>(path: string, method = 'GET', body?: unknown): Promise<T | undefined> {
  const res = await fetch(`/api/admin${path}`, {
    method,
    headers: method === 'GET' ? {} : { 'Content-Type': 'application/json', 'X-Plebus-Admin': '1' },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const data = (await res.json().catch(() => ({}))) as T & { error?: string };
  if (!res.ok) {
    problem(data.error ?? `Fehler ${res.status}`);
    return undefined;
  }
  problem(null);
  return data;
}

function gameCard(g: AdminGame): string {
  const map = `${MAP_TYPES[g.settings.mapType] ?? g.settings.mapType}, ${SIZES[g.settings.mapSize] ?? g.settings.mapSize}, Seed ${g.settings.seed}`;
  const state = g.pausedBy
    ? `<span class="badge warn">pausiert von ${esc(g.pausedBy === 'admin' ? 'Admin' : g.pausedBy)}</span>`
    : '<span class="badge info">läuft</span>';
  const winner = g.winner ? `<span class="badge ok">gewonnen: ${esc(g.winner)}</span>` : '';
  const online = g.players.filter((p) => p.online).length;
  const players = g.players.length
    ? g.players
        .map((p) => {
          const badge = p.kicked ? '<span class="badge bad">entfernt</span>' : p.online ? '<span class="badge ok">online</span>' : '<span class="badge">offline</span>';
          const host = g.host === p.name ? ' <span class="muted small">Spieler 1</span>' : '';
          return `<li class="player">
            <span><i class="dot" style="background:${esc(p.color)}"></i><b>${esc(p.name)}</b>${host} ${badge}</span>
            <span class="meta muted small num">${p.residents} Bewohner · ${p.money} Geld · ${p.buildings} Gebäude</span>
            ${p.kicked ? '' : `<button class="pill secondary" data-kick="${esc(p.id)}" data-name="${esc(p.name)}">Entfernen</button>`}
          </li>`;
        })
        .join('')
    : '<li class="muted">Noch niemand beigetreten</li>';
  return `<section class="card${g.pausedBy ? '' : ' on'}" data-game="${esc(g.id)}">
    <div class="card-head"><h2>${esc(map)}</h2><span class="badges">${state}${winner}</span></div>
    <div class="stats">
      <div><span>Spielzeit</span><strong>${playTime(g.time)}</strong></div>
      <div><span>Spieler online</span><strong>${online} / ${g.players.length}</strong></div>
      <div><span>Zuschauer</span><strong>${g.viewers}</strong></div>
      <div><span>Tempo</span><strong>${g.speed}×</strong></div>
    </div>
    <h3>Spieler</h3>
    <ul class="list">${players}</ul>
    <div class="actions">
      <button class="inline${g.pausedBy ? '' : ' warn'}" data-act="${g.pausedBy ? 'resume' : 'pause'}">${g.pausedBy ? '▶ Fortsetzen' : '⏸ Pausieren'}</button>
      <span class="speed">${SPEEDS.map((s) => `<button class="pill secondary${s === g.speed ? ' active' : ''}" data-speed="${s}">${s}×</button>`).join('')}</span>
      <button class="inline pill" data-act="save">Speichern</button>
      <button class="inline danger" data-act="end">Beenden</button>
    </div>
  </section>`;
}

async function loadGames(): Promise<void> {
  const data = await api<{ games: AdminGame[] }>('/games');
  if (!data) return;
  $('games-note').textContent = data.games.length
    ? `${data.games.length} Spiel${data.games.length === 1 ? '' : 'e'}; aktualisiert sich alle 2 s.`
    : 'Gerade läuft kein Spiel.';
  $('games').innerHTML = data.games.map(gameCard).join('');
}

async function loadSaves(): Promise<void> {
  const data = await api<{ saves: SaveInfo[] }>('/saves');
  if (!data) return;
  $('saves').innerHTML = data.saves.length
    ? data.saves
        .map((s) => {
          const when = new Date(s.savedAt).toLocaleString('de-CH', { timeZone: 'Europe/Zurich', dateStyle: 'short', timeStyle: 'short' });
          const who = s.players.map((p) => esc(p.name)).join(', ') || 'keine Spieler';
          return `<li class="split"><span><b>${esc(s.name)}</b><br /><span class="muted small">${when} · ${playTime(s.time)} · ${who}</span></span>
            <span class="actions" style="margin:0"><button class="pill" data-load="${esc(s.id)}">Laden</button><button class="pill secondary" data-delete="${esc(s.id)}" data-name="${esc(s.name)}">Löschen</button></span></li>`;
        })
        .join('')
    : '<li class="muted">Keine Spielstände</li>';
}

$('games').addEventListener('click', async (e) => {
  const target = e.target as HTMLElement;
  const id = target.closest<HTMLElement>('[data-game]')?.dataset.game;
  if (!id) return;
  const button = target.closest<HTMLElement>('button');
  if (!button) return;
  const path = `/games/${encodeURIComponent(id)}`;
  if (button.dataset.kick) {
    if (!confirm(`${button.dataset.name} aus dem Spiel entfernen? Die Gebäude bleiben stehen.`)) return;
    await api(`${path}/kick`, 'POST', { player: button.dataset.kick });
  } else if (button.dataset.speed) {
    await api(`${path}/speed`, 'POST', { speed: Number(button.dataset.speed) });
  } else if (button.dataset.act === 'pause' || button.dataset.act === 'resume') {
    await api(`${path}/${button.dataset.act}`, 'POST', {});
  } else if (button.dataset.act === 'save') {
    const name = prompt('Name des Spielstands', `Admin ${new Date().toLocaleString('de-CH', { dateStyle: 'short', timeStyle: 'short' })}`);
    if (!name) return;
    if (await api(`${path}/save`, 'POST', { name })) void loadSaves();
  } else if (button.dataset.act === 'end') {
    if (!confirm('Spiel für alle beenden? Es bleibt als Autosave erhalten.')) return;
    await api(`${path}/end`, 'POST', {});
    void loadSaves();
  }
  void loadGames();
});

$('saves').addEventListener('click', async (e) => {
  const button = (e.target as HTMLElement).closest<HTMLElement>('button');
  if (button?.dataset.load) {
    if (await api(`/saves/${encodeURIComponent(button.dataset.load)}/load`, 'POST', {})) {
      location.hash = '#spiele';
      void loadGames();
    }
  } else if (button?.dataset.delete) {
    if (!confirm(`Spielstand „${button.dataset.name}“ löschen?`)) return;
    await api(`/saves/${encodeURIComponent(button.dataset.delete)}`, 'DELETE');
    void loadSaves();
  }
});

function showTab(): void {
  const tab = (location.hash || '#spiele').slice(1);
  for (const s of document.querySelectorAll<HTMLElement>('[data-tab]')) s.hidden = s.dataset.tab !== tab;
  for (const a of document.querySelectorAll<HTMLAnchorElement>('nav a')) a.classList.toggle('active', a.hash === `#${tab}`);
  if (tab === 'spielstaende') void loadSaves();
}
addEventListener('hashchange', showTab);
showTab();
void loadGames();
setInterval(() => {
  // No refresh while a confirm or prompt is open, or the tab is hidden.
  if (!document.hidden) void loadGames();
}, 2000);
