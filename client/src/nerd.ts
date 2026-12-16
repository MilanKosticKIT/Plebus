// Nerd mode: a panel with what is going on under the hood, for players who like numbers and
// for testing the balance by hand. Toggled with N or in the pause menu, remembered per browser.
// Only reads: the client frame rate, the state messages from the server, and the world the
// client already has.
import {
  HOUSE_INTERVAL_MS,
  RESOURCES,
  RESOURCE_NAMES,
  UPKEEP_INTERVAL_MS,
  BUILDING_NAMES,
  buildingAt,
  economy,
  woodAt,
  storageCapacity,
  terrainAt,
  type Building,
  type Player,
  type Resource,
  type Trader,
  type World,
} from '../../shared/src/index.ts';
import { escapeHtml, setHtml } from './ui.ts';

const KEY = 'plebus.nerd';
/** How often the panel is redrawn; the measurements run every frame. */
const REDRAW_MS = 500;

let on = (() => {
  try {
    return localStorage.getItem(KEY) === '1';
  } catch {
    return false;
  }
})();

export const isNerd = () => on;

export function setNerd(value: boolean): void {
  on = value;
  try {
    localStorage.setItem(KEY, value ? '1' : '0');
  } catch {
    // Private mode: on for this page only.
  }
  document.getElementById('nerd')!.hidden = !value;
  for (const el of document.querySelectorAll<HTMLElement>('[data-nerd-state]')) el.textContent = value ? 'on' : 'off';
  lastDraw = -Infinity;
  stockSamples = [];
}

// --- Measurements --------------------------------------------------------------------------

/** Frame times of the last second, for FPS and the slowest frame. */
const frames: number[] = [];
let lastFrame = performance.now();

/** Called once per animation frame. */
export function nerdFrame(): void {
  const now = performance.now();
  frames.push(now - lastFrame);
  lastFrame = now;
  let sum = frames.reduce((a, b) => a + b, 0);
  while (frames.length > 1 && sum > 1_000) sum -= frames.shift()!;
}

/** State messages of the last few seconds: when they arrived and how big they were. */
const messages: { at: number; bytes: number }[] = [];
let reconnects = 0;

export function nerdMessage(bytes: number): void {
  const now = performance.now();
  messages.push({ at: now, bytes });
  while (messages.length && now - messages[0]!.at > 5_000) messages.shift();
}

export function nerdReconnect(): void {
  reconnects++;
}

/**
 * The player's stock over the last game minute, to measure what really changed: the flows
 * of economy() are an estimate from the buildings' current state, meals and trades come in
 * bursts.
 */
const STOCK_WINDOW_MS = 60_000;
let stockSamples: { time: number; stock: Record<Resource, number> }[] = [];
let sampledFor = '';

function measured(world: World, player: Player): Partial<Record<Resource, number>> {
  const last = stockSamples.at(-1);
  if (sampledFor !== player.id || (last && world.time < last.time)) stockSamples = [];
  sampledFor = player.id;
  if (!last || world.time > last.time) stockSamples.push({ time: world.time, stock: { ...player.stock } });
  while (stockSamples.length > 2 && world.time - stockSamples[1]!.time >= STOCK_WINDOW_MS) stockSamples.shift();
  const first = stockSamples[0]!;
  const span = world.time - first.time;
  // Under 10 s of history says nothing yet.
  if (span < 10_000) return {};
  return Object.fromEntries(RESOURCES.map((r) => [r, ((player.stock[r] - first.stock[r]) / span) * 60_000]));
}

// --- Panel ---------------------------------------------------------------------------------

export interface NerdView {
  world: World;
  player: Player | undefined;
  hover: { x: number; y: number } | undefined;
  selected: Building | undefined;
}

let lastDraw = -Infinity;

const fmt = (n: number, digits = 1) => (Number.isFinite(n) ? n.toFixed(digits) : '–');
const signed = (n: number) => (n > 0.05 ? '+' : '') + fmt(n);

