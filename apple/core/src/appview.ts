// Builds the AppView: the screens before the game (main.ts renderMain, renderConfigurator,
// renderSaves, renderLogin; client/index.html), the pause menu, victory, help, and the HUD.
import { addA11y, mapLabel } from './a11y.ts';
import {
  MAP_SIZES,
  PLAYER_COLORS,
  TERRAIN_CODES,
  generateTiles,
  type GameSettings,
  type Terrain,
} from '../../../shared/src/index.ts';
import { FPS_OPTIONS, MAP_TYPE_NAMES, UI_SCALES, type ClientCore } from './core.ts';
import { button } from './events.ts';
import { buildBarView, buildMenuView, confirmView, placingPillView } from './buildbar.ts';
import { marketView } from './market.ts';
import { panelView } from './panel.ts';
import { researchView } from './research.ts';
import { dot, formatPlayTime, formatTimes, makeButton, rich } from './rich.ts';
import { newsView } from './news.ts';
import { statsView } from './stats.ts';
import { tipView } from './tips.ts';
import { pauseBannerView, topBarView } from './topbar.ts';
import type { AppView, CommandsView, GameHud, LoadView, LoginView, MainMenuView, NewGameView, Part, PauseMenuView, Rich, SegmentGroup, SettingsView, VictoryView } from './view.ts';

/** preview.ts COLORS. */
const COLORS: Record<Terrain, [number, number, number]> = {
  grass: [109, 144, 65],
  forest: [54, 92, 48],
  shallow: [60, 167, 166],
  ocean: [31, 111, 168],
  mountain: [123, 135, 148],
};
const cssColor = ([r, g, b]: [number, number, number]) => `#${[r, g, b].map((n) => n.toString(16).padStart(2, '0')).join('')}`;

/** Names of config.ts PLAYER_COLORS, in the same order, for VoiceOver (the browser has none). */
const COLOR_NAMES = ['red', 'blue', 'orange', 'purple'];

export function describeGoals(settings: GameSettings): string {
  const goals = [
    settings.peopleGoal ? `${settings.peopleGoal} people` : '',
    settings.goldGoal ? `${settings.goldGoal.toLocaleString('en-US')} gold` : '',
  ].filter(Boolean);
  const opponent = settings.bot ? ` · ${settings.bot} computer opponent` : '';
  return `${goals.length ? `goal ${goals.join(' or ')}` : 'endless'}${opponent}`;
}

export function describeGame(settings: GameSettings, players: { name: string; color: string }[]): Rich {
  const { width, height } = MAP_SIZES[settings.mapSize];
  const map = `${MAP_TYPE_NAMES[settings.mapType]} ${width}×${height} · seed ${settings.seed} · ${describeGoals(settings)}`;
  const dots: Part[] = players.flatMap((p, i) => [...(i ? [{ text: ' ' }] : []), dot(p.color), { text: p.name }]);
  return dots.length ? rich(`${map} · `, dots) : rich(map);
}

function mainMenu(c: ClientCore): MainMenuView {
  // Continue: this app's own game, if it still runs (sessions from older versions name no game).
  const tabGame = c.current?.gameId ?? null;
  const own = tabGame ? c.games.find((g) => g.id === tabGame) : undefined;
  const canContinue = c.current !== null && (own !== undefined || (!tabGame && c.games.length > 0));
  const others = c.games.filter((g) => g !== own);
  return {
    title: 'Plebus',
    subtitle: c.local ? 'Offline: your own games on this device.' : 'Build a small economy on a shared island.',
    continue: canContinue ? makeButton('main.continue', 'Continue', true, 'primary') : null,
    current: own ? rich('Your game: ', describeGame(own.settings, own.players)) : [],
    gamesTitle: c.local ? 'Your running games' : 'Running games',
    games: others.map((g) => ({
      id: g.id,
      title: g.players.length ? `${g.players.length} player${g.players.length === 1 ? '' : 's'}` : 'No players yet',
      date: `${g.paused ? 'paused · ' : ''}played ${formatPlayTime(g.time)}`,
      meta: describeGame(g.settings, g.players),
      open: makeButton(`game.open:${g.id}`, 'Open'),
    })),
    newGame: makeButton('main.new', 'New game', true, 'action'),
    loadGame: makeButton('main.load', 'Load game', true, 'action'),
    encyclopedia: makeButton('main.help', 'Encyclopedia', true, 'action'),
    mode: c.local ? makeButton('main.online', 'Play online', true, 'action') : makeButton('main.offline', 'Play offline', true, 'action'),
    settings: makeButton('main.settings', 'Settings', true, 'action'),
    version: `Version ${c.version}`,
  };
}

