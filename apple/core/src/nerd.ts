// Nerd mode: client/src/nerd.ts. The frame numbers come from Swift (`nerdClient` events);
// messages, stock samples and the sections are the browser's.
import {
  BUILDING_NAMES,
  HOUSE_INTERVAL_MS,
  RESOURCES,
  RESOURCE_NAMES,
  UPKEEP_INTERVAL_MS,
  buildingAt,
  economy,
  storageCapacity,
  terrainAt,
  woodAt,
  type Building,
  type Player,
  type Resource,
  type Trader,
  type World,
} from '../../../shared/src/index.ts';
import type { ClientCore } from './core.ts';
import type { CoreEvent } from './events.ts';
import type { NerdRow, NerdView } from './view.ts';

/** How often the panel is redrawn. */
const REDRAW_MS = 500;
const STOCK_WINDOW_MS = 60_000;

const fmt = (n: number, digits = 1) => (Number.isFinite(n) ? n.toFixed(digits) : '–');
const signed = (n: number) => (n > 0.05 ? '+' : '') + fmt(n);

/** m:ss, or h:mm:ss from an hour on. */
export function clock(ms: number): string {
  const s = Math.max(0, Math.floor(ms / 1000));
  const h = Math.floor(s / 3600);
  const mm = String(Math.floor((s % 3600) / 60)).padStart(h ? 2 : 1, '0');
  return `${h ? `${h}:` : ''}${mm}:${String(s % 60).padStart(2, '0')}`;
}

const row = (label: string, value: string, tone: NerdRow['tone'] = null): NerdRow => ({ label, value, tone });

export class NerdModel {
  private frame: Extract<CoreEvent, { e: 'nerdClient' }> | undefined;
  private readonly messages: { at: number; bytes: number }[] = [];
  private reconnects = 0;
  private memoryWarnings = 0;
  private stockSamples: { time: number; stock: Record<Resource, number> }[] = [];
  private sampledFor = '';
  private lastDraw = -Infinity;

  client(e: Extract<CoreEvent, { e: 'nerdClient' }>): void {
    this.frame = e;
  }

  message(bytes: number, now: number): void {
    this.messages.push({ at: now, bytes });
    while (this.messages.length && now - this.messages[0]!.at > 5_000) this.messages.shift();
  }

  reconnect(): void {
    this.reconnects++;
  }

  memoryWarning(): void {
    this.memoryWarnings++;
  }

  reset(): void {
    this.lastDraw = -Infinity;
    this.stockSamples = [];
  }

  /** Whether the panel is due for a redraw (every 500 ms). */
  due(now: number): boolean {
    if (now - this.lastDraw < REDRAW_MS) return false;
    this.lastDraw = now;
    return true;
  }

  /** The player's stock over the last game minute (nerd.ts measured, sampled with every state). */
  sample(world: World, player: Player | undefined): void {
    if (!player) return;
    const last = this.stockSamples.at(-1);
    if (this.sampledFor !== player.id || (last && world.time < last.time)) this.stockSamples = [];
    this.sampledFor = player.id;
    const latest = this.stockSamples.at(-1);
    if (!latest || world.time > latest.time) this.stockSamples.push({ time: world.time, stock: { ...player.stock } });
    while (this.stockSamples.length > 2 && world.time - this.stockSamples[1]!.time >= STOCK_WINDOW_MS) this.stockSamples.shift();
  }

  private measured(world: World, player: Player): Partial<Record<Resource, number>> {
    const first = this.stockSamples[0];
    if (!first || this.sampledFor !== player.id) return {};
    const span = world.time - first.time;
    // Under 10 s of history says nothing yet.
    if (span < 10_000) return {};
    return Object.fromEntries(RESOURCES.map((r) => [r, ((player.stock[r] - first.stock[r]) / span) * 60_000]));
  }

  private clientRows(now: number): NerdRow[] {
    const f = this.frame;
    const fps = f?.fps ?? 0;
    const msgs = this.messages;
    const span = msgs.length > 1 ? (msgs.at(-1)!.at - msgs[0]!.at) / 1000 : 0;
    const rate = span ? (msgs.length - 1) / span : 0;
    const bytes = msgs.reduce((a, m) => a + m.bytes, 0);
    let gap = 0;
    for (let i = 1; i < msgs.length; i++) gap = Math.max(gap, msgs[i]!.at - msgs[i - 1]!.at);
    const last = msgs.at(-1);
    return [
      row('FPS', `${fmt(fps, 0)} (slowest frame ${fmt(f?.frameMs ?? 0, 0)} ms)`, f && fps < 30 ? 'bad' : null),
      row('Nodes', f ? `${f.nodes}${f.drawCalls !== undefined ? ` · ${f.drawCalls} draw calls` : ''}` : '–'),
      row('Core call', f ? `${fmt(f.jsMs, 1)} ms` : '–'),
      row('Updates', `${fmt(rate)}/s (longest gap ${fmt(gap, 0)} ms)`, gap > 1_000 ? 'bad' : null),
      row('Update size', last ? `${fmt(last.bytes / 1024)} KB (${fmt(span ? bytes / 1024 / span : 0)} KB/s)` : '–'),
      row('Last update', last ? `${fmt(now - last.at, 0)} ms ago` : '–'),
      row('Reconnects', String(this.reconnects), this.reconnects ? 'warn' : null),
      // The app's measured parts (#103), slowest first.
      ...Object.entries(f?.parts ?? {})
        .sort((a, b) => b[1] - a[1])
        .map(([part, ms]) => row(`⏱ ${part}`, `${fmt(ms, 1)} ms`, ms > 8 ? 'bad' : ms > 4 ? 'warn' : null)),
      ...(this.memoryWarnings ? [row('Memory warnings', String(this.memoryWarnings), 'warn')] : []),
    ];
  }

