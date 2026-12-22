import './style.css';
import {
  BUILDING_TYPES,
  DEFAULT_SETTINGS,
  MAP_SIZES,
  PLAYER_COLORS,
  TERRAIN_CODES,
  berthDir,
  buildLock,
  buildingCap,
  buildingAt,
  checkPlacement,
  FOREST_REGROWTH_MS,
  caravanOf,
  caravanTradesLike,
  harborOf,
  isProducer,
  RECIPES,
  type Producer,
  isPlanting,
  libraryOf,
  reforestLock,
  woodAt,
  workArea,
  buildCost,
  needsMainBase,
  startArea,
  startCheck,
  suggestStart,
  territoryGainCells,
  territoryLock,
  territories,
  placementHints,
  woodcutterForecast,
  marketReach,
  MEADOW_FULL,
  meadowCells,
  meadowFactor,
  meadowForecast,
  usesMeadow,
  ironInReach,
  footprintCells,
  SLOW_GATHER_MS,
  costFor,
  economy,
  population,
  storageCapacity,
  terrainAt,
  type Building,
  type BuildingType,
  type GameSettings,
  type MapType,
  type Player,
  type Resource,
  type Result,
  type GameInfo,
  type SaveInfo,
  type ServerMessage,
  type Speed,
  type TechId,
  type NewsTopic,
  VILLAGE_COLOR,
  VILLAGE_ID,
  isVillage,
  type Terrain,
  type World,
  meadowFullFor,
} from '../../shared/src/index.ts';
import { BUILDING_NAMES } from './art.ts';
import { initResearch, renderResearch, type BookIcons } from './library.ts';
import { initMarket, renderMarket, showPost } from './market.ts';
import { Connection, sessions } from './net.ts';
import { isNerd, nerdFrame, nerdMessage, nerdReconnect, renderNerd, setNerd } from './nerd.ts';
import { isSound, setSound } from './sound.ts';
import { renderBell, renderNews, resetNewsToasts, setShown, shownNews, toastNew } from './news.ts';
import { initVillageMarket, renderVillageMarket } from './village-market.ts';
import { drawPreview } from './preview.ts';
import { Scene } from './scene.ts';
import {
  buildKey,
  closeBuildMenu,
  createBuildBar,
  isBuildBarOpen,
  isBuildMenuOpen,
  setBuildBarOpen,
  escapeHtml,
  renderPanel,
  renderStats,
  renderTopBar,
  bindGoodGroups,
  setHtml,
  showTip,
  tickPanel,
  toast,
  updateBuildBar,
  type PanelAction,
} from './ui.ts';

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const TERRAIN = Object.fromEntries(Object.entries(TERRAIN_CODES).map(([terrain, code]) => [code, terrain])) as Record<
  string, Terrain | undefined
>;
const CONFIRM_MS = 3000;
const MAP_TYPE_NAMES: Record<MapType, string> = { island: 'Island', coast: 'Coast', lakes: 'Lakes', land: 'Land' };
/** Same breakpoint as the phone layout in style.css. */
const PHONE = matchMedia('(max-width: 700px)');
PHONE.addEventListener('change', () => screen === 'newgame' && renderConfigurator());
const randomSeed = () => Math.floor(Math.random() * 1_000_000);

type Screen = 'main' | 'newgame' | 'load' | 'login' | 'game';
const OVERLAYS: Screen[] = ['main', 'newgame', 'load', 'login'];

/** The client's copy of the running game, rebuilt from server messages. */
const world: World = {
  settings: { seed: 0, ...DEFAULT_SETTINGS },
  speed: 1,
  width: 0,
  height: 0,
  tiles: [],
  time: 0,
  nextId: 0,
  players: [],
  buildings: [],
  winner: null,
  forest: {},
};
/** The game this tab looks at, if any. */
let gameId: string | undefined;
/** The player who may pause and resume (#49): player 1, or the next one online. */
let host: string | undefined;
/** Game time runs this many times faster than real time; 0 while paused. */
const pace = () => (world.pausedBy === undefined ? world.speed : 0);
/** Every running game on the server, for the main menu. */
let games: GameInfo[] = [];
let receivedAt = performance.now();
let screen: Screen = 'main';
/** True while this tab wants to be in the running game (playing, or just started/loaded one). */
let wantGame = sessions.current() !== null;
/** Set when this tab started or loaded a game, so the switch is not announced as someone else's. */
let switchedByMe = false;
let loadReturnsTo: 'main' | 'menu' = 'main';
let myId: string | undefined;
let placing: BuildingType | null = null;
/** The player whose statistics are open, or null when the view is closed. */
let statsFor: string | null = null;
/** Which of the two economy windows is open: the library's research book or the market. */
let book: 'research' | 'market' | null = null;
/** The woodcutter that plants trees on the next clicked cell, or null. */
let plantFor: number | null = null;
/** Touch only: the spot the first tap chose; a second tap or Build places it there. */
let pending: { x: number; y: number } | null = null;
let selectedId: number | null = null;
let demolishArmedUntil = 0;
let chosenColor: string | undefined;
let newSettings: GameSettings = { seed: randomSeed(), ...DEFAULT_SETTINGS };
/** The game whose victory this tab has already announced. */
let victoryShownFor: string | undefined;

const me = (): Player | undefined => world.players.find((p) => p.id === myId);
const selected = (): Building | undefined => world.buildings.find((b) => b.id === selectedId);

function canPlace(type: BuildingType, x: number, y: number): Result {
  const player = me();
  const lock = player && buildLock(world, player, type);
  if (lock) return { ok: false, error: lock };
  const placement = checkPlacement(world, type, x, y, player?.research.includes('deepMining'));
  if (!placement.ok) return placement;
  const outside = myId ? territoryLock(world, myId, x, y) : undefined;
  if (outside) return { ok: false, error: outside };
  if (player && needsMainBase(player)) {
    const start = startCheck(world, x, y);
    if (start.error) return { ok: false, error: start.error };
  }
  const affordable = player && Object.entries(buildCost(player, type)).every(([r, n]) => player.stock[r as Resource] >= (n ?? 0));
  return affordable ? { ok: true } : { ok: false, error: 'Not enough resources' };
}

const conn = new Connection(onMessage, (online) => {
  $('offline').hidden = online;
  if (!online) return;
  // A new connection is in no game: look at this tab's game again, or resume its session.
  const token = sessions.current();
  if (gameId !== undefined) conn.send({ t: 'watch', id: gameId });
  else if (wantGame && token) conn.send({ t: 'resume', token });
});
let lastMessageSize = 0;
conn.onRaw = (bytes) => (lastMessageSize = bytes);
conn.onLost = nerdReconnect;
/** The cell under the pointer, for nerd mode. */
let hoverCell: { x: number; y: number } | undefined;