/** m:ss, or h:mm:ss from an hour on. */
function clock(ms: number): string {
  const s = Math.max(0, Math.floor(ms / 1000));
  const h = Math.floor(s / 3600);
  const mm = String(Math.floor((s % 3600) / 60)).padStart(h ? 2 : 1, '0');
  return `${h ? `${h}:` : ''}${mm}:${String(s % 60).padStart(2, '0')}`;
}

const row = (label: string, value: string, cls = '') => `<tr${cls ? ` class="${cls}"` : ''}><th>${label}</th><td>${value}</td></tr>`;

function clientRows(): string {
  const total = frames.reduce((a, b) => a + b, 0);
  const fps = total ? (frames.length * 1000) / total : 0;
  const worst = Math.max(0, ...frames);
  const span = messages.length > 1 ? (messages.at(-1)!.at - messages[0]!.at) / 1000 : 0;
  const rate = span ? (messages.length - 1) / span : 0;
  const bytes = messages.reduce((a, m) => a + m.bytes, 0);
  let gap = 0;
  for (let i = 1; i < messages.length; i++) gap = Math.max(gap, messages[i]!.at - messages[i - 1]!.at);
  const last = messages.at(-1);
  return (
    row('FPS', `${fmt(fps, 0)} <span class="dim">(slowest frame ${fmt(worst, 0)} ms)</span>`, fps < 30 ? 'bad' : '') +
    row('Updates', `${fmt(rate)}/s <span class="dim">(longest gap ${fmt(gap, 0)} ms)</span>`, gap > 1_000 ? 'bad' : '') +
    row('Update size', last ? `${fmt(last.bytes / 1024)} KB <span class="dim">(${fmt(span ? bytes / 1024 / span : 0)} KB/s)</span>` : '–') +
    row('Last update', last ? `${fmt(performance.now() - last.at, 0)} ms ago` : '–') +
    row('Reconnects', String(reconnects), reconnects ? 'warn' : '')
  );
}

function gameRows(world: World, player: Player | undefined): string {
  const mine = player ? world.buildings.filter((b) => b.owner === player.id) : [];
  const houses = mine.filter((b) => b.type === 'house');
  const nextMeal = houses.length ? Math.min(...houses.map((h) => HOUSE_INTERVAL_MS - h.timerMs)) : NaN;
  const upkeep = world.upkeepMs === undefined ? NaN : UPKEEP_INTERVAL_MS - world.upkeepMs;
  const traders = Object.entries(player?.traders ?? {}) as [string, Trader][];
  return (
    row('Game time', `${clock(world.time)} <span class="dim">at ${world.speed}×</span>`) +
    row('Map', `${world.width}×${world.height}, seed ${world.settings.seed}`) +
    row('Buildings', `${mine.length} yours / ${world.buildings.length} all, ${world.players.length} players`) +
    row('Forest cells', `${Object.keys(world.forest).length} changed`) +
    row('Next meal', houses.length ? `in ${fmt(nextMeal / 1000, 0)} s` : '–') +
    row('Next upkeep', Number.isFinite(upkeep) ? `in ${fmt(upkeep / 1000, 0)} s` : '–') +
    (traders.length
      ? traders.map(([route, t]) => row(`Trader ${route}`, `${t.docked ? 'docked, leaves' : 'away, arrives'} in ${clock(t.timerMs)}`)).join('')
      : row('Trader', '–'))
  );
}

