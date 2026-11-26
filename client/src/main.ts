import './style.css';
import {
  BUILDING_TYPES,
  PLAYER_COLORS,
  buildingAt,
  checkPlacement,
  costFor,
  storageCapacity,
  type Building,
  type BuildingType,
  type Player,
  type Resource,
  type Result,
  type ServerMessage,
  type Terrain,
  type World,
} from '../../shared/src/index.ts';
import { BUILDING_NAMES } from './art.ts';
import { Connection, sessions } from './net.ts';
import { Scene } from './scene.ts';
import {
  createBuildBar,
  escapeHtml,
  renderPanel,
  renderTopBar,
  setHtml,
  showTip,
  tickPanel,
  toast,
  updateBuildBar,
  type PanelAction,
} from './ui.ts';

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const TERRAIN: Record<string, Terrain> = { g: 'grass', o: 'ocean', m: 'mountain' };
const DEMOLISH_CONFIRM_MS = 3000;

/** The client's copy of the world, rebuilt from server messages. */
const world: World = { seed: 0, width: 0, height: 0, tiles: [], time: 0, nextId: 0, players: [], buildings: [] };
let receivedAt = performance.now();
let myId: string | undefined;
let myToken: string | undefined;
let placing: BuildingType | null = null;
let selectedId: number | null = null;
let demolishArmedUntil = 0;
let chosenColor: string | undefined;

const me = (): Player | undefined => world.players.find((p) => p.id === myId);
const selected = (): Building | undefined => world.buildings.find((b) => b.id === selectedId);

function canPlace(type: BuildingType, x: number, y: number): Result {
  const placement = checkPlacement(world, type, x, y);
  if (!placement.ok) return placement;
  const player = me();
  const affordable = player && Object.entries(costFor(type, 1)).every(([r, n]) => player.stock[r as Resource] >= (n ?? 0));
  return affordable ? { ok: true } : { ok: false, error: 'Not enough resources' };
}

const conn = new Connection(onMessage, (online) => {
  $('offline').hidden = online;
  const token = sessions.current();
  if (online && token) conn.send({ t: 'resume', token });
});

const scene = await Scene.create($('stage'), {
  canPlace,
  onClick(x, y) {
    if (!myId) return;
    if (placing) {
      const check = canPlace(placing, x, y);
      if (check.ok) conn.send({ t: 'build', type: placing, x, y });
      else toast(check.error);
      return;
    }
    select(buildingAt(world, x, y)?.id ?? null);
  },
  onCancel() {
    if (placing) setPlacing(null);
    else select(null);
  },
  onHover(x, y, clientX, clientY) {
    if (x === undefined || y === undefined || !myId) return showTip(undefined, 0, 0);
    if (placing) {
      const check = canPlace(placing, x, y);
      return showTip(check.ok ? undefined : check.error, clientX, clientY);
    }
    const b = buildingAt(world, x, y);
    const owner = b && world.players.find((p) => p.id === b.owner);
    showTip(b && owner ? `${BUILDING_NAMES[b.type]} · Level ${b.level} · ${owner.name}` : undefined, clientX, clientY);
  },
});

const icons = Object.fromEntries(
  await Promise.all(BUILDING_TYPES.map(async (t) => [t, await scene.iconFor(t)] as const)),
) as Record<BuildingType, string>;
createBuildBar(icons, (type) => setPlacing(placing === type ? null : type));

function setPlacing(type: BuildingType | null): void {
  placing = type;
  if (type) select(null);
  scene.setPlacing(type);
  render();
}

function select(id: number | null): void {
  if (id !== selectedId) demolishArmedUntil = 0;
  selectedId = id;
  scene.setSelected(id);
  render();
}

function render(): void {
  const player = me();
  if (!player) return;
  const capacity = storageCapacity(world, player.id);
  renderTopBar(player, world.players, capacity);
  updateBuildBar(player.stock, placing);
  const b = selected();
  const owner = b && world.players.find((p) => p.id === b.owner);
  renderPanel(b, owner, player, capacity, performance.now() < demolishArmedUntil);
}