const scene = await Scene.create($('stage'), {
  canPlace,
  berthFor: (type, x, y) => berthDir(world, type, x, y),
  hintsFor: (type, x, y) =>
    (type === 'market' || type === 'chapel') && myId
      ? marketReach(world, myId, x, y, type).houses.flatMap((h) => footprintCells(h).map(([cx, cy]) => ({ x: cx, y: cy, ok: true })))
      : placementHints(world, type, x, y, me()?.research.includes('deepMining')),
  onClick(x, y, touch) {
    if (screen !== 'game') return;
    // A tap on the map closes the build menu, like stepping away from it.
    if (isBuildMenuOpen()) return closeBuildMenu();
    if (plantFor !== null) return plantAt(x, y);
    if (placing) {
      // A finger has no hover: the first tap shows the spot, the second one builds.
      if (touch && (pending?.x !== x || pending?.y !== y)) setPending({ x, y });
      else build(x, y);
      return;
    }
    select(buildingAt(world, x, y)?.id ?? null);
  },
  onCancel() {
    if (plantFor !== null) setPlantFor(null);
    else if (placing) setPlacing(null);
    else select(null);
  },
  onHover(x, y, clientX, clientY) {
    hoverCell = x === undefined || y === undefined ? undefined : { x, y };
    hoverAt = { x, y, clientX, clientY };
    if (placing === 'woodcutter' || placing === 'warehouse' || placing === 'market' || placing === 'chapel' || (placing && usesMeadow(placing))) showArea();
    hoverTip();
  },
});

/** Where the pointer was last over the map; the tip is worked out again with every new state (#68). */
let hoverAt: { x: number | undefined; y: number | undefined; clientX: number; clientY: number } | undefined;

/** The tooltip for the cell under the pointer: building, ore, forest, or the preview while placing. */
function hoverTip(): void {
  if (!hoverAt) return;
  const { x, y, clientX, clientY } = hoverAt;
  if (x === undefined || y === undefined || screen !== 'game') return showTip(undefined, 0, 0);
  if (placing) {
    const check = canPlace(placing, x, y);
    const player = me();
    const main = placing === 'warehouse' && player && needsMainBase(player);
    const forecast = placing === 'woodcutter' ? forecastText(x, y) : placing === 'market' || placing === 'chapel' ? marketText(x, y, placing) : placing === 'mine' ? `${ironInReach(world, x, y)} iron in reach` : usesMeadow(placing) ? meadowText(x, y) : placing === 'warehouse' ? `${main ? 'Main base: ' : ''}${warehouseText(x, y)}` : undefined;
    return showTip(check.ok ? forecast : check.error, clientX, clientY);
  }
  if (plantFor !== null) return showTip(plantTip(x, y), clientX, clientY);
  const b = buildingAt(world, x, y);
  const owner = b && world.players.find((p) => p.id === b.owner);
  if (b && owner) return showTip(`${BUILDING_NAMES[b.type]} · Level ${b.level} · ${owner.name}`, clientX, clientY);
  if (b && isVillage(b)) return showTip(`${BUILDING_NAMES[b.type]} · village of ${world.village?.name ?? ''}`, clientX, clientY);
  showTip(cellTip(x, y), clientX, clientY);
}

const icons = Object.fromEntries(
  await Promise.all(BUILDING_TYPES.map(async (t) => [t, await scene.iconFor(t)] as const)),
) as Record<BuildingType, string>;
const levels = [1, 2, 3, 4, 5];
const bookIcons: BookIcons = {
  building: icons,
  library: await Promise.all(levels.map((l) => scene.iconFor('library', l))),
  harbor: await Promise.all(levels.map((l) => scene.iconFor('harbor', l))),
  caravan: await Promise.all(levels.map((l) => scene.iconFor('caravan', l))),
};
createBuildBar(
  icons,
  (type) => setPlacing(type),
  () => {
    // A category opened: whatever was selected or being placed steps aside.
    setPlacing(null);
    select(null);
  },
  (reason) => toast(reason, 'info'),
);
$('placing-stop').addEventListener('click', () => setPlacing(null));
// The info panel and toasts sit above the build bar, whose height depends on the screen.
new ResizeObserver(() => {
  document.documentElement.style.setProperty('--buildbar-h', `${$('buildbar').offsetHeight}px`);
}).observe($('buildbar'));
// Nerd mode sits below the top bar, which takes two rows when many goods are shown.
new ResizeObserver(() => {
  document.documentElement.style.setProperty('--top-h', `${$('top').offsetHeight}px`);
}).observe($('top'));

// --- Forest ------------------------------------------------------------------

/** What a cell without a building is: water, or the state of its forest. */
function cellTip(x: number, y: number): string | undefined {
  const terrain = terrainAt(world, x, y);
  if (terrain === 'shallow') return 'Shallow water';
  if (terrain === 'ocean') return 'Deep water';
  const cell = y * world.width + x;
  const ore = world.ore?.[cell];
  if (ore !== undefined) {
    const digs = world.oreDigs?.[cell] ?? 0;
    const dug = digs ? ` · dug deeper ${digs}×` : '';
    return `${ore > 0 ? `Ore vein · ${ore} iron left` : 'Ore vein · empty'}${dug}`;
  }
  const entry = world.forest[cell];
  if (entry?.plantMs !== undefined) return `Seedlings · young forest in ${Math.ceil(entry.plantMs / 1000)} s`;
  const wood = woodAt(world, cell);
  if (wood <= 0) return terrain === 'forest' ? 'Clearing · plant trees with a woodcutter' : undefined;
  const regrow = entry && wood < 8 ? ` · +1 in ${Math.ceil((FOREST_REGROWTH_MS - entry.growMs) / 1000)} s` : '';
  return `Forest · ${wood} wood${regrow}`;
}

function plantTip(x: number, y: number): string {
  const player = me();
  const woodcutter = world.buildings.find((b) => b.id === plantFor);
  if (!player || !woodcutter) return '';
  return reforestLock(world, player, woodcutter, x, y) ?? 'Plant trees here (1 wood)';
}

function plantAt(x: number, y: number): void {
  const player = me();
  const woodcutter = world.buildings.find((b) => b.id === plantFor);
  if (!player || !woodcutter) return setPlantFor(null);
  const lock = reforestLock(world, player, woodcutter, x, y);
  if (lock) return void toast(lock);
  conn.send({ t: 'reforest', id: woodcutter.id, x, y });
  setPlantFor(null);
}