/** The segmented controls of index.html #newgame, in their order. */
const SETTINGS: { key: keyof GameSettings; label: string; options: { value: string; label: string; small?: string }[] }[] = [
  { key: 'start', label: 'Starting resources', options: [{ value: 'little', label: 'Little', small: '50' }, { value: 'middle', label: 'Middle', small: '75' }, { value: 'much', label: 'Much', small: '100' }] },
  { key: 'mapType', label: 'Map type', options: [{ value: 'island', label: 'Island' }, { value: 'coast', label: 'Coast' }, { value: 'lakes', label: 'Lakes' }, { value: 'land', label: 'Land' }] },
  {
    key: 'mapSize',
    label: 'Map size',
    options: [{ value: 'small', label: 'Small', small: '128×80' }, { value: 'medium', label: 'Medium', small: '192×120' }, { value: 'large', label: 'Large', small: '256×160' }, { value: 'huge', label: 'Huge', small: '384×240' }],
  },
  { key: 'peopleGoal', label: 'Victory: people', options: [{ value: '0', label: 'Off' }, { value: '500', label: '500' }, { value: '1000', label: '1000' }, { value: '1500', label: '1500' }] },
  { key: 'goldGoal', label: 'Victory: gold', options: [{ value: '0', label: 'Off' }, { value: '5000', label: '5k' }, { value: '35000', label: '35k' }, { value: '125000', label: '125k' }] },
  // #19: index.html data-setting="bot"; "none" stands for no opponent (undefined).
  { key: 'bot', label: 'Computer opponent', options: [{ value: 'none', label: 'None' }, { value: 'easy', label: 'Easy' }, { value: 'medium', label: 'Medium' }, { value: 'hard', label: 'Hard' }] },
];

let previewCache: { key: string; tiles: string } = { key: '', tiles: '' };

function newGame(c: ClientCore): NewGameView {
  const s = c.newSettings;
  const { width, height } = MAP_SIZES[s.mapSize];
  const small = MAP_SIZES.small;
  const times = (width * height) / (small.width * small.height);
  const size = s.mapSize[0]!.toUpperCase() + s.mapSize.slice(1);
  // On a phone the frame is small: the map fills it (toScale = false); the size is in the text below.
  const key = `${s.seed}/${s.mapType}/${s.mapSize}`;
  if (previewCache.key !== key) previewCache = { key, tiles: generateTiles(s).map((t) => TERRAIN_CODES[t]).join('') };
  const groups: SegmentGroup[] = SETTINGS.map((g) => ({
    key: g.key,
    label: g.label,
    options: g.options.map((o) => ({
      label: o.label,
      small: o.small ?? null,
      selected: o.value === String(g.key === 'bot' ? (s.bot ?? 'none') : s[g.key]),
      action: button(`newgame.set:${g.key}:${o.value}`),
    })),
  }));
  return {
    title: 'New game',
    groups,
    seedLabel: 'Seed',
    seed: String(s.seed),
    randomSeed: makeButton('newgame.random', 'Random seed', true, 'action'),
    hint: 'Starting resources: wood, stone and money, and your storage before warehouses. The first player to reach a victory goal wins; with both goals off the game is endless. A computer opponent races you to the goals by the same rules; the game stands still while no person plays in it. The same seed, type and size always give the same map.',
    preview: { width, height, tiles: previewCache.tiles, key },
    previewLabel: 'Map preview',
    colors: Object.fromEntries((Object.keys(COLORS) as Terrain[]).map((t) => [TERRAIN_CODES[t], cssColor(COLORS[t])])),
    sizeText: `${size}: ${width} × ${height} cells${times > 1 ? ` · ${formatTimes(times)}× the area of Small` : ''}`,
    back: makeButton('newgame.back', 'Back', true, 'action'),
    start: makeButton('newgame.start', 'Start game', true, 'primary'),
  };
}

