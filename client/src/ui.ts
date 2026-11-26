import {
  BOTH_FOODS_MULTIPLIER,
  BUILDING_TYPES,
  HOUSE_INTERVAL_MS,
  MAX_LEVEL,
  MONEY_PER_RESIDENT,
  PRODUCES,
  RESOURCES,
  costFor,
  houseCapacity,
  productionMs,
  warehouseCapacity,
  type Building,
  type BuildingType,
  type Cost,
  type Economy,
  type GameSettings,
  type Player,
  type Resource,
  type Stock,
} from '../../shared/src/index.ts';
import { BUILDING_NAMES, PEOPLE_ICON, RESOURCE_ICONS, RESOURCE_NAMES } from './art.ts';

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
/**
 * A finger is the main input: no hover, no keyboard. A coarse pointer, or a touch screen
 * without a fine pointer (some browsers report neither); a laptop with a touch screen
 * keeps its keyboard hints. Sets html.touch for the CSS (.key-hint, .for-touch).
 */
export const TOUCH =
  matchMedia('(pointer: coarse)').matches || (navigator.maxTouchPoints > 0 && !matchMedia('(pointer: fine)').matches);
document.documentElement.classList.toggle('touch', TOUCH);

export const escapeHtml = (s: string) =>
  s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);

/** Replaces an element's HTML only when it changed, so hovered or clicked elements survive updates. */
export function setHtml(el: Element, html: string): void {
  const node = el as HTMLElement;
  if (node.dataset.html === html) return;
  node.innerHTML = html;
  node.dataset.html = html;
}

export const formatAmount = (n: number) => (Number.isInteger(n) ? String(n) : n.toFixed(1));

export function costHtml(cost: Cost, stock?: Stock): string {
  return (Object.entries(cost) as [Resource, number][])
    .map(([r, n]) => {
      const short = stock && stock[r] < n ? ' class="short"' : '';
      return `<span${short} title="${RESOURCE_NAMES[r]}">${RESOURCE_ICONS[r]}${n}</span>`;
    })
    .join('');
}

const canAfford = (cost: Cost, stock: Stock) => (Object.entries(cost) as [Resource, number][]).every(([r, n]) => stock[r] >= n);

/** Resources with storage limits, money towards the gold goal and residents towards the people goal. */
export function renderTopBar(
  me: Player,
  players: Player[],
  capacity: number,
  peopleOf: (playerId: string) => number,
  settings: GameSettings,
): void {
  const people = peopleOf(me.id);
  setHtml(
    $('me'),
    `<button type="button" class="player" data-player="${me.id}" title="Your statistics"><span class="dot" style="background:${me.color}"></span>${escapeHtml(me.name)}</button>`,
  );
  const resources = RESOURCES.map((r) => {
    const n = me.stock[r];
    if (r === 'money') {
      const goal = settings.goldGoal ? `<span class="cap">/ ${settings.goldGoal}</span>` : '';
      const title = settings.goldGoal ? `Money (victory at ${settings.goldGoal})` : 'Money';
      return `<div class="res" title="${title}">${RESOURCE_ICONS[r]}<b>${formatAmount(Math.floor(n * 10) / 10)}</b>${goal}</div>`;
    }
    const full = n >= capacity ? ' full' : '';
    return `<div class="res${full}" title="${RESOURCE_NAMES[r]}">${RESOURCE_ICONS[r]}<b>${n}</b><span class="cap">/ ${capacity}</span></div>`;
  }).join('');
  const peopleGoal = settings.peopleGoal ? `<span class="cap">/ ${settings.peopleGoal}</span>` : '';
  const peopleTitle = settings.peopleGoal ? `Residents (victory at ${settings.peopleGoal})` : 'Residents';
  setHtml($('resources'), `${resources}<div class="res" title="${peopleTitle}">${PEOPLE_ICON}<b>${people}</b>${peopleGoal}</div>`);
  const others = players
    .filter((p) => p.id !== me.id)
    .map(
      (p) =>
        `<button type="button" class="player" data-player="${p.id}" title="${escapeHtml(p.name)}: ${peopleOf(p.id)} residents. Click for statistics"><i class="dot" style="background:${p.color}"></i>${escapeHtml(p.name)} ${PEOPLE_ICON}${peopleOf(p.id)}</button>`,
    )
    .join('');
  setHtml($('players'), others);
}

/** Building pictures as data URLs, made once by the scene (createBuildBar). */
let buildingIcons: Record<BuildingType, string> | undefined;