  view(c: ClientCore, now: number): NerdView {
    const { world } = c;
    const player = c.me();
    const sections: NerdView['sections'] = [
      { title: 'Client', rows: this.clientRows(now) },
      { title: 'Game', rows: gameRows(world, player) },
    ];
    if (player) sections.push(this.economySection(world, player));
    // nerd.ts botRows: what each computer opponent did or saves up for last (#19).
    const bots = world.players.filter((p) => p.bot);
    if (bots.length) sections.push({ title: 'Computer opponent', rows: bots.map((p) => ({ label: p.name, value: p.botPlan ?? 'thinking', tone: null })) });
    sections.push({ title: 'Under the finger', rows: hoverRows(world, c.hoverCell) });
    const b = c.selected();
    if (b) sections.push({ title: `Selected #${b.id}`, rows: selectedRaw(b) });
    return { title: 'Nerd mode', sections };
  }

  private economySection(world: World, player: Player): NerdView['sections'][number] {
    const econ = economy(world, player.id);
    const capacity = storageCapacity(world, player.id);
    const real = this.measured(world, player);
    const rows = RESOURCES.filter((r) => player.stock[r] > 0 || econ.flows[r].produced > 0 || econ.flows[r].consumed > 0).map((r: Resource) => {
      const { produced, consumed } = econ.flows[r];
      const net = produced - consumed;
      const stock = player.stock[r];
      // When the stock hits a limit at today's rate: full storage, or nothing left.
      let when = '';
      if (net > 0.05 && r !== 'money') when = stock >= capacity ? 'full' : `full in ${clock(((capacity - stock) / net) * 60_000)}`;
      else if (net < -0.05) when = `empty in ${clock((stock / -net) * 60_000)}`;
      const tone: NerdRow['tone'] = net < -0.05 ? 'bad' : stock >= capacity && r !== 'money' ? 'warn' : null;
      const realRate = real[r];
      return {
        cells: [RESOURCE_NAMES[r], fmt(produced), fmt(consumed), signed(net), realRate === undefined ? '–' : signed(realRate), `${fmt(stock, 0)}${r === 'money' ? '' : `/${capacity}`}`, when],
        tone,
      };
    });
    const status = (
      [
        ['blocked', econ.blocked],
        ['starved', econ.starved],
        ['unpaid', econ.unpaid],
        ['paused', econ.paused],
        ['hungry houses', econ.hungry],
      ] as const
    )
      .map(([label, n]) => `${n} ${label}`)
      .join(' · ');
    return {
      title: `Economy of ${player.name}`,
      rows: [],
      table: { head: ['per min', 'made', 'used', 'net', 'real', 'stock', ''], rows },
      notes: [`${econ.residents}/${econ.capacity} residents · library ${player.libraryLevel} · ${player.research.length} researched`, status],
    };
  }
}

function gameRows(world: World, player: Player | undefined): NerdRow[] {
  const mine = player ? world.buildings.filter((b) => b.owner === player.id) : [];
  const houses = mine.filter((b) => b.type === 'house');
  const nextMeal = houses.length ? Math.min(...houses.map((h) => HOUSE_INTERVAL_MS - h.timerMs)) : NaN;
  const upkeep = world.upkeepMs === undefined ? NaN : UPKEEP_INTERVAL_MS - world.upkeepMs;
  const traders = Object.entries(player?.traders ?? {}) as [string, Trader][];
  return [
    row('Game time', `${clock(world.time)} at ${world.speed}×`),
    row('Map', `${world.width}×${world.height}, seed ${world.settings.seed}`),
    row('Buildings', `${mine.length} yours / ${world.buildings.length} all, ${world.players.length} players`),
    row('Forest cells', `${Object.keys(world.forest).length} changed`),
    row('Next meal', houses.length ? `in ${fmt(nextMeal / 1000, 0)} s` : '–'),
    row('Next upkeep', Number.isFinite(upkeep) ? `in ${fmt(upkeep / 1000, 0)} s` : '–'),
    ...(traders.length
      ? traders.map(([route, t]) => row(`Trader ${route}`, `${t.docked ? 'docked, leaves' : 'away, arrives'} in ${clock(t.timerMs)}`))
      : [row('Trader', '–')]),
  ];
}

function hoverRows(world: World, hover: { x: number; y: number } | undefined): NerdRow[] {
  if (!hover) return [row('Cell', '–')];
  const { x, y } = hover;
  const cell = y * world.width + x;
  const forest = world.forest[cell];
  const wood = terrainAt(world, x, y) === undefined ? 0 : woodAt(world, cell);
  const b = buildingAt(world, x, y);
  return [
    row('Cell', `${x}, ${y} · ${terrainAt(world, x, y) ?? 'off the map'}`),
    ...(wood || forest ? [row('Forest', `${fmt(wood)} wood${forest?.plantMs ? `, planted, grows in ${clock(forest.plantMs)}` : ''}`)] : []),
    ...(b ? [row('Building', `#${b.id} ${BUILDING_NAMES[b.type]} L${b.level} at ${b.x}, ${b.y}`)] : []),
  ];
}

/** The selected building's raw fields as the server sends them. */
function selectedRaw(b: Building): NerdRow[] {
  return Object.entries(b)
    .filter(([k]) => !['x', 'y', 'owner'].includes(k))
    .map(([k, v]) => row(k, typeof v === 'number' ? fmt(v, Number.isInteger(v) ? 0 : 1) : JSON.stringify(v)));
}