function economyRows(world: World, player: Player): string {
  const econ = economy(world, player.id);
  const capacity = storageCapacity(world, player.id);
  const real = measured(world, player);
  const lines = RESOURCES.filter((r) => player.stock[r] > 0 || econ.flows[r].produced > 0 || econ.flows[r].consumed > 0).map((r: Resource) => {
    const { produced, consumed } = econ.flows[r];
    const net = produced - consumed;
    const stock = player.stock[r];
    // When the stock hits a limit at today's rate: full storage, or nothing left.
    let when = '';
    if (net > 0.05 && r !== 'money') when = stock >= capacity ? 'full' : `full in ${clock(((capacity - stock) / net) * 60_000)}`;
    else if (net < -0.05) when = `empty in ${clock((stock / -net) * 60_000)}`;
    const cls = net < -0.05 ? 'bad' : stock >= capacity && r !== 'money' ? 'warn' : '';
    return `<tr class="${cls}"><th>${RESOURCE_NAMES[r]}</th><td>${fmt(produced)}</td><td>${fmt(consumed)}</td><td>${signed(net)}</td><td>${real[r] === undefined ? '–' : signed(real[r])}</td><td>${fmt(stock, 0)}${r === 'money' ? '' : `/${capacity}`}</td><td class="dim">${when}</td></tr>`;
  });
  const status = [
    ['blocked', econ.blocked],
    ['starved', econ.starved],
    ['unpaid', econ.unpaid],
    ['paused', econ.paused],
    ['hungry houses', econ.hungry],
  ]
    .map(([label, n]) => `<span class="${n ? 'warn' : 'dim'}">${n} ${label}</span>`)
    .join(' · ');
  return (
    `<table class="nerd-flows"><thead><tr><th>per min</th><th>made</th><th>used</th><th>net</th><th title="Measured change of the stock over the last game minute">real</th><th>stock</th><th></th></tr></thead><tbody>${lines.join('')}</tbody></table>` +
    `<p>${econ.residents}/${econ.capacity} residents · library ${player.libraryLevel} · ${player.research.length} researched</p>` +
    `<p>${status}</p>`
  );
}

function hoverRows(world: World, hover: NerdView['hover']): string {
  if (!hover) return row('Cell', '–');
  const { x, y } = hover;
  const cell = y * world.width + x;
  const forest = world.forest[cell];
  const wood = terrainAt(world, x, y) === undefined ? 0 : woodAt(world, cell);
  const b = buildingAt(world, x, y);
  return (
    row('Cell', `${x}, ${y} · ${terrainAt(world, x, y) ?? 'off the map'}`) +
    (wood || forest ? row('Forest', `${fmt(wood)} wood${forest?.plantMs ? `, planted, grows in ${clock(forest.plantMs)}` : ''}`) : '') +
    (b ? row('Building', `#${b.id} ${BUILDING_NAMES[b.type]} L${b.level} at ${b.x}, ${b.y}`) : '')
  );
}

/** The selected building's raw fields as the server sends them. */
function selectedRaw(b: Building | undefined): string {
  if (!b) return '';
  const fields = Object.entries(b)
    .filter(([k]) => !['x', 'y', 'owner'].includes(k))
    .map(([k, v]) => `<tr><th>${escapeHtml(k)}</th><td>${escapeHtml(typeof v === 'number' ? fmt(v, Number.isInteger(v) ? 0 : 1) : JSON.stringify(v))}</td></tr>`)
    .join('');
  return `<h4>Selected #${b.id}</h4><table>${fields}</table>`;
}

/** Redraws the panel at most every REDRAW_MS; cheap to call every frame. */
/** What each computer opponent did or saves up for last (#19). */
function botRows(world: World): string {
  const bots = world.players.filter((p) => p.bot);
  if (!bots.length) return '';
  const rows = bots
    .map((p) => `<tr><td>${escapeHtml(p.name)}</td><td>${escapeHtml(p.botPlan ?? 'thinking')}</td></tr>`)
    .join('');
  return `<h4>Computer opponent</h4><table>${rows}</table>`;
}

export function renderNerd(view: NerdView): void {
  if (!on) return;
  const now = performance.now();
  if (now - lastDraw < REDRAW_MS) return;
  lastDraw = now;
  const { world, player } = view;
  setHtml(
    document.getElementById('nerd')!,
    `<h3>Nerd mode <span class="dim">N</span></h3>` +
      `<h4>Client</h4><table>${clientRows()}</table>` +
      `<h4>Game</h4><table>${gameRows(world, player)}</table>` +
      (player ? `<h4>Economy of ${escapeHtml(player.name)}</h4>${economyRows(world, player)}` : '') +
      botRows(world) +
      `<h4>Under the pointer</h4><table>${hoverRows(world, view.hover)}</table>` +
      selectedRaw(view.selected),
  );
}