/** Builds the build bar once; updateBuildBar keeps it current. */
export function createBuildBar(icons: Record<BuildingType, string>, onPick: (type: BuildingType) => void): void {
  buildingIcons = icons;
  const bar = $('buildbar');
  bar.innerHTML = BUILDING_TYPES.map(
    (type, i) => `
      <button class="card-btn" data-type="${type}" title="${BUILDING_NAMES[type]} (key ${i + 1})">
        <span class="key">${i + 1}</span>
        <img src="${icons[type]}" alt="" />
        <div class="name">${BUILDING_NAMES[type]}</div>
        <div class="cost"></div>
      </button>`,
  ).join('');
  bar.addEventListener('click', (e) => {
    const btn = (e.target as HTMLElement).closest<HTMLElement>('[data-type]');
    if (btn) onPick(btn.dataset.type as BuildingType);
  });
  // When the bar is wider than the screen (phones), fade the edge that has more cards behind it.
  const hint = () => {
    bar.classList.toggle('more-left', bar.scrollLeft > 2);
    bar.classList.toggle('more-right', bar.scrollLeft + bar.clientWidth < bar.scrollWidth - 2);
  };
  bar.addEventListener('scroll', hint, { passive: true });
  new ResizeObserver(hint).observe(bar);
}

export function updateBuildBar(stock: Stock, placing: BuildingType | null): void {
  for (const btn of $('buildbar').querySelectorAll<HTMLElement>('[data-type]')) {
    const type = btn.dataset.type as BuildingType;
    const cost = costFor(type, 1);
    btn.classList.toggle('active', type === placing);
    btn.classList.toggle('poor', !canAfford(cost, stock));
    setHtml(btn.querySelector('.cost')!, costHtml(cost, stock));
  }
}

export type PanelAction = 'upgrade' | 'toggle' | 'demolish';

function describe(b: Building, capacity: number): [string, string][] {
  if (b.type === 'warehouse') {
    return [
      ['Adds storage', `+${warehouseCapacity(b.level)}`],
      ['Your storage', `${capacity} each`],
    ];
  }
  if (b.type === 'house') {
    const meal = {
      none: 'Not yet',
      hungry: '<span class="status-bad">Hungry: no money</span>',
      'one-kind': `<span class="status-good">${MONEY_PER_RESIDENT} money each</span>`,
      'both-kinds': `<span class="status-good">${MONEY_PER_RESIDENT * BOTH_FOODS_MULTIPLIER} money each</span>`,
    }[b.lastMeal];
    return [
      ['Residents', `${b.residents} / ${houseCapacity(b.level)}`],
      ['Eats', '1 fish or bread each'],
      ['Next meal', `in <span data-k="countdown"></span> s`],
      ['Last meal', meal],
    ];
  }
  const status = b.paused
    ? 'Paused'
    : b.blocked
      ? '<span class="status-bad">Storage full</span>'
      : '<span class="status-good">Working</span>';
  return [
    ['Produces', `1 ${RESOURCE_NAMES[PRODUCES[b.type]].toLowerCase()} / ${productionMs(b.level) / 1000} s`],
    ['Status', status],
  ];
}

export function renderPanel(
  b: Building | undefined,
  owner: Player | undefined,
  me: Player | undefined,
  capacity: number,
  confirmDemolish: boolean,
): void {
  const panel = $('panel');
  if (!b || !owner) {
    panel.hidden = true;
    setHtml(panel, '');
    return;
  }
  panel.hidden = false;
  const mine = me?.id === owner.id;
  const rows = describe(b, capacity)
    .map(([k, v]) => `<dt>${k}</dt><dd>${v}</dd>`)
    .join('');
  let actions = '';
  if (mine && me) {
    const upgrade =
      b.level < MAX_LEVEL
        ? `<button class="action" data-action="upgrade" ${canAfford(costFor(b.type, b.level + 1), me.stock) ? '' : 'disabled'}>
             Upgrade <span class="cost">${costHtml(costFor(b.type, b.level + 1), me.stock)}</span></button>`
        : // Keep the button in place, so a fast extra click does not land on Demolish.
          `<button class="action" data-action="upgrade" disabled>Max level reached</button>`;
    const toggle =
      b.type !== 'house' && b.type !== 'warehouse'
        ? `<button class="action" data-action="toggle">${b.paused ? 'Resume' : 'Pause'} <span class="cost key-hint">P</span></button>`
        : '';
    actions = `<div class="actions">${upgrade}${toggle}<button class="action danger" data-action="demolish">${confirmDemolish ? `${TOUCH ? 'Tap' : 'Click'} again to demolish` : 'Demolish'}</button></div>`;
  }
  const html = `
    <h2>${BUILDING_NAMES[b.type]} · Level ${b.level}/${MAX_LEVEL}</h2>
    <div class="owner"><span class="dot" style="background:${owner.color}"></span>${escapeHtml(owner.name)}${mine ? ' (you)' : ''}</div>
    <dl>${rows}</dl>${actions}`;
  setHtml(panel, html);
}