function load(c: ClientCore): LoadView {
  return {
    title: 'Load game',
    loading: c.savesLoading,
    empty: c.savesLoading ? 'Loading…' : 'No saved games yet. Save one from the menu while playing.',
    saves: c.saves.map((s) => ({
      id: s.id,
      name: s.name,
      date: new Date(s.savedAt).toLocaleString(),
      meta: rich(describeGame(s.settings, s.players), ` · played ${formatPlayTime(s.time)}`),
      load: makeButton(`load.open:${s.id}`, s.name),
    })),
    back: makeButton('load.back', 'Back', true, 'action'),
  };
}

function login(c: ClientCore): LoginView {
  const { world } = c;
  const taken = new Set(world.players.map((p) => p.color));
  if (!c.chosenColor || taken.has(c.chosenColor)) c.chosenColor = PLAYER_COLORS.find((col) => !taken.has(col));
  return {
    title: 'Plebus',
    game: rich('Join this game: ', describeGame(world.settings, world.players)),
    continueAs: c.known
      .filter((s) => (s.gameId ? s.gameId === c.gameId : true) && world.players.some((p) => p.name === s.name))
      .map((s) => makeButton(`login.continue:${s.token}`, `Continue as ${s.name}`, true, 'action')),
    nameLabel: 'Your name',
    name: c.name,
    namePlaceholder: 'e.g. Milan',
    nameMax: 16,
    colorLabel: 'Colour',
    colors: PLAYER_COLORS.map((col, i) => ({ color: col, label: `Colour ${COLOR_NAMES[i] ?? i + 1}`, selected: col === c.chosenColor, enabled: !taken.has(col), action: button(`login.color:${col}`) })),
    error: c.loginError,
    join: makeButton('login.join', 'Join the game', true, 'primary'),
    back: makeButton('login.back', 'Main menu', true, 'action'),
  };
}

/** index.html `dl.for-keys` (kbd tags become plain text). */
const KEY_CONTROLS = [
  { term: 'Build bar', text: 'Open a category, pick a building, click the map to place it' },
  { term: '1–9', text: 'Open a category of the build bar, then pick its building by number (1 1 = woodcutter)' },
  { term: 'Right click, Esc', text: 'Stop placing / deselect' },
  { term: 'U P Del', text: 'Upgrade, pause, demolish the selected building' },
  { term: 'Space', text: 'Pause or resume the game for everyone (player 1, or the next player online)' },
  { term: 'Drag, wheel', text: 'Move and zoom the map' },
  { term: '+ − H', text: 'Zoom, centre on your buildings' },
  { term: 'S', text: 'Statistics: production and use per resource, every player' },
  { term: 'R M', text: 'Research book of your library, market of your harbor or caravan post' },
  { term: 'B', text: 'Fold the build bar away or open it again (also its hammer button)' },
  { term: 'N', text: "Nerd mode: frame rate, network, timers, economy per minute, the cell under the pointer and the selected building's raw data" },
  { term: 'E', text: "Encyclopedia: every building, good and research with numbers; ? in a building's panel opens its page; also in this menu" },
  { term: 'Woodcutter', text: 'Selected, it shows its reach; Plant trees, then click a free cell in reach' },
];

/** index.html `dl.for-touch`, plus the app's long press (its hover). */
const TOUCH_CONTROLS = [
  { term: 'Tap', text: 'Open a category and pick a building; tap the map to show the spot, tap again or Build to place it; ✕ stops' },
  { term: 'Tap a building', text: 'Details, upgrade, pause and demolish in the panel; the library opens the research book, the harbor the market' },
  { term: 'Drag, pinch', text: 'Move and zoom the map; the buttons on the right zoom and centre' },
  { term: 'Long press', text: 'What is on a cell: forest, ore, water, a building, or why a building fits or not' },
];

/** How long the server must stay away before the banner offers offline play (#108). */
export const OFFER_OFFLINE_MS = 10_000;