function setPlantFor(id: number | null): void {
  plantFor = id;
  if (id !== null) toast('Pick a free cell in the woodcutter’s reach to plant trees', 'info');
  render();
}

/** The selected woodcutter's reach on the map; in plant mode the cells it can plant. */
function showArea(): void {
  // While placing a woodcutter: the reach it would have at the spot under the pointer or tapped.
  const spot = placing === 'woodcutter' && myId ? (pending ?? hoverCell) : undefined;
  if (spot && myId) return scene.setArea(woodcutterForecast(world, myId, spot.x, spot.y).cells);
  const marketAt = (placing === 'market' || placing === 'chapel') && myId ? (pending ?? hoverCell) : undefined;
  if (marketAt && myId) return scene.setArea(marketReach(world, myId, marketAt.x, marketAt.y, placing as 'market' | 'chapel').cells);
  // An orchard or sheep farm: the free meadow it would work (#42).
  const meadowAt = placing && usesMeadow(placing) && myId ? (pending ?? hoverCell) : undefined;
  if (meadowAt) return scene.setArea(meadowForecast(world, meadowAt.x, meadowAt.y).cells);
  const chosen = selected();
  if (chosen && usesMeadow(chosen.type)) return scene.setArea(meadowCells(world, chosen));
  if (chosen?.type === 'market' || chosen?.type === 'chapel') return scene.setArea(marketReach(world, chosen.owner, chosen.x, chosen.y, chosen.type).cells);
  // A warehouse: the land it adds; the main base: its whole starting territory.
  const at = placing === 'warehouse' && myId ? (pending ?? hoverCell) : undefined;
  const player = me();
  if (at && myId && player) {
    return scene.setArea(needsMainBase(player) ? startArea(world, at.x, at.y) : territoryGainCells(world, myId, at.x, at.y));
  }
  const b = selected();
  if (!b || b.type !== 'woodcutter' || b.owner !== myId || !player) return scene.setArea(null);
  const cells = workArea(world, b).map((a) => a.cell);
  if (plantFor === null) return scene.setArea(cells);
  scene.setArea(
    cells.filter((c) => !isPlanting(world, c) && !reforestLock(world, player, b, c % world.width, Math.floor(c / world.width))),
    true,
  );
}

let territoryKey = '';
/** Redraws the territory borders when buildings came or went (territories() caches the rest). */
function showTerritories(): void {
  const areas = territories(world);
  const key = [...areas].map(([id, cells]) => `${id}:${cells.size}`).join('|') + `@${world.nextId}/${myId}`;
  if (key === territoryKey) return;
  territoryKey = key;
  scene.setTerritories(
    [...areas].map(([id, cells]) => ({
      cells,
      color: id === VILLAGE_ID ? VILLAGE_COLOR : (world.players.find((p) => p.id === id)?.color ?? '#ffffff'),
      own: id === myId,
    })),
  );
}

/** What a warehouse at (x, y) brings, in words: the main base's start area, or new territory. */
function warehouseText(x: number, y: number): string {
  const player = me();
  if (!player || !myId) return '';
  if (!needsMainBase(player)) return `+${territoryGainCells(world, myId, x, y).length} cells of territory`;
  const { wood, mountains, water } = startCheck(world, x, y);
  return `Free · ${wood} wood · ${mountains} mountain · ${water} water cells in its area`;
}

let suggestedFor = '';
/**
 * A player without a main base gets a suggested spot: placing starts with the warehouse there,
 * the view centres on it, and Build (or a click elsewhere) places it.
 */
function suggestMainBase(): void {
  const player = me();
  if (screen !== 'game' || !player || !myId || !needsMainBase(player)) return;
  // Once per game, and again when someone else took the suggested spot meanwhile.
  const stale = placing === 'warehouse' && pending !== null && !canPlace('warehouse', pending.x, pending.y).ok;
  if (suggestedFor === `${gameId}/${myId}` && !stale) return;
  suggestedFor = `${gameId}/${myId}`;
  const spot = suggestStart(world, myId, (x, y) => checkPlacement(world, 'warehouse', x, y).ok);
  setPlacing('warehouse');
  if (!spot) return void toast('Place your main base where its area has forest and mountains', 'info');
  setPending(spot);
  scene.centerOn(spot.x + 1, spot.y + 1);
  toast('Your main base: the marked spot has forest and mountains. Build it there or pick another place.', 'info');
}

/** How many of my houses a market at (x, y) would serve. */
/** The meadow an orchard or sheep farm at (x, y) would work, in words (#42). */
function meadowText(x: number, y: number): string {
  const { meadow } = meadowForecast(world, x, y);
  if (meadow <= 0) return 'No free meadow in reach: it would stand still.';
  const cells = Math.round(meadow * 10) / 10;
  const full = meadowFullFor(me()?.research ?? []);
  return `${cells} meadow cells in reach (${full} for full speed): ${Math.round(meadowFactor(meadow, full) * 100)} % speed.`;
}

function marketText(x: number, y: number, service: 'market' | 'chapel' = 'market'): string {
  const n = marketReach(world, myId ?? '', x, y, service).houses.length;
  return `${n} ${n === 1 ? 'house' : 'houses'} in reach`;
}

/** The forecast of a woodcutter at (x, y) in words: wood it could fell, and what it shares. */
function forecastText(x: number, y: number): string {
  const { wood, shared } = woodcutterForecast(world, myId ?? '', x, y);
  if (!wood) return `No forest in reach: 1 wood per ${SLOW_GATHER_MS / 1000} s`;
  return `${wood} wood in reach${shared ? `, ${shared} of it shared with your other woodcutters` : ''}`;
}

// --- Screens ---------------------------------------------------------------

function showScreen(next: Screen): void {
  screen = next;
  for (const id of OVERLAYS) $(id).hidden = id !== next;
  $('menu').hidden = true;
  closeStats();
  closeBook();
  for (const id of ['top', 'buildbar', 'zoom']) $(id).hidden = next !== 'game';
  $('nerd').hidden = next !== 'game' || !isNerd();
  if (next !== 'game') {
    closeBuildMenu();
    $('panel').hidden = true;
    showTip(undefined, 0, 0);
    setPlacing(null);
  }
  if (next === 'main') {
    renderMain();
    conn.send({ t: 'listGames' });
  }
  if (next === 'login') renderLogin();
  if (next === 'game') render();
}