function onMessage(msg: ServerMessage): void {
  switch (msg.t) {
    case 'map':
      world.width = msg.width;
      world.height = msg.height;
      world.tiles = [...msg.tiles].map((c) => TERRAIN[c] ?? 'ocean');
      scene.setMap(world.width, world.height, world.tiles);
      break;
    case 'state':
      world.time = msg.time;
      world.players = msg.players;
      world.buildings = msg.buildings;
      receivedAt = performance.now();
      if (selectedId !== null && !selected()) select(null);
      scene.setState(world.players, world.buildings);
      scene.refreshGhost();
      if (!myId) renderLogin();
      render();
      break;
    case 'welcome':
      myId = msg.playerId;
      myToken = msg.token;
      sessions.remember(msg.token, me()?.name ?? '');
      $('login').hidden = true;
      for (const id of ['top', 'buildbar']) $(id).hidden = false;
      render();
      break;
    case 'forgotten':
      if (myToken) sessions.forget(myToken);
      else {
        const token = sessions.current();
        if (token) sessions.forget(token);
      }
      myId = undefined;
      myToken = undefined;
      showLogin();
      break;
    case 'error':
      if (myId) toast(msg.message);
      else $('login-error').textContent = msg.message;
      break;
  }
}

// --- Login --------------------------------------------------------------

function showLogin(): void {
  for (const id of ['top', 'buildbar', 'panel']) $(id).hidden = true;
  $('login').hidden = false;
  renderLogin();
}

function renderLogin(): void {
  const taken = new Set(world.players.map((p) => p.color));
  if (!chosenColor || taken.has(chosenColor)) chosenColor = PLAYER_COLORS.find((c) => !taken.has(c));
  const colors = PLAYER_COLORS.map(
    (c) =>
      `<button type="button" class="swatch${c === chosenColor ? ' selected' : ''}" data-color="${c}" style="background:${c}" ${taken.has(c) ? 'disabled' : ''}></button>`,
  ).join('');
  setHtml($('colors'), colors);
  const continueHtml = sessions
    .known()
    .filter((s) => world.players.some((p) => p.name === s.name))
    .map((s) => `<button type="button" class="action" data-token="${escapeHtml(s.token)}">Continue as ${escapeHtml(s.name)}</button>`)
    .join('');
  setHtml($('continue'), continueHtml);
}

$('colors').addEventListener('click', (e) => {
  const color = (e.target as HTMLElement).dataset.color;
  if (color) {
    chosenColor = color;
    renderLogin();
  }
});

$('continue').addEventListener('click', (e) => {
  const token = (e.target as HTMLElement).dataset.token;
  if (token) conn.send({ t: 'resume', token });
});

$('login-form').addEventListener('submit', (e) => {
  e.preventDefault();
  $('login-error').textContent = '';
  if (!chosenColor) {
    $('login-error').textContent = 'All colours are taken, the island is full';
    return;
  }
  conn.send({ t: 'join', name: $<HTMLInputElement>('name').value, color: chosenColor });
});

// --- Panel and keyboard ----------------------------------------------------

function act(action: PanelAction): void {
  const b = selected();
  if (!b || b.owner !== myId) return;
  if (action === 'demolish' && performance.now() >= demolishArmedUntil) {
    demolishArmedUntil = performance.now() + DEMOLISH_CONFIRM_MS;
    setTimeout(render, DEMOLISH_CONFIRM_MS + 50);
    render();
    return;
  }
  demolishArmedUntil = 0;
  conn.send({ t: action, id: b.id });
}

$('panel').addEventListener('click', (e) => {
  const action = (e.target as HTMLElement).closest<HTMLElement>('[data-action]')?.dataset.action;
  if (action) act(action as PanelAction);
});

window.addEventListener('keydown', (e) => {
  if (!myId || (e.target as HTMLElement).tagName === 'INPUT') return;
  const index = Number(e.key) - 1;
  const type = BUILDING_TYPES[index];
  if (type) setPlacing(placing === type ? null : type);
  else if (e.key === 'Escape') placing ? setPlacing(null) : select(null);
  else if (e.key === 'u' || e.key === 'U') act('upgrade');
  else if (e.key === 'p' || e.key === 'P') act('toggle');
  else if (e.key === 'Delete') act('demolish');
});

function frame(): void {
  tickPanel(selected(), performance.now() - receivedAt);
  requestAnimationFrame(frame);
}

if (!sessions.current()) showLogin();
conn.connect();
frame();