/** The offline banner offers the app's own server: not on it already, and the server away for 10 s. */
export function canOfferOffline(c: ClientCore, now: number): boolean {
  return !c.local && !c.online && c.offlineSince !== null && now - c.offlineSince >= OFFER_OFFLINE_MS;
}

/** index.html `#offline`; with the seconds to the next try when the app knows them (#102). */
export function offlineText(c: ClientCore, now: number): string {
  const s = c.reconnectAt === null ? 0 : Math.ceil((c.reconnectAt - now) / 1000);
  return s > 0 ? `Connection lost, reconnecting in ${s} s…` : 'Connection lost, reconnecting…';
}

function pauseMenu(c: ClientCore): PauseMenuView {
  return {
    title: 'Menu',
    saveTitle: 'Save game',
    saveName: c.saveName,
    saveMax: 40,
    save: makeButton('menu.save', 'Save', true, 'action'),
    // index.html .for-keys / .for-touch: with a hardware keyboard the keyboard list, else touch.
    controlsTitle: c.keyboard ? 'Controls' : 'Touch',
    controls: c.keyboard ? KEY_CONTROLS : TOUCH_CONTROLS,
    encyclopedia: makeButton('menu.help', 'Encyclopedia', true, 'action'),
    settings: makeButton('menu.settings', 'Settings', true, 'action'),
    loadGame: makeButton('menu.load', 'Load game', true, 'action'),
    mainMenu: makeButton('menu.main', 'Main menu', true, 'action'),
    hint: 'Main menu leaves the game; it runs on and you can come back. End game stops it for everyone and keeps it as “Autosave” in Load game.',
    endGame: makeButton('menu.end', 'End game for everyone', true, 'danger'),
    endGameConfirm: 'End this game for everyone? It is kept as “Autosave” in Load game.',
    close: makeButton('menu.close', 'Back to the game', true, 'primary'),
    version: `Version ${c.version}`,
  };
}

/** The settings (app only, Auftrag 35): what was in the pause menu plus the interface size. */
function settingsView(c: ClientCore): SettingsView {
  return {
    title: 'Settings',
    uiScale: {
      key: 'uiScale',
      label: 'Interface size',
      options: UI_SCALES.map((s) => ({ label: `${Math.round(s * 100)} %`, small: s === 1 ? 'Default' : s >= 1.5 ? 'For large screens' : null, selected: s === c.uiScale, action: button(`settings.uiScale:${s}`) })),
    },
    nerd: makeButton('menu.nerd', `Nerd mode: ${c.nerdOn ? 'on' : 'off'}`, true, 'action'),
    sound: makeButton('menu.sound', `Sound: ${c.sound ? 'on' : 'off'}`, true, 'action'),
    fps: {
      key: 'fps',
      label: 'Frame rate',
      options: FPS_OPTIONS.map((f) => ({ label: `${f} fps`, small: f === 120 ? 'Smoothest, uses the most battery' : null, selected: f === c.fps, action: button(`menu.fps:${f}`) })),
    },
    renderer: c.nerdOn
      ? {
          key: 'renderer',
          label: 'Map renderer',
          options: [
            { label: '2D', small: null, selected: c.renderer === '2d', action: button('menu.renderer:2d') },
            { label: '3D (prototype)', small: 'RealityKit: 3D woodcutters, the rest as boards', selected: c.renderer === '3d', action: button('menu.renderer:3d') },
          ],
        }
      : null,
    close: makeButton('settings.close', 'Done', true, 'primary'),
  };
}

function victory(c: ClientCore): VictoryView | null {
  const { winner } = c.world;
  if (!c.victoryOpen || !winner) return null;
  const goal = winner.goal === 'people' ? `${c.world.settings.peopleGoal} people` : `${c.world.settings.goldGoal.toLocaleString('en-US')} gold`;
  return {
    title: winner.playerId === c.myId ? 'You win!' : `${winner.name} wins!`,
    text: `Reached ${goal} after ${formatPlayTime(winner.time)} of play. The game goes on.`,
    close: makeButton('victory.close', 'Play on', true, 'primary'),
  };
}