/** Plays in the game this tab looks at: with a session of this browser for it, otherwise via the login. */
function enterGame(): void {
  wantGame = true;
  const token = gameId === undefined ? undefined : sessions.forGame(gameId);
  if (token) conn.send({ t: 'resume', token });
  else showScreen('login');
}

/** Looks at a running game from the list and plays in it. */
function openGame(id: string): void {
  wantGame = true;
  switchedByMe = true;
  if (id === gameId) enterGame();
  else conn.send({ t: 'watch', id });
}

function describeGoals(settings: GameSettings): string {
  const goals = [
    settings.peopleGoal ? `${settings.peopleGoal} people` : '',
    settings.goldGoal ? `${settings.goldGoal.toLocaleString('en-US')} gold` : '',
  ].filter(Boolean);
  const opponent = settings.bot ? ` · ${settings.bot} computer opponent` : '';
  return `${goals.length ? `goal ${goals.join(' or ')}` : 'endless'}${opponent}`;
}

function describeGame(settings: GameSettings, players: { name: string; color: string }[]): string {
  const { width, height } = MAP_SIZES[settings.mapSize];
  const dots = players.map((p) => `<i class="dot" style="background:${p.color}"></i>${escapeHtml(p.name)}`).join(' ');
  const map = `${MAP_TYPE_NAMES[settings.mapType]} ${width}×${height} · seed ${settings.seed} · ${describeGoals(settings)}`;
  return dots ? `${map} · ${dots}` : map;
}

function showVictory(): void {
  const { winner } = world;
  if (!winner) return;
  victoryShownFor = gameId;
  const goal = winner.goal === 'people' ? `${world.settings.peopleGoal} people` : `${world.settings.goldGoal.toLocaleString('en-US')} gold`;
  $('victory-title').textContent = winner.playerId === myId ? 'You win!' : `${winner.name} wins!`;
  $('victory-text').textContent = `Reached ${goal} after ${formatPlayTime(winner.time)} of play. The game goes on.`;
  $('victory').hidden = false;
}

$('victory-close').addEventListener('click', () => {
  $('victory').hidden = true;
});

function renderMain(): void {
  // Continue: this tab's own game, if it still runs (sessions from older versions name no game).
  const tabGame = sessions.currentGame();
  const own = tabGame ? games.find((g) => g.id === tabGame) : undefined;
  const canContinue = sessions.current() !== null && (own !== undefined || (!tabGame && games.length > 0));
  $('main-continue').hidden = !canContinue;
  setHtml($('main-current'), own ? `Your game: ${describeGame(own.settings, own.players)}` : '');
  const others = games.filter((g) => g !== own);
  setHtml(
    $('game-list'),
    others.length
      ? `<h3>Running games</h3>${others
          .map(
            (g) => `
              <button type="button" data-game="${escapeHtml(g.id)}">
                <b>${g.players.length ? `${g.players.length} player${g.players.length === 1 ? '' : 's'}` : 'No players yet'}</b>
                <span class="date">${g.paused ? 'paused · ' : ''}played ${formatPlayTime(g.time)}</span>
                <span class="meta">${describeGame(g.settings, g.players)}</span>
              </button>`,
          )
          .join('')}`
      : '',
  );
}

function build(x: number, y: number): void {
  if (!placing) return;
  const check = canPlace(placing, x, y);
  if (!check.ok) return void toast(check.error);
  conn.send({ t: 'build', type: placing, x, y });
  setPending(null);
}

function setPending(cell: { x: number; y: number } | null): void {
  pending = cell;
  scene.setPinned(cell ?? undefined);
  renderConfirm();
  showArea();
}

/** The bar that confirms a spot chosen by touch, with the reason when it does not fit. */
function renderConfirm(): void {
  const bar = $('confirm');
  bar.hidden = !placing || !pending || screen !== 'game';
  if (bar.hidden || !placing || !pending) return;
  const check = canPlace(placing, pending.x, pending.y);
  const text = $('confirm-text');
  const player = me();
  const mainBase = placing === 'warehouse' && !!player && needsMainBase(player);
  text.textContent = check.ok
    ? `${mainBase ? 'Main base' : BUILDING_NAMES[placing]} here?${placing === 'woodcutter' ? ` ${forecastText(pending.x, pending.y)}` : placing === 'market' || placing === 'chapel' ? ` ${marketText(pending.x, pending.y, placing)}` : placing === 'mine' ? ` ${ironInReach(world, pending.x, pending.y)} iron in reach.` : usesMeadow(placing) ? ` ${meadowText(pending.x, pending.y)}` : placing === 'warehouse' ? ` ${warehouseText(pending.x, pending.y)}` : ''}`
    : check.error;
  text.classList.toggle('status-bad', !check.ok);
  $<HTMLButtonElement>('confirm-build').disabled = !check.ok;
}

function setPlacing(type: BuildingType | null): void {
  if (type !== placing) setPending(null);
  placing = type;
  if (type) select(null);
  scene.setPlacing(type);
  render();
}

function select(id: number | null): void {
  if (id !== selectedId) {
    demolishArmedUntil = 0;
    plantFor = null;
  }
  selectedId = id;
  scene.setSelected(id);
  render();
}

function render(): void {
  const player = me();
  if (!player || screen !== 'game') return;
  const capacity = storageCapacity(world, player.id);
  const made = new Set(world.buildings.filter((b) => b.owner === player.id && isProducer(b)).map((b) => RECIPES[(b as Producer).type].output));
  renderTopBar(player, world.players, capacity, (id) => population(world, id), world.settings, made);
  updateBuildBar(
    player.stock,
    placing,
    (type) => buildLock(world, player, type),
    (type) => {
      const cap = buildingCap(type, player.libraryLevel);
      return cap === undefined ? '' : `${world.buildings.filter((b) => b.owner === player.id && b.type === type).length}/${cap}`;
    },
  );
  renderConfirm();
  for (const btn of $('speed').querySelectorAll<HTMLElement>('[data-speed]')) {
    btn.classList.toggle('active', Number(btn.dataset.speed) === world.speed);
  }
  renderPause();
  renderStatsView();
  renderBook();
  const b = selected();
  const owner = b && world.players.find((p) => p.id === b.owner);
  if (!panelHeld()) renderPanel(world, b, owner, player, capacity, performance.now() < demolishArmedUntil);
  showArea();
}