/** Updates the per-frame parts of the panel (the house countdown). */
export function tickPanel(b: Building | undefined, elapsedMs: number): void {
  const el = $('panel').querySelector('[data-k="countdown"]');
  if (el && b?.type === 'house') el.textContent = String(Math.max(0, Math.ceil((HOUSE_INTERVAL_MS - b.timerMs - elapsedMs) / 1000)));
}

export function toast(message: string, kind: 'error' | 'info' = 'error'): void {
  const el = document.createElement('div');
  el.className = kind === 'info' ? 'toast info' : 'toast';
  el.textContent = message;
  $('toasts').append(el);
  setTimeout(() => el.remove(), 3000);
}

export function showTip(text: string | undefined, x: number, y: number): void {
  const tip = $('tip');
  tip.hidden = !text;
  if (!text) return;
  tip.textContent = text;
  tip.style.left = `${x}px`;
  tip.style.top = `${y}px`;
}

const rate = (n: number) => (n === 0 ? '–' : Number.isInteger(n) ? String(n) : n.toFixed(1));

/** The statistics view: a chip per player, then the chosen player's economy. */
export function renderStats(players: Player[], shown: Player, myId: string | undefined, economyOf: (id: string) => Economy): void {
  setHtml(
    $('stats-players'),
    players
      .map((p) => {
        const active = p.id === shown.id ? ' active' : '';
        const you = p.id === myId ? ' (you)' : '';
        return `<button type="button" class="chip${active}" data-player="${p.id}"><i class="dot" style="background:${p.color}"></i>${escapeHtml(p.name)}${you} ${PEOPLE_ICON}${economyOf(p.id).residents}</button>`;
      })
      .join(''),
  );

  const e = economyOf(shown.id);
  const rows = RESOURCES.map((r) => {
    const { produced, consumed } = e.flows[r];
    const net = produced - consumed;
    const stock = shown.stock[r];
    const full = r !== 'money' && stock >= e.capacity;
    const stockCell = r === 'money' ? formatAmount(Math.floor(stock * 10) / 10) : `${stock}<span class="cap">/${e.capacity}</span>`;
    const netClass = net > 0 ? 'status-good' : net < 0 ? 'status-bad' : '';
    return `<tr>
      <th scope="row">${RESOURCE_ICONS[r]}<span class="name">${RESOURCE_NAMES[r]}</span></th>
      <td class="${full ? 'status-bad' : ''}">${stockCell}</td>
      <td>${rate(produced)}</td>
      <td>${rate(consumed)}</td>
      <td class="${netClass}">${net > 0 ? '+' : ''}${rate(net)}</td>
    </tr>`;
  }).join('');

  const problems = [
    e.blocked ? `${e.blocked} waiting for storage` : '',
    e.paused ? `${e.paused} paused` : '',
    e.hungry ? `${e.hungry} ${e.hungry === 1 ? 'house' : 'houses'} hungry` : '',
  ].filter(Boolean);
  const status = problems.length
    ? problems.map((p) => `<span class="chip status-bad">${p}</span>`).join('')
    : '<span class="chip status-good">Everything runs</span>';

  const owned = BUILDING_TYPES.filter((t) => e.buildings[t].count > 0);
  const buildings = owned.length
    ? owned
        .map((t) => {
          const { count, levels } = e.buildings[t];
          const icon = buildingIcons ? `<img src="${buildingIcons[t]}" alt="" />` : '';
          const level = formatAmount(Math.round((levels / count) * 10) / 10);
          return `<div class="owned" title="${BUILDING_NAMES[t]}: ${count}, average level ${level}">${icon}<span><b>${count}×</b> ${BUILDING_NAMES[t]}</span><small>Ø level ${level}</small></div>`;
        })
        .join('')
    : '<p class="empty">No buildings yet.</p>';

  setHtml(
    $('stats-body'),
    `<div class="stats-status">${PEOPLE_ICON}<b>${e.residents}</b> residents ${status}</div>
     <table class="flows">
       <thead><tr><th></th><th>Stock</th><th>Made</th><th>Used</th><th>Net</th></tr></thead>
       <tbody>${rows}</tbody>
     </table>
     <h3>Buildings</h3>
     <div class="owned-list">${buildings}</div>`,
  );
}