function hud(c: ClientCore, now: number): GameHud | null {
  const topBar = topBarView(c);
  if (c.screen !== 'game' || !topBar) return null;
  return {
    topBar,
    buildBar: buildBarView(c),
    buildMenu: buildMenuView(c),
    placingPill: placingPillView(c),
    confirm: confirmView(c),
    panel: panelView(c, now),
    pauseBanner: pauseBannerView(c),
    tip: tipView(c),
    nerd: c.nerdOn ? c.nerd.view(c, now) : null,
    zoom: { home: makeButton('zoom.home', 'Centre on my buildings'), zoomIn: 'Zoom in', zoomOut: 'Zoom out' },
    mapLabel: mapLabel(c),
  };
}

/** The Mac menu bar: each item is a button of a screen, enabled only where that screen is. */
function commands(c: ClientCore): CommandsView {
  const inGame = c.screen === 'game' && c.myId !== undefined;
  const paused = c.world.pausedBy !== undefined;
  const isHost = c.host !== undefined && c.host === c.myId;
  return {
    newGame: makeButton('main.new', 'New Game', c.screen === 'main'),
    // Saving happens in the pause menu (name field), like in the browser.
    save: makeButton('top.menu', 'Save Game…', inGame && !c.menuOpen),
    load: makeButton(inGame ? 'menu.load' : 'main.load', 'Load Game…', c.screen === 'main' || inGame),
    encyclopedia: makeButton('main.help', 'Encyclopedia', true),
    pause: makeButton('top.pause', paused ? 'Resume Game' : 'Pause Game', inGame && isHost),
    // ⌘, (Auftrag 35): from the pause menu it goes back there, else back to where you were.
    settings: makeButton('settings.open', 'Settings…', c.settingsFrom === null),
  };
}

export function buildView(c: ClientCore, now: number): AppView {
  const inGame = c.screen === 'game';
  const research = inGame ? researchView(c) : null;
  const market = inGame ? marketView(c) : null;
  // main.ts renderBook closes the market when the last post is gone.
  if (c.book === 'market' && !market && inGame) c.book = null;
  const stats = inGame ? statsView(c) : null;
  if (c.statsFor !== null && !stats && inGame) c.statsFor = null;
  const menu = inGame && c.menuOpen ? pauseMenu(c) : null;
  const settings = c.settingsFrom !== null ? settingsView(c) : null;
  const victoryView = inGame ? victory(c) : null;
  const news = inGame ? newsView(c) : null;
  if (c.newsUnreadFrom !== null && !news && inGame) c.newsUnreadFrom = null;
  const overlay: AppView['overlay'] = c.helpOpen
    ? 'help'
    : settings
      ? 'settings'
      : menu
      ? 'menu'
      : stats
        ? 'stats'
        : news
          ? 'news'
          : research
          ? 'research'
          : market
            ? 'market'
            : victoryView
              ? 'victory'
              : null;
  const game = hud(c, now);
  const view: AppView = {
    screen: c.screen,
    overlay,
    version: c.version,
    offline: !c.online,
    offlineText: offlineText(c, now),
    offlinePlay: canOfferOffline(c, now) ? makeButton('offline.play', 'Play offline', true, 'action') : null,
    fps: c.fps,
    renderer: c.nerdOn && c.renderer === '3d' ? '3d' : '2d',
    sound: c.sound,
    uiScale: c.uiScale,
    keyboard: c.keyboard,
    commands: commands(c),
    toasts: c.toasts.filter((t) => t.until > now),
    mainMenu: c.screen === 'main' ? mainMenu(c) : null,
    newGame: c.screen === 'newgame' ? newGame(c) : null,
    load: c.screen === 'load' ? load(c) : null,
    login: c.screen === 'login' ? login(c) : null,
    game,
    menu,
    settings,
    stats,
    research,
    market,
    news,
    help: c.helpPage ? { url: `${c.manualBase}${c.helpPage}`, open: c.helpOpen, close: makeButton('help.close', 'Close encyclopedia'), title: 'Encyclopedia', external: 'Open in Safari', failText: 'The encyclopedia needs a connection.' } : null,
    victory: victoryView,
  };
  return addA11y(view, game?.topBar.newsCount ?? null);
}