function onMessage(msg: ServerMessage): void {
  switch (msg.t) {
    case 'noGame':
      if (msg.reason === 'closed' && !switchedByMe) toast('The game was ended. It is kept as “Autosave” in Load game.', 'info');
      gameId = undefined;
      myId = undefined;
      wantGame = false;
      switchedByMe = false;
      showScreen('main');
      break;
    case 'map': {
      const changed = msg.gameId !== gameId;
      territoryKey = '';
      if (changed) {
        gameId = msg.gameId;
        myId = undefined;
        resetNewsToasts();
        select(null);
        setPlacing(null);
        world.settings = msg.settings;
        world.width = msg.width;
        world.height = msg.height;
        world.tiles = [...msg.tiles].map((c) => TERRAIN[c] ?? 'ocean');
        scene.setMap(world.width, world.height, world.tiles);
      }
      world.village = msg.village;
      switchedByMe = false;
      // Also after a reconnect: the server forgot which player this connection was.
      if (wantGame) enterGame();
      else if (screen === 'main') renderMain();
      break;
    }
    case 'state':
      world.time = msg.time;
      world.speed = msg.speed;
      world.players = msg.players;
      world.buildings = msg.buildings;
      world.winner = msg.winner;
      world.forest = msg.forest ?? {};
      world.ore = msg.ore ?? {};
      world.oreDigs = msg.oreDigs ?? {};
      world.upkeepMs = msg.upkeepMs;
      world.pausedBy = msg.pausedBy;
      host = msg.host;
      nerdMessage(lastMessageSize);
      scene.setForest(world.forest);
      scene.setOre(world.ore);
      receivedAt = performance.now();
      if (world.winner && myId && screen === 'game' && victoryShownFor !== gameId) showVictory();
      if (selectedId !== null && !selected()) select(null);
      scene.setState(world.players, world.buildings, pace());
      showTerritories();
      suggestMainBase();
      scene.refreshGhost();
      if (screen === 'login') renderLogin();
      if (screen === 'main') renderMain();
      render();
      // The news center (#22): the bell, toasts for what is new, the open list.
      renderBell(me());
      if (screen === 'game') toastNew(me());
      renderNewsView();
      // The values under the pointer (iron left, wood, levels) change without the pointer moving.
      hoverTip();
      break;
    case 'welcome': {
      const isNewSession = myId !== msg.playerId;
      myId = msg.playerId;
      // Right after joining, the state with the new player has not arrived yet.
      sessions.remember(msg.token, me()?.name ?? $<HTMLInputElement>('name').value.trim(), gameId);
      if (!wantGame) break;
      showScreen('game');
      const own = world.buildings.find((b) => b.owner === myId);
      if (isNewSession && own) scene.centerOn(own.x + 1, own.y + 1);
      break;
    }
    case 'forgotten': {
      const token = sessions.current();
      if (token) sessions.forget(token);
      myId = undefined;
      if (wantGame && gameId !== undefined) {
        showScreen('login');
      } else {
        wantGame = false;
        showScreen('main');
      }
      break;
    }
    case 'games':
      games = msg.games;
      if (screen === 'main') renderMain();
      break;
    case 'saves':
      renderSaves(msg.saves);
      break;
    case 'saved':
      toast(`Saved “${msg.name}”`, 'info');
      break;
    case 'error':
      if (screen === 'login') $('login-error').textContent = msg.message;
      else toast(msg.message);
      break;
  }
}

// --- Main menu, configurator and load list -----------------------------------

for (const el of document.querySelectorAll('[data-version]')) el.textContent = `Version ${__PLEBUS_VERSION__}`;

$('main-continue').addEventListener('click', () => {
  const token = sessions.current();
  const own = sessions.currentGame();
  if (own) return openGame(own);
  // A session from before several games: the server finds its game.
  wantGame = true;
  if (token) conn.send({ t: 'resume', token });
});
$('game-list').addEventListener('click', (e) => {
  const id = (e.target as HTMLElement).closest<HTMLElement>('[data-game]')?.dataset.game;
  if (id) openGame(id);
});
$('main-new').addEventListener('click', () => {
  newSettings = { ...newSettings, seed: randomSeed() };
  renderConfigurator();
  showScreen('newgame');
});
$('main-load').addEventListener('click', () => openLoad('main'));

let previewTimer: ReturnType<typeof setTimeout> | undefined;

function renderConfigurator(): void {
  for (const group of document.querySelectorAll<HTMLElement>('#newgame [data-setting]')) {
    const key = group.dataset.setting as keyof GameSettings;
    for (const btn of group.querySelectorAll<HTMLElement>('[data-value]')) {
      btn.classList.toggle('active', btn.dataset.value === String(key === 'bot' ? (newSettings.bot ?? 'none') : newSettings[key]));
    }
  }
  const { width, height } = MAP_SIZES[newSettings.mapSize];
  const small = MAP_SIZES.small;
  const times = (width * height) / (small.width * small.height);
  const size = newSettings.mapSize[0]!.toUpperCase() + newSettings.mapSize.slice(1);
  $('preview-size').textContent = `${size}: ${width} × ${height} cells${times > 1 ? ` · ${formatTimes(times)}× the area of Small` : ''}`;
  const seedInput = $<HTMLInputElement>('seed');
  if (seedInput.value !== String(newSettings.seed)) seedInput.value = String(newSettings.seed);
  clearTimeout(previewTimer);
  // On a phone the frame is small: the map fills it; the size is in the text below.
  const toScale = !PHONE.matches;
  previewTimer = setTimeout(() => drawPreview($<HTMLCanvasElement>('preview'), newSettings, toScale), 80);
}

$('newgame-form').addEventListener('click', (e) => {
  const btn = (e.target as HTMLElement).closest<HTMLElement>('[data-value]');
  const group = btn?.closest<HTMLElement>('[data-setting]');
  if (!btn || !group) return;
  const key = group.dataset.setting as keyof GameSettings;
  const value =
    key === 'peopleGoal' || key === 'goldGoal' ? Number(btn.dataset.value) : key === 'bot' && btn.dataset.value === 'none' ? undefined : btn.dataset.value;
  newSettings = { ...newSettings, [key]: value };
  renderConfigurator();
});
$('seed').addEventListener('input', () => {
  const input = $<HTMLInputElement>('seed');
  input.value = input.value.replace(/\D/g, '');
  newSettings = { ...newSettings, seed: Math.min(Number(input.value || 0), 2 ** 31) };
  renderConfigurator();
});
$('seed-random').addEventListener('click', () => {
  newSettings = { ...newSettings, seed: randomSeed() };
  renderConfigurator();
});
$('newgame-back').addEventListener('click', () => showScreen('main'));
$('newgame-form').addEventListener('submit', (e) => {
  e.preventDefault();
  switchedByMe = true;
  wantGame = true;
  conn.send({ t: 'newGame', settings: newSettings });
});

function openLoad(returnTo: 'main' | 'menu'): void {
  loadReturnsTo = returnTo;
  setHtml($('save-list'), '<p class="empty">Loading…</p>');
  conn.send({ t: 'listSaves' });
  showScreen('load');
}

const formatTimes = (n: number) => (Number.isInteger(n) ? String(n) : n.toFixed(1));

function formatPlayTime(ms: number): string {
  const minutes = Math.floor(ms / 60_000);
  return minutes < 60 ? `${minutes} min` : `${Math.floor(minutes / 60)} h ${minutes % 60} min`;
}

function renderSaves(saves: SaveInfo[]): void {
  const html = saves.length
    ? saves
        .map(
          (s) => `
            <button type="button" data-save="${escapeHtml(s.id)}">
              <b>${escapeHtml(s.name)}</b>
              <span class="date">${new Date(s.savedAt).toLocaleString()}</span>
              <span class="meta">${describeGame(s.settings, s.players)} · played ${formatPlayTime(s.time)}</span>
            </button>`,
        )
        .join('')
    : '<p class="empty">No saved games yet. Save one from the menu while playing.</p>';
  setHtml($('save-list'), html);
}

$('save-list').addEventListener('click', (e) => {
  const id = (e.target as HTMLElement).closest<HTMLElement>('[data-save]')?.dataset.save;
  if (!id) return;
  switchedByMe = true;
  wantGame = true;
  conn.send({ t: 'loadGame', id });
});
$('load-back').addEventListener('click', () => {
  if (loadReturnsTo === 'menu' && myId) {
    showScreen('game');
    openMenu();
  } else {
    showScreen('main');
  }
});

// --- Login -------------------------------------------------------------------

function renderLogin(): void {
  setHtml($('login-game'), `Join this game: ${describeGame(world.settings, world.players)}`);
  const taken = new Set(world.players.map((p) => p.color));
  if (!chosenColor || taken.has(chosenColor)) chosenColor = PLAYER_COLORS.find((c) => !taken.has(c));
  const colors = PLAYER_COLORS.map(
    (c) =>
      `<button type="button" class="swatch${c === chosenColor ? ' selected' : ''}" data-color="${c}" style="background:${c}" ${taken.has(c) ? 'disabled' : ''}></button>`,
  ).join('');
  setHtml($('colors'), colors);
  const continueHtml = sessions
    .known()
    .filter((s) => (s.gameId ? s.gameId === gameId : true) && world.players.some((p) => p.name === s.name))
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
    $('login-error').textContent = 'All colours are taken, the game is full';
    return;
  }
  conn.send({ t: 'join', name: $<HTMLInputElement>('name').value, color: chosenColor });
});

$('login-back').addEventListener('click', () => {
  wantGame = false;
  conn.send({ t: 'leaveGame' });
});

// --- In game: panel, speed, pause menu, keyboard -------------------------------

function act(action: PanelAction): void {
  const b = selected();
  if (action === 'help') return b ? openHelp(`building-${b.type}.html`) : undefined;
  if (!b || b.owner !== myId) return;
  if (action === 'research' || action === 'market') return openBook(action);
  if (action === 'reserves') return openStats();
  if (action === 'plant') return setPlantFor(plantFor === b.id ? null : b.id);
  if (action === 'priority' || action === 'fullCut' || action === 'autoPlant' || action === 'digDeeper') return conn.send({ t: action, id: b.id });
  if (action === 'demolish' && performance.now() >= demolishArmedUntil) {
    demolishArmedUntil = performance.now() + CONFIRM_MS;
    setTimeout(render, CONFIRM_MS + 50);
    render();
    return;
  }
  demolishArmedUntil = 0;
  if (action === 'upgradeFree') return conn.send({ t: 'upgrade', id: b.id, free: true });
  conn.send({ t: action, id: b.id });
}

// A redraw between pressing and releasing a panel button replaces the button, and the browser
// then drops the click (seen when a woodcutter's status changed mid-click). So the panel is
// not redrawn while a pointer is down on it, for at most a second in case the release is lost.
let panelPressedAt = -Infinity;
const panelHeld = () => performance.now() - panelPressedAt < 1_000;
$('panel').addEventListener('pointerdown', () => (panelPressedAt = performance.now()));
for (const type of ['pointerup', 'pointercancel', 'blur'] as const) {
  window.addEventListener(type, () => setTimeout(() => (panelPressedAt = -Infinity)));
}

$('panel').addEventListener('click', (e) => {
  const action = (e.target as HTMLElement).closest<HTMLElement>('[data-action]')?.dataset.action;
  if (action) act(action as PanelAction);
});

// --- Research book and harbor market ---------------------------------------------

function openBook(which: 'research' | 'market'): void {
  const player = me();
  if (!player) return;
  if (which === 'research' && !libraryOf(world, player.id)) return toast('Build a library first', 'info');
  if (which === 'market' && !harborOf(world, player.id) && !caravanOf(world, player.id)) {
    return toast('Build a harbor market or caravan post first', 'info');
  }
  setPlacing(null);
  closeBuildMenu();
  closeStats();
  // From a harbor market or caravan post: that post's market; else whichever has its trader here.
  const from = selected()?.type;
  if (which === 'market') showPost(from === 'harbor' || from === 'caravan' ? from : undefined);
  book = which;
  $('research').hidden = which !== 'research';
  $('market').hidden = which !== 'market';
  renderBook();
}

function closeBook(): void {
  book = null;
  $('research').hidden = true;
  $('market').hidden = true;
}

function renderBook(): void {
  const player = me();
  if (!book || !player) return;
  if (book === 'research') return renderResearch(world, player, libraryOf(world, player.id), bookIcons);
  if (!harborOf(world, player.id) && !caravanOf(world, player.id)) return closeBook();
  renderMarket(world, player, storageCapacity(world, player.id));
  renderVillageMarket(world, player, storageCapacity(world, player.id));
}

initResearch(
  (tech: TechId) => conn.send({ t: 'research', tech }),
  () => {
    const library = myId ? libraryOf(world, myId) : undefined;
    if (library) conn.send({ t: 'upgrade', id: library.id });
  },
  renderBook,
);
initMarket(
  (resource, amount, route) => conn.send({ t: 'trade', resource, amount, route }),
  (rules) => conn.send({ t: 'autoSell', rules }),
  me,
  renderBook,
);
initVillageMarket((resource, amount) => conn.send({ t: 'villageTrade', resource, amount }));
$('stats-reserves').addEventListener('change', (e) => {
  const input = (e.target as HTMLElement).closest<HTMLInputElement>('[data-reserve]');
  if (!input) return;
  const amount = Math.max(0, Math.min(10_000, Math.floor(Number(input.value) || 0)));
  conn.send({ t: 'setReserve', resource: input.dataset.reserve as Resource, amount });
});
$('research-close').addEventListener('click', closeBook);
$('market-close').addEventListener('click', closeBook);

// --- News center (#22) ---------------------------------------------------------

/** Read up to this id when the list was opened: those stay marked as new while it is open. */
let newsUnreadFrom: number | null = null;

function openNews(): void {
  const player = me();
  if (!player) return;
  setPlacing(null);
  closeBuildMenu();
  closeBook();
  closeStats();
  newsUnreadFrom = player.newsRead ?? 0;
  $('news').hidden = false;
  renderNewsView();
}

function closeNews(): void {
  newsUnreadFrom = null;
  $('news').hidden = true;
}

function renderNewsView(): void {
  const player = me();
  if (newsUnreadFrom === null || !player) return;
  renderNews(player, world.time, newsUnreadFrom);
  // Seen: everything in the list while it is open.
  const last = player.news?.at(-1)?.id ?? 0;
  if (last > (player.newsRead ?? 0)) {
    player.newsRead = last;
    conn.send({ t: 'newsRead', upTo: last });
    renderBell(player);
  }
}

$('news-btn').addEventListener('click', () => (newsUnreadFrom === null ? openNews() : closeNews()));
$('news-close').addEventListener('click', closeNews);
$('news').addEventListener('click', (e) => {
  const at = (e.target as HTMLElement).closest<HTMLElement>('[data-news-show]')?.dataset.newsShow;
  if (!at) return;
  const [x, y] = at.split(',').map(Number) as [number, number];
  closeNews();
  scene.centerOn(x, y);
  const b = buildingAt(world, x, y);
  if (b) select(b.id);
});
$('news').addEventListener('click', (e) => {
  const value = (e.target as HTMLElement).closest<HTMLElement>('[data-quest]')?.dataset.quest;
  if (!value) return;
  const [t, id] = value.split(':') as ['questAccept' | 'questDecline' | 'questDeliver', string];
  conn.send({ t, id: Number(id) });
});
// #109: receive a topic or not (the server), show it or not (this device), delete messages.
$('news').addEventListener('change', (e) => {
  const box = e.target as HTMLInputElement;
  const topic = box.dataset.newsReceive as NewsTopic | undefined;
  if (topic) conn.send({ t: 'newsReceive', topic, on: box.checked });
});
$('news').addEventListener('click', (e) => {
  const target = e.target as HTMLElement;
  const topic = target.closest<HTMLElement>('[data-news-show-topic]')?.dataset.newsShowTopic;
  if (topic) {
    setShown(topic as NewsTopic | 'all' | 'none');
    renderNewsView();
    renderBell(me());
    return;
  }
  const id = target.closest<HTMLElement>('[data-news-delete]')?.dataset.newsDelete;
  if (id) deleteNews([Number(id)]);
});
$('news-delete-shown').addEventListener('click', () => {
  const player = me();
  if (!player) return;
  const ids = shownNews(player).map((n) => n.id);
  if (!ids.length || !confirm(`Delete ${ids.length === 1 ? 'this message' : `these ${ids.length} messages`} for good, on every device?`)) return;
  deleteNews(ids);
});

/** Deletes on the server, and at once here so the list does not wait for the next state. */
function deleteNews(ids: number[]): void {
  const player = me();
  if (!player) return;
  conn.send({ t: 'newsDelete', ids });
  const gone = new Set(ids);
  player.news = (player.news ?? []).filter((n) => !gone.has(n.id));
  renderNewsView();
  renderBell(player);
}

function openStats(playerId: string | undefined = myId): void {
  if (!playerId) return;
  setPlacing(null);
  closeBuildMenu();
  closeBook();
  statsFor = playerId;
  $('stats').hidden = false;
  renderStatsView();
}

function closeStats(): void {
  statsFor = null;
  $('stats').hidden = true;
}

function renderStatsView(): void {
  if (statsFor === null) return;
  // A player who left the game falls back to oneself.
  const shown = world.players.find((p) => p.id === statsFor) ?? me();
  if (!shown) return closeStats();
  renderStats(world.players, shown, myId, (id) => economy(world, id));
}

$('stats-btn').addEventListener('click', () => openStats());
$('stats-close').addEventListener('click', closeStats);
for (const id of ['top', 'stats-players']) {
  $(id).addEventListener('click', (e) => {
    const player = (e.target as HTMLElement).closest<HTMLElement>('[data-player]')?.dataset.player;
    if (player) openStats(player);
  });
}

$('confirm-build').addEventListener('click', () => pending && build(pending.x, pending.y));
$('confirm-cancel').addEventListener('click', () => setPending(null));

/** The middle of this player's buildings, or of the map if there are none. */
function centerOnMine(): void {
  const player = me();
  if (player && needsMainBase(player)) {
    // No main base yet: back to the suggested spot.
    suggestedFor = '';
    return suggestMainBase();
  }
  const mine = world.buildings.filter((b) => b.owner === myId);
  if (mine.length === 0) return scene.centerOn(world.width / 2, world.height / 2);
  const avg = (f: (b: Building) => number) => mine.reduce((sum, b) => sum + f(b), 0) / mine.length + 1;
  scene.centerOn(avg((b) => b.x), avg((b) => b.y));
}

const ZOOM_STEP = 1.4;
$('zoom').addEventListener('click', (e) => {
  const action = (e.target as HTMLElement).closest<HTMLElement>('[data-zoom]')?.dataset.zoom;
  if (action === 'in') scene.zoomBy(ZOOM_STEP);
  else if (action === 'out') scene.zoomBy(1 / ZOOM_STEP);
  else if (action === 'home') centerOnMine();
});

$('speed').addEventListener('click', (e) => {
  const target = e.target as HTMLElement;
  if (target.closest('[data-pause]')) return togglePause();
  const speed = Number(target.closest<HTMLElement>('[data-speed]')?.dataset.speed);
  if (speed) conn.send({ t: 'setSpeed', speed: speed as Speed });
});

// --- Pause (#49): the host stops the game for everyone ------------------------------

const nameOf = (id: string | undefined) => world.players.find((p) => p.id === id)?.name;

function togglePause(): void {
  if (!myId) return;
  const paused = world.pausedBy !== undefined;
  if (host !== myId) return toast(`Only ${nameOf(host) ?? 'the host'} can ${paused ? 'resume' : 'pause'} the game`, 'info');
  conn.send({ t: 'pauseGame', paused: !paused });
}

function renderPause(): void {
  const paused = world.pausedBy !== undefined;
  const isHost = host !== undefined && host === myId;
  const speed = $('speed');
  speed.classList.toggle('paused', paused);
  const button = speed.querySelector<HTMLElement>('[data-pause]')!;
  const verb = paused ? 'Resume' : 'Pause';
  button.setAttribute('aria-label', verb);
  button.setAttribute('aria-disabled', String(!isHost));
  button.title = isHost ? `${verb} (Space)` : `Only ${nameOf(host) ?? 'the host'} can ${verb.toLowerCase()} the game`;
  const banner = $('paused');
  banner.hidden = !paused;
  if (!paused) return;
  const by = world.pausedBy === 'admin' ? 'the server admin' : world.pausedBy === myId ? 'you' : nameOf(world.pausedBy) ?? 'the host';
  const hint = isHost ? 'Space to resume' : 'look around, plan';
  setHtml(banner, `Paused by ${escapeHtml(by)} <span class="dim">· ${hint}</span>`);
  banner.style.top = `${$('top').getBoundingClientRect().bottom + 10}px`;
}

function openMenu(): void {
  setPlacing(null);
  closeStats();
  closeBook();
  closeBuildMenu();
  const name = $<HTMLInputElement>('save-name');
  name.value = `${MAP_TYPE_NAMES[world.settings.mapType]} ${new Date().toLocaleString([], { dateStyle: 'short', timeStyle: 'short' })}`;
  $('menu').hidden = false;
}

function closeMenu(): void {
  $('menu').hidden = true;
}

$('menu-btn').addEventListener('click', openMenu);

// --- Encyclopedia (manual/build.ts, served at /manual/) ------------------------------

const helpFrame = $<HTMLIFrameElement>('help-frame');
const helpOpen = () => !$('help').hidden;

function openHelp(page = ''): void {
  // Keep the page the player was reading unless a particular one is asked for.
  if (page || !helpFrame.getAttribute('src')) helpFrame.src = `manual/${page || 'index.html'}`;
  $('help').hidden = false;
}

function closeHelp(): void {
  $('help').hidden = true;
  helpFrame.blur();
}

$('menu-help').addEventListener('click', () => openHelp());
$('main-help').addEventListener('click', () => openHelp());
$('help-close').addEventListener('click', closeHelp);
// Esc inside the pages closes the overlay as well (same origin).
helpFrame.addEventListener('load', () => {
  helpFrame.contentWindow?.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && !(e.target instanceof HTMLInputElement && e.target.value)) closeHelp();
  });
});
bindGoodGroups();

window.addEventListener('keydown', (e) => {
  if (helpOpen() && e.key === 'Escape') {
    e.stopImmediatePropagation();
    closeHelp();
  }
}, true);
$('menu-close').addEventListener('click', closeMenu);
$('menu-load').addEventListener('click', () => openLoad('menu'));
$('menu-main').addEventListener('click', () => {
  wantGame = false;
  conn.send({ t: 'leaveGame' });
});
$('menu-end').addEventListener('click', () => {
  if (!confirm('End this game for everyone? It is kept as “Autosave” in Load game.')) return;
  switchedByMe = true;
  wantGame = false;
  conn.send({ t: 'closeGame' });
});
$('save-form').addEventListener('submit', (e) => {
  e.preventDefault();
  conn.send({ t: 'saveGame', name: $<HTMLInputElement>('save-name').value });
});

window.addEventListener('keydown', (e) => {
  if (screen !== 'game' || !myId || (e.target as HTMLElement).tagName === 'INPUT') return;
  if (helpOpen()) return;
  if (!$('menu').hidden) {
    if (e.key === 'Escape') closeMenu();
    return;
  }
  if (statsFor !== null) {
    if (e.key === 'Escape' || e.key === 's' || e.key === 'S') closeStats();
    return;
  }
  if (newsUnreadFrom !== null) {
    if (e.key === 'Escape' || e.key === 'i' || e.key === 'I') closeNews();
    return;
  }
  if (book !== null) {
    const key = e.key.toLowerCase();
    if (e.key === 'Escape' || (key === 'r' && book === 'research') || (key === 'm' && book === 'market')) closeBook();
    return;
  }
  if (e.key === 'r' || e.key === 'R') return openBook('research');
  if (e.key === 'm' || e.key === 'M') return openBook('market');
  if (e.key === 's' || e.key === 'S') return openStats();
  if (e.key === 'i' || e.key === 'I') return openNews();
  if (e.key === 'e' || e.key === 'E') return openHelp();
  if (e.key === 'b' || e.key === 'B') return setBuildBarOpen(!isBuildBarOpen());
  if (/^[1-9]$/.test(e.key)) buildKey(Number(e.key));
  else if (e.key === 'Escape') {
    if (plantFor !== null) setPlantFor(null);
    else if (isBuildMenuOpen()) closeBuildMenu();
    else if (placing) setPlacing(null);
    else if (selectedId !== null) select(null);
    else openMenu();
  } else if (e.key === 'u' || e.key === 'U') act('upgrade');
  else if (e.key === 'p' || e.key === 'P') act('toggle');
  else if (e.key === 'Delete') act('demolish');
  else if (e.key === ' ') {
    e.preventDefault();
    togglePause();
  }
  else if (e.key === '+' || e.key === '=') scene.zoomBy(ZOOM_STEP);
  else if (e.key === '-') scene.zoomBy(1 / ZOOM_STEP);
  else if (e.key === 'h' || e.key === 'H') centerOnMine();
  else if (e.key === 'n' || e.key === 'N') setNerd(!isNerd());
});
$('menu-nerd').addEventListener('click', () => setNerd(!isNerd()));
setNerd(isNerd());
$('menu-sound').addEventListener('click', () => setSound(!isSound()));
setSound(isSound());

function frame(): void {
  tickPanel(selected(), me()?.traders ?? {}, (performance.now() - receivedAt) * pace());
  nerdFrame();
  if (screen === 'game') renderNerd({ world, player: me(), hover: hoverCell, selected: selected() });
  requestAnimationFrame(frame);
}

showScreen('main');
conn.connect();
frame();
