// The client core: the browser's client/src/main.ts as a state machine without DOM. Server
// messages and player events go in, view models (view.ts) come out. Ported 1:1; where the
// app differs from the browser it says so in a comment.
import {
  DEFAULT_SETTINGS,
  PLAYER_COLORS,
  TERRAIN_CODES,
  buildLock,
  buildingAt,
  checkPlacement,
  caravanOf,
  harborOf,
  isPlanting,
  libraryOf,
  reforestLock,
  workArea,
  buildCost,
  needsMainBase,
  startArea,
  startCheck,
  suggestStart,
  territoryGainCells,
  territoryLock,
  woodcutterForecast,
  marketReach,
  meadowCells,
  meadowForecast,
  usesMeadow,
  type AutoSell,
  type Building,
  type BuildingType,
  type ClientMessage,
  type GameInfo,
  type GameSettings,
  type Player,
  type NewsKind,
  type Resource,
  type Result,
  type SaveInfo,
  type ServerMessage,
  type Speed,
  type TechId,
  type Terrain,
  type TradeRoute,
  type World,
} from '../../../shared/src/index.ts';
import type { CoreEvent } from './events.ts';
import type { AppView, Haptic, InitData, KnownSession, Output, Renderer, StoreOp, Toast } from './view.ts';
import { CATEGORIES, type Category } from './buildbar.ts';
import { rulesFrom, postToShow } from './market.ts';
import { selectedTechFor } from './research.ts';
import { buildView, canOfferOffline, offlineText } from './appview.ts';
import { SceneModel } from './scene.ts';
import { NerdModel } from './nerd.ts';
import { newsToast } from './news.ts';

const TERRAIN = Object.fromEntries(Object.entries(TERRAIN_CODES).map(([terrain, code]) => [code, terrain])) as Record<string, Terrain | undefined>;
export const CONFIRM_MS = 3000;
const TOAST_MS = 3000;
export const ZOOM_STEP = 1.4;

export type PanelAction =
  | 'upgrade' | 'upgradeFree' | 'toggle' | 'demolish' | 'research' | 'market' | 'priority' | 'fullCut' | 'autoPlant' | 'digDeeper' | 'plant' | 'reserves' | 'help';

/** Frame rates the app offers for the map; 120 drains the battery, so 60 is the default. */
export const FPS_OPTIONS = [30, 60, 120] as const;
export type Fps = (typeof FPS_OPTIONS)[number];
export const DEFAULT_FPS: Fps = 60;
/** Interface sizes (Auftrag 35): 1 = 100 %. */
export const UI_SCALES = [0.75, 1, 1.25, 1.5, 2] as const;

export class ClientCore {
  // --- the browser's state (main.ts) ---
  readonly world: World = {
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
  gameId: string | undefined;
  host: string | undefined;
  games: GameInfo[] = [];
  /** `now` when the last state arrived (main.ts receivedAt). */
  receivedAt = 0;
  screen: AppView['screen'] = 'main';
  wantGame: boolean;
  switchedByMe = false;
  loadReturnsTo: 'main' | 'menu' = 'main';
  myId: string | undefined;
  placing: BuildingType | null = null;
  statsFor: string | null = null;
  /** news.ts / main.ts newsUnreadFrom: read up to this id when the list was opened; null = closed. */
  newsUnreadFrom: number | null = null;
  /** news.ts toastedUpTo: the last message that got its toast; undefined until the first state. */
  newsToastedUpTo: number | undefined;
  book: 'research' | 'market' | null = null;
  plantFor: number | null = null;
  pending: { x: number; y: number } | null = null;
  selectedId: number | null = null;
  demolishArmedUntil = 0;
  chosenColor: string | undefined;
  newSettings: GameSettings;
  victoryShownFor: string | undefined;
  victoryOpen = false;
  menuOpen = false;
  helpOpen = false;
  helpPage: string | undefined;
  suggestedFor = '';
  /** null = not asked yet; [] while loading is `savesLoading`. */
  saves: SaveInfo[] = [];
  savesLoading = false;
  // --- ui.ts state ---
  openGroups = new Set<string>();
  buildBarOpen: boolean;
  /** The map's frame rate (app setting). */
  fps: Fps;
  /** The chosen map renderer (#99); shown only while nerd mode is on. */
  renderer: Renderer;
  openCategory: Category | null = null;
  /** The card touched last in the build menu (the browser's mouse hover; touch shows the category). */
  hovered: BuildingType | null = null;
  // --- library.ts / market.ts state ---
  selectedTech: TechId | null = null;
  shownRoute: TradeRoute | undefined;
  // --- text fields ---
  name = '';
  loginError = '';
  saveName = '';
  // --- the app's own ---
  online = false;
  /** Playing on the app's own server (#108). */
  readonly local: boolean;
  /** Since when the server cannot be reached (#108: offer offline play after a while); null while online. */
  offlineSince: number | null;
  private offerShown = false;
  /** When the connection tries again while offline (#102); null when nobody said. */
  reconnectAt: number | null = null;
  /** The offline text last shown, so the tick redraws only when its seconds change. */
  private offlineShown = '';
  /** The long-press cell (the browser's hover) and whether a finger holds it. */
  hoverCell: { x: number; y: number } | undefined;
  /** A finger presses (long press) or the pointer hovers: the tip and ghost show at hoverCell. */
  pressing = false;
  /** A hardware keyboard is connected: key hints and the browser's keyboard texts. */
  keyboard: boolean;
  toasts: Toast[] = [];
  private toastId = 0;
  known: KnownSession[];
  current: { token: string; gameId: string | null } | null;
  nerdOn: boolean;
  /** Sound on (#37, client/src/sound.ts): off by default, remembered. */
  sound: boolean;
  /** Interface size (Auftrag 35), one of UI_SCALES. */
  uiScale: number;
  /** The settings are open, opened from the main menu or the pause menu (Auftrag 35). */
  settingsFrom: 'main' | 'menu' | null = null;
  readonly version: string;
  readonly manualBase: string;
  private seedCounter: number;
  private readonly epochAtInit: number;
  readonly scene: SceneModel;
  readonly nerd = new NerdModel();
  /** Size of the last server message in characters (nerd mode). */
  lastMessageSize = 0;
  private cameraSeq = 0;
  private out: Output = ClientCore.emptyOutput();
  /** Bumps when the map (terrain) changed. */
  terrainKey = '';
  /** InitData.openGame, until it was opened (#101). */
  private autoOpen: string | undefined;

  constructor(init: InitData) {
    this.version = init.version;
    this.manualBase = init.manualBase;
    this.known = init.known ?? [];
    this.current = init.current ?? null;
    this.nerdOn = init.nerd ?? false;
    this.sound = init.sound === true;
    this.uiScale = (UI_SCALES as readonly number[]).includes(init.uiScale ?? 1) ? (init.uiScale ?? 1) : 1;
    this.buildBarOpen = init.buildBarOpen ?? true;
    this.keyboard = init.keyboard ?? false;
    this.fps = FPS_OPTIONS.includes(init.fps as Fps) ? (init.fps as Fps) : DEFAULT_FPS;
    this.renderer = init.renderer === '3d' ? '3d' : '2d';
    this.seedCounter = init.randomSeed ?? 0;
    this.epochAtInit = (init.epochMs ?? 0) - (init.nowMs ?? 0);
    this.wantGame = this.current !== null;
    this.autoOpen = init.openGame;
    this.local = init.local === true;
    this.offlineSince = init.nowMs ?? 0;
    // Alone on the app's own server, a game without a computer opponent has nobody to play against.
    this.newSettings = { seed: this.randomSeed(), ...DEFAULT_SETTINGS, ...(this.local ? { bot: 'medium' as const } : {}) };
    this.scene = new SceneModel(this);
  }

  static emptyOutput(): Output {
    return { send: [], store: [], haptic: null, open: null, camera: null, viewChanged: false, sceneChanged: false, terrainChanged: false, server: null };
  }

  /** The browser's Math.random seeds: Swift passes a random start; each further one is derived. */
  randomSeed(): number {
    this.seedCounter = (Math.imul(this.seedCounter ^ 0x5deece66, 1103515245) + 12345) >>> 0;
    return this.seedCounter % 1_000_000;
  }

  /** Wall-clock time (ms since 1970) at `now`, for the default save name. */
  wallClock(now: number): number {
    return this.epochAtInit + now;
  }

  me(): Player | undefined {
    return this.world.players.find((p) => p.id === this.myId);
  }

  selected(): Building | undefined {
    return this.world.buildings.find((b) => b.id === this.selectedId);
  }

  /** Game time runs this many times faster than real time; 0 while paused. */
  pace(): number {
    return this.world.pausedBy === undefined ? this.world.speed : 0;
  }

  // --- output ---

  private flush(): Output {
    const out = this.out;
    out.sceneChanged = this.scene.commit() || out.sceneChanged;
    this.out = ClientCore.emptyOutput();
    return out;
  }

  send(msg: ClientMessage): void {
    // The browser drops messages while offline (net.ts); so does the app's connection.
    this.out.send.push(msg);
  }

  store(op: StoreOp): void {
    this.out.store = this.out.store.filter((o) => o.set !== op.set);
    this.out.store.push(op);
  }

  haptic(kind: Haptic): void {
    this.out.haptic = kind;
  }

  centerOn(x: number, y: number): void {
    this.out.camera = { centerOn: { x, y }, zoomBy: null, seq: ++this.cameraSeq };
  }

  /** Zoom around the middle of the screen (scene.zoomBy); zooming itself is Swift's. */
  zoomBy(factor: number): void {
    this.out.camera = { centerOn: null, zoomBy: factor, seq: ++this.cameraSeq };
  }

  changed(): void {
    this.out.viewChanged = true;
  }

  toast(message: string, kind: 'error' | 'info' = 'error', now = this.lastNow): void {
    this.toasts.push({ id: ++this.toastId, text: message, kind, until: now + TOAST_MS });
    if (kind === 'error') this.haptic('warning');
    this.changed();
  }

  /** The `now` of the call being handled, for toasts and arming. */
  lastNow = 0;

  // --- entry points ---

  server(raw: string, now: number): Output {
    this.lastNow = now;
    this.lastMessageSize = raw.length;
    this.onMessage(JSON.parse(raw) as ServerMessage, now);
    return this.flush();
  }

  connection(online: boolean, now: number): Output {
    this.lastNow = now;
    if (online !== this.online) this.changed();
    if (!online && this.online) this.nerd.reconnect();
    this.online = online;
    if (online) {
      this.offlineSince = null;
      this.reconnectAt = null;
      // A new connection is in no game: look at this game again, or resume the session.
      const token = this.current?.token;
      if (this.gameId !== undefined) this.send({ t: 'watch', id: this.gameId });
      else if (this.wantGame && token) this.send({ t: 'resume', token });
      // The browser asks for the list on showScreen('main'), which ran before the socket opened.
      if (this.screen === 'main') this.send({ t: 'listGames' });
    } else {
      this.offlineSince ??= now;
      this.haptic('error');
    }
    return this.flush();
  }

  event(e: CoreEvent, now: number): Output {
    this.lastNow = now;
    switch (e.e) {
      case 'tapCell':
        this.onTap(e.x, e.y, e.pointer !== true);
        break;
      case 'hoverCell':
        // main.ts onHover: a mouse has a real hover, so tip, ghost and area follow it.
        if (this.hoverCell?.x === e.x && this.hoverCell?.y === e.y && this.pressing) break;
        this.hoverCell = { x: e.x, y: e.y };
        this.pressing = true;
        this.changed();
        this.scene.touch();
        break;
      case 'hoverEnd':
        if (!this.pressing && this.hoverCell === undefined) break;
        this.pressing = false;
        this.hoverCell = undefined;
        this.changed();
        this.scene.touch();
        break;
      case 'key':
        this.onKey(e.key, now);
        break;
      case 'keyboard':
        if (this.keyboard !== e.present) {
          this.keyboard = e.present;
          this.changed();
        }
        break;
      case 'pressCell':
        this.hoverCell = { x: e.x, y: e.y };
        this.pressing = true;
        this.changed();
        this.scene.touch();
        break;
      case 'pressEnd':
        this.pressing = false;
        this.hoverCell = undefined;
        this.changed();
        this.scene.touch();
        break;
      case 'cancel':
        this.onCancel();
        break;
      case 'rightClick':
        // main.ts onCancel: plant mode, placing, selection — menus stay as they are.
        if (this.plantFor !== null) this.setPlantFor(null);
        else if (this.placing) this.setPlacing(null);
        else this.select(null);
        break;
      case 'button':
        this.onButton(e.id, now);
        break;
      case 'input':
        this.onInput(e.field, e.value, e.key, e.commit === true);
        break;
      case 'nerdClient':
        this.nerd.client(e);
        if (this.nerdOn) this.changed();
        break;
      case 'tick':
        this.onTick(now);
        break;
      case 'reconnect':
        this.reconnectAt = now + e.inMs;
        this.changed();
        break;
      case 'memoryWarning':
        this.nerd.memoryWarning();
        if (this.nerdOn) this.changed();
        break;
    }
    return this.flush();
  }

  view(now: number): AppView {
    this.lastNow = now;
    return buildView(this, now);
  }

  // --- the map (Scene handlers of main.ts, touch = true) ---

  private onTap(x: number, y: number, touch = true): void {
    if (this.screen !== 'game') return;
    // A tap on the map closes the build menu, like stepping away from it.
    if (this.openCategory !== null) return this.closeBuildMenu();
    if (this.plantFor !== null) return this.plantAt(x, y);
    if (this.placing) {
      // A finger has no hover: the first tap shows the spot, the second one builds.
      if (touch && (this.pending?.x !== x || this.pending?.y !== y)) this.setPending({ x, y });
      else this.build(x, y);
      return;
    }
    this.select(buildingAt(this.world, x, y)?.id ?? null);
  }

  /** Right click / Esc on the map; on the phone the ✕ and back gestures. */
  private onCancel(): void {
    if (this.helpOpen) return this.closeHelp();
    if (this.settingsFrom !== null) return this.closeSettings();
    if (this.menuOpen) return this.closeMenu();
    if (this.statsFor !== null) return this.closeStats();
    if (this.newsUnreadFrom !== null) return this.closeNews();
    if (this.book !== null) return this.closeBook();
    if (this.plantFor !== null) this.setPlantFor(null);
    else if (this.openCategory !== null) this.closeBuildMenu();
    else if (this.placing) this.setPlacing(null);
    else this.select(null);
  }

  /**
   * A hardware key (main.ts: the help overlay's capture handler, then the game handler).
   * Swift sends keys only while no text field has focus (the browser's INPUT rule).
   */
  private onKey(key: string, now: number): void {
    if (this.helpOpen && key === 'Escape') return this.closeHelp();
    // The settings take no game keys; Esc closes them (Auftrag 35).
    if (this.settingsFrom !== null && !this.helpOpen) {
      if (key === 'Escape') this.closeSettings();
      return;
    }
    if (this.screen !== 'game' || !this.myId) return;
    if (this.helpOpen) return;
    if (this.menuOpen) {
      if (key === 'Escape') this.closeMenu();
      return;
    }
    if (this.statsFor !== null) {
      if (key === 'Escape' || key === 's' || key === 'S') this.closeStats();
      return;
    }
    if (this.newsUnreadFrom !== null) {
      if (key === 'Escape' || key === 'i' || key === 'I') this.closeNews();
      return;
    }
    if (this.book !== null) {
      const lower = key.toLowerCase();
      if (key === 'Escape' || (lower === 'r' && this.book === 'research') || (lower === 'm' && this.book === 'market')) this.closeBook();
      return;
    }
    if (key === 'r' || key === 'R') return this.openBook('research');
    if (key === 'm' || key === 'M') return this.openBook('market');
    if (key === 's' || key === 'S') return this.openStats();
    if (key === 'i' || key === 'I') return this.openNews();
    if (key === 'e' || key === 'E') return this.openHelp();
    if (key === 'b' || key === 'B') return this.setBuildBarOpen(!this.buildBarOpen);
    if (/^[1-9]$/.test(key)) this.buildKey(Number(key));
    else if (key === 'Escape') {
      if (this.plantFor !== null) this.setPlantFor(null);
      else if (this.openCategory !== null) this.closeBuildMenu();
      else if (this.placing) this.setPlacing(null);
      else if (this.selectedId !== null) this.select(null);
      else this.openMenu(now);
    } else if (key === 'u' || key === 'U') this.act('upgrade', now);
    else if (key === 'p' || key === 'P') this.act('toggle', now);
    else if (key === 'Delete') this.act('demolish', now);
    else if (key === ' ') this.togglePause();
    else if (key === '+' || key === '=') this.zoomBy(ZOOM_STEP);
    else if (key === '-') this.zoomBy(1 / ZOOM_STEP);
    else if (key === 'h' || key === 'H') this.centerOnMine();
    else if (key === 'n' || key === 'N') this.setNerd(!this.nerdOn);
  }

  /** ui.ts buildKey: a digit opens the nth category, or picks the nth card of the open one. */
  private buildKey(n: number): boolean {
    const category = CATEGORIES.find((c) => c.id === this.openCategory);
    if (category) {
      const type = category.types[n - 1];
      if (!type) return false;
      this.pick(type);
      return true;
    }
    const next = CATEGORIES[n - 1];
    if (!next) return false;
    this.toggleCategory(next.id);
    return true;
  }

  canPlace(type: BuildingType, x: number, y: number): Result {
    const { world, myId } = this;
    const player = this.me();
    const lock = player && buildLock(world, player, type);
    if (lock) return { ok: false, error: lock };
    const placement = checkPlacement(world, type, x, y);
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

  // --- forest ---

  private plantAt(x: number, y: number): void {
    const player = this.me();
    const woodcutter = this.world.buildings.find((b) => b.id === this.plantFor);
    if (!player || !woodcutter) return this.setPlantFor(null);
    const lock = reforestLock(this.world, player, woodcutter, x, y);
    if (lock) return void this.toast(lock);
    this.send({ t: 'reforest', id: woodcutter.id, x, y });
    this.haptic('light');
    this.setPlantFor(null);
  }

  setPlantFor(id: number | null): void {
    this.plantFor = id;
    if (id !== null) this.toast('Pick a free cell in the woodcutter’s reach to plant trees', 'info');
    this.render();
  }

  /** main.ts showArea: the cells highlighted on the map. */
  area(): { cells: number[]; plant: boolean } | null {
    const { world, myId, placing, pending, hoverCell } = this;
    const at = (cells: number[] | null, plant = false) => (cells ? { cells, plant } : null);
    // While placing a woodcutter: the reach it would have at the spot under the finger or tapped.
    const spot = placing === 'woodcutter' && myId ? (pending ?? hoverCell) : undefined;
    if (spot && myId) return at(woodcutterForecast(world, myId, spot.x, spot.y).cells);
    const marketAt = (placing === 'market' || placing === 'chapel') && myId ? (pending ?? hoverCell) : undefined;
    if (marketAt && myId) return at(marketReach(world, myId, marketAt.x, marketAt.y, placing as 'market' | 'chapel').cells);
    // An orchard or sheep farm: the free meadow it would work (#42).
    const meadowAt = placing && usesMeadow(placing) && myId ? (pending ?? hoverCell) : undefined;
    if (meadowAt) return at(meadowForecast(world, meadowAt.x, meadowAt.y).cells);
    const chosen = this.selected();
    if (chosen && usesMeadow(chosen.type)) return at(meadowCells(world, chosen));
    if (chosen?.type === 'market' || chosen?.type === 'chapel') return at(marketReach(world, chosen.owner, chosen.x, chosen.y, chosen.type).cells);
    // A warehouse: the land it adds; the main base: its whole starting territory.
    const wh = placing === 'warehouse' && myId ? (pending ?? hoverCell) : undefined;
    const player = this.me();
    if (wh && myId && player) return at(needsMainBase(player) ? startArea(world, wh.x, wh.y) : territoryGainCells(world, myId, wh.x, wh.y));
    const b = chosen;
    if (!b || b.type !== 'woodcutter' || b.owner !== myId || !player) return null;
    const cells = workArea(world, b).map((a) => a.cell);
    if (this.plantFor === null) return at(cells);
    return at(
      cells.filter((c) => !isPlanting(world, c) && !reforestLock(world, player, b, c % world.width, Math.floor(c / world.width))),
      true,
    );
  }

  /**
   * A player without a main base gets a suggested spot: placing starts with the warehouse there,
   * the view centres on it, and Build (or a tap elsewhere) places it.
   */
  private suggestMainBase(): void {
    const player = this.me();
    const { myId } = this;
    if (this.screen !== 'game' || !player || !myId || !needsMainBase(player)) return;
    // Once per game, and again when someone else took the suggested spot meanwhile.
    const stale = this.placing === 'warehouse' && this.pending !== null && !this.canPlace('warehouse', this.pending.x, this.pending.y).ok;
    if (this.suggestedFor === `${this.gameId}/${myId}` && !stale) return;
    this.suggestedFor = `${this.gameId}/${myId}`;
    const spot = suggestStart(this.world, myId, (x, y) => checkPlacement(this.world, 'warehouse', x, y).ok);
    this.setPlacing('warehouse');
    if (!spot) return void this.toast('Place your main base where its area has forest and mountains', 'info');
    this.setPending(spot);
    this.centerOn(spot.x + 1, spot.y + 1);
    this.toast('Your main base: the marked spot has forest and mountains. Build it there or pick another place.', 'info');
  }

  // --- screens ---

  showScreen(next: AppView['screen']): void {
    this.screen = next;
    this.menuOpen = false;
    this.closeStats();
    this.closeBook();
    if (next !== 'game') {
      this.closeBuildMenu();
      this.pressing = false;
      this.hoverCell = undefined;
      this.setPlacing(null);
    }
    if (next === 'main') this.send({ t: 'listGames' });
    if (next === 'login') this.prepareLogin();
    this.changed();
    this.scene.touch();
  }

  /** Plays in the game this app looks at: with a known session for it, otherwise via the login. */
  private enterGame(): void {
    this.wantGame = true;
    const token = this.gameId === undefined ? undefined : this.sessionForGame(this.gameId);
    if (token) this.send({ t: 'resume', token });
    else this.showScreen('login');
  }

  private openGame(id: string): void {
    this.wantGame = true;
    this.switchedByMe = true;
    if (id === this.gameId) this.enterGame();
    else this.send({ t: 'watch', id });
  }

  build(x: number, y: number): void {
    if (!this.placing) return;
    const check = this.canPlace(this.placing, x, y);
    if (!check.ok) {
      this.toast(check.error);
      return this.haptic('error');
    }
    this.send({ t: 'build', type: this.placing, x, y });
    this.haptic('light');
    this.setPending(null);
  }

  setPending(cell: { x: number; y: number } | null): void {
    this.pending = cell;
    this.changed();
    this.scene.touch();
  }

  setPlacing(type: BuildingType | null): void {
    if (type !== this.placing) this.setPending(null);
    this.placing = type;
    if (type) this.select(null);
    this.scene.touch();
    this.render();
  }

  select(id: number | null): void {
    if (id !== this.selectedId) {
      this.demolishArmedUntil = 0;
      this.plantFor = null;
    }
    this.selectedId = id;
    this.scene.touch();
    this.render();
  }

  /** The browser's render(): here only "something changed"; view() builds the models. */
  render(): void {
    this.changed();
    // render() ends with showArea() in the browser.
    this.scene.touch();
  }

  // --- sessions (net.ts sessions; the app is one "tab", its session persists) ---

  private sessionForGame(gameId: string): string | undefined {
    if (this.current && this.current.gameId === gameId) return this.current.token;
    return this.known.find((s) => s.gameId === gameId)?.token;
  }

  private remember(token: string, name: string, gameId: string | undefined): void {
    this.current = { token, gameId: gameId ?? null };
    this.known = [...this.known.filter((s) => s.token !== token), gameId ? { token, name, gameId } : { token, name }];
    this.store({ set: 'current', value: this.current });
    this.store({ set: 'known', value: this.known });
  }

  private forget(token: string): void {
    if (this.current?.token === token) {
      this.current = null;
      this.store({ set: 'current', value: null });
    }
    this.known = this.known.filter((s) => s.token !== token);
    this.store({ set: 'known', value: this.known });
  }

  // --- server messages (main.ts onMessage) ---

  private onMessage(msg: ServerMessage, now: number): void {
    const { world } = this;
    switch (msg.t) {
      case 'noGame':
        if (msg.reason === 'closed' && !this.switchedByMe) this.toast('The game was ended. It is kept as “Autosave” in Load game.', 'info');
        this.gameId = undefined;
        this.myId = undefined;
        this.wantGame = false;
        this.switchedByMe = false;
        this.showScreen('main');
        break;
      case 'map': {
        const changed = msg.gameId !== this.gameId;
        this.scene.resetTerritories();
        if (changed) {
          this.gameId = msg.gameId;
          this.myId = undefined;
          this.newsToastedUpTo = undefined;
          this.select(null);
          this.setPlacing(null);
          world.settings = msg.settings;
          world.width = msg.width;
          world.height = msg.height;
          world.tiles = [...msg.tiles].map((c) => TERRAIN[c] ?? 'ocean');
          // Swift reads the tiles as they came (one character per cell).
          this.scene.setMap(msg.tiles);
          this.terrainKey = `${msg.gameId}/${msg.width}x${msg.height}`;
          this.out.terrainChanged = true;
        }
        world.village = msg.village;
        this.switchedByMe = false;
        // Also after a reconnect: the server forgot which player this connection was.
        if (this.wantGame) this.enterGame();
        else if (this.screen === 'main') this.changed();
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
        this.host = msg.host;
        this.nerd.message(this.lastMessageSize, now);
        this.nerd.sample(world, this.me());
        this.receivedAt = now;
        this.noticeResearch();
        if (world.winner && this.myId && this.screen === 'game' && this.victoryShownFor !== this.gameId) this.showVictory();
        if (this.selectedId !== null && !this.selected()) this.select(null);
        this.scene.setState();
        this.suggestMainBase();
        // The news center (#22): toasts for what is new, the open list marks it read.
        if (this.screen === 'game') this.toastNews();
        this.markNewsRead();
        this.changed();
        break;
      case 'welcome': {
        const isNewSession = this.myId !== msg.playerId;
        this.myId = msg.playerId;
        // Right after joining, the state with the new player has not arrived yet.
        this.remember(msg.token, this.me()?.name ?? this.name.trim(), this.gameId);
        if (!this.wantGame) break;
        this.showScreen('game');
        const own = world.buildings.find((b) => b.owner === this.myId);
        if (isNewSession && own) this.centerOn(own.x + 1, own.y + 1);
        break;
      }
      case 'forgotten': {
        const token = this.current?.token;
        if (token) this.forget(token);
        this.myId = undefined;
        if (this.wantGame && this.gameId !== undefined) {
          this.showScreen('login');
        } else {
          this.wantGame = false;
          this.showScreen('main');
        }
        break;
      }
      case 'games':
        this.games = msg.games;
        if (this.screen === 'main') this.changed();
        if (this.autoOpen !== undefined && this.screen === 'main' && this.games.some((g) => g.id === this.autoOpen)) {
          const id = this.autoOpen;
          this.autoOpen = undefined;
          this.openGame(id);
        }
        break;
      case 'saves':
        this.saves = msg.saves;
        this.savesLoading = false;
        this.changed();
        break;
      case 'saved':
        this.toast(`Saved “${msg.name}”`, 'info');
        break;
      case 'error':
        if (this.screen === 'login') {
          this.loginError = msg.message;
          this.changed();
        } else this.toast(msg.message);
        break;
    }
  }

  /** Research done since the last state: a `success` haptic (task 15; the browser has none). */
  private researchSeen: string | undefined;
  private noticeResearch(): void {
    const player = this.me();
    const key = player ? `${this.gameId}/${player.id}:${player.research.length}` : undefined;
    if (key && this.researchSeen && key !== this.researchSeen && this.researchSeen.startsWith(`${this.gameId}/${player!.id}:`)) {
      this.haptic('success');
    }
    this.researchSeen = key;
  }

  private showVictory(): void {
    if (!this.world.winner) return;
    this.victoryShownFor = this.gameId;
    this.victoryOpen = true;
    this.haptic('success');
    this.changed();
  }

  // --- login ---

  private prepareLogin(): void {
    const taken = new Set(this.world.players.map((p) => p.color));
    if (!this.chosenColor || taken.has(this.chosenColor)) this.chosenColor = PLAYER_COLORS.find((c) => !taken.has(c));
  }

  // --- panel actions (main.ts act) ---

  act(action: PanelAction, now: number): void {
    const b = this.selected();
    if (action === 'help') return b ? this.openHelp(`building-${b.type}.html`) : undefined;
    if (!b || b.owner !== this.myId) return;
    if (action === 'research' || action === 'market') return this.openBook(action);
    if (action === 'reserves') return this.openStats();
    if (action === 'plant') return this.setPlantFor(this.plantFor === b.id ? null : b.id);
    if (action === 'priority' || action === 'fullCut' || action === 'autoPlant' || action === 'digDeeper') {
      this.send({ t: action, id: b.id });
      return this.changed();
    }
    if (action === 'demolish' && now >= this.demolishArmedUntil) {
      // The browser re-renders after CONFIRM_MS with a timer; the app's tick does it.
      this.demolishArmedUntil = now + CONFIRM_MS;
      this.haptic('warning');
      return this.render();
    }
    this.demolishArmedUntil = 0;
    if (action === 'upgradeFree') {
      // A stale button (the master builder was used meanwhile): the browser has no button then (#104).
      if (this.me()?.masterBuilder !== 'ready') return this.render();
      this.send({ t: 'upgrade', id: b.id, free: true });
      this.haptic('light');
      return this.render();
    }
    this.send({ t: action, id: b.id });
    if (action === 'upgrade') this.haptic('light');
    this.render();
  }

  // --- books ---

  openBook(which: 'research' | 'market'): void {
    const player = this.me();
    if (!player) return;
    if (which === 'research' && !libraryOf(this.world, player.id)) return this.toast('Build a library first', 'info');
    if (which === 'market' && !harborOf(this.world, player.id) && !caravanOf(this.world, player.id)) {
      return this.toast('Build a harbor market or caravan post first', 'info');
    }
    this.setPlacing(null);
    this.closeBuildMenu();
    this.closeStats();
    // From a harbor market or caravan post: that post's market; else whichever has its trader here.
    const from = this.selected()?.type;
    if (which === 'market') this.shownRoute = from === 'harbor' || from === 'caravan' ? from : undefined;
    this.book = which;
    this.changed();
  }

  closeBook(): void {
    if (this.book === null) return;
    this.book = null;
    this.changed();
  }

  openStats(playerId: string | undefined = this.myId): void {
    if (!playerId) return;
    this.setPlacing(null);
    this.closeBuildMenu();
    this.closeBook();
    this.statsFor = playerId;
    this.changed();
  }

  closeStats(): void {
    if (this.statsFor === null) return;
    this.statsFor = null;
    this.changed();
  }

  // --- news center (#22, main.ts openNews / closeNews / renderNewsView, news.ts toastNew) ---

  openNews(): void {
    const player = this.me();
    if (!player) return;
    this.setPlacing(null);
    this.closeBuildMenu();
    this.closeBook();
    this.closeStats();
    this.newsUnreadFrom = player.newsRead ?? 0;
    this.markNewsRead();
    this.changed();
  }

  closeNews(): void {
    if (this.newsUnreadFrom === null) return;
    this.newsUnreadFrom = null;
    this.changed();
  }

  /** Seen: everything in the list while it is open. */
  private markNewsRead(): void {
    const player = this.me();
    if (this.newsUnreadFrom === null || !player) return;
    const last = player.news?.at(-1)?.id ?? 0;
    if (last > (player.newsRead ?? 0)) {
      player.newsRead = last;
      this.send({ t: 'newsRead', upTo: last });
    }
  }

  /** A toast for each message that came in since the last state (not for those already there on joining). */
  private toastNews(): void {
    const player = this.me();
    if (!player) return;
    const news = player.news ?? [];
    const last = news.at(-1)?.id ?? 0;
    if (this.newsToastedUpTo === undefined) {
      this.newsToastedUpTo = last;
      return;
    }
    for (const n of news) if (n.id > this.newsToastedUpTo) this.toast(newsToast(n), n.kind === 'warning' ? 'error' : 'info');
    this.newsToastedUpTo = Math.max(this.newsToastedUpTo, last);
  }

  // --- build bar (ui.ts) ---

  closeBuildMenu(): void {
    if (this.openCategory === null && this.hovered === null) return;
    this.openCategory = null;
    this.hovered = null;
    this.changed();
  }

  setBuildBarOpen(open: boolean): void {
    this.buildBarOpen = open;
    if (!open) this.closeBuildMenu();
    this.store({ set: 'buildBarOpen', value: open });
    this.changed();
  }

  private toggleCategory(category: Category): void {
    const wasOpen = this.openCategory === category;
    this.closeBuildMenu();
    if (wasOpen) return;
    if (!this.buildBarOpen) this.setBuildBarOpen(true);
    this.openCategory = category;
    this.changed();
    // A category opened: whatever was selected or being placed steps aside.
    this.setPlacing(null);
    this.select(null);
  }

  /** The lock of a type for the current player, as updateBuildBar sees it. */
  lockOf(type: BuildingType): string | undefined {
    const player = this.me();
    return player ? buildLock(this.world, player, type) : undefined;
  }

  private pick(type: BuildingType): void {
    // On a phone a tap is the only "hover": the info shows the card tapped last.
    this.hovered = type;
    const lock = this.lockOf(type);
    if (lock) {
      this.toast(lock, 'info');
      return this.haptic('error');
    }
    this.closeBuildMenu();
    this.setPlacing(type);
  }

  // --- speed and pause (#49) ---

  nameOf(id: string | undefined): string | undefined {
    return this.world.players.find((p) => p.id === id)?.name;
  }

  private togglePause(): void {
    if (!this.myId) return;
    const paused = this.world.pausedBy !== undefined;
    if (this.host !== this.myId) return this.toast(`Only ${this.nameOf(this.host) ?? 'the host'} can ${paused ? 'resume' : 'pause'} the game`, 'info');
    this.send({ t: 'pauseGame', paused: !paused });
  }

  /** The middle of this player's buildings, or of the map if there are none. */
  private centerOnMine(): void {
    const player = this.me();
    if (player && needsMainBase(player)) {
      // No main base yet: back to the suggested spot.
      this.suggestedFor = '';
      return this.suggestMainBase();
    }
    const mine = this.world.buildings.filter((b) => b.owner === this.myId);
    if (mine.length === 0) return this.centerOn(this.world.width / 2, this.world.height / 2);
    const avg = (f: (b: Building) => number) => mine.reduce((sum, b) => sum + f(b), 0) / mine.length + 1;
    this.centerOn(avg((b) => b.x), avg((b) => b.y));
  }

  // --- menu, load, help ---

  private openMenu(now: number): void {
    this.setPlacing(null);
    this.closeStats();
    this.closeBook();
    this.closeBuildMenu();
    const date = new Date(this.wallClock(now)).toLocaleString([], { dateStyle: 'short', timeStyle: 'short' });
    this.saveName = `${MAP_TYPE_NAMES[this.world.settings.mapType]} ${date}`;
    this.menuOpen = true;
    this.changed();
  }

  private closeMenu(): void {
    this.menuOpen = false;
    this.changed();
  }

  /** Settings (Auftrag 35): from the pause menu it takes the menu's place and gives it back. */
  private openSettings(from: 'main' | 'menu'): void {
    this.settingsFrom = from;
    if (from === 'menu') this.menuOpen = false;
    this.changed();
  }

  private closeSettings(): void {
    if (this.settingsFrom === 'menu' && this.screen === 'game') this.menuOpen = true;
    this.settingsFrom = null;
    this.changed();
  }

  private openLoad(returnTo: 'main' | 'menu'): void {
    this.loadReturnsTo = returnTo;
    this.saves = [];
    this.savesLoading = true;
    this.send({ t: 'listSaves' });
    this.showScreen('load');
  }

  openHelp(page = ''): void {
    // Keep the page the player was reading unless a particular one is asked for.
    if (page || !this.helpPage) this.helpPage = page || 'index.html';
    this.helpOpen = true;
    this.changed();
  }

  private closeHelp(): void {
    this.helpOpen = false;
    this.changed();
  }

  setNerd(on: boolean): void {
    this.nerdOn = on;
    this.nerd.reset();
    this.store({ set: 'nerd', value: on });
    this.changed();
  }

  // --- buttons ---

  private onButton(id: string, now: number): void {
    const [name, ...rest] = id.split(':');
    const arg = rest.join(':');
    switch (name) {
      // main menu
      case 'main.continue': {
        const own = this.current?.gameId;
        if (own) return this.openGame(own);
        // A session from before several games: the server finds its game.
        this.wantGame = true;
        if (this.current?.token) this.send({ t: 'resume', token: this.current.token });
        return;
      }
      case 'game.open':
        return this.openGame(arg);
      case 'main.new':
        this.newSettings = { ...this.newSettings, seed: this.randomSeed() };
        return this.showScreen('newgame');
      case 'main.load':
        return this.openLoad('main');
      case 'main.offline':
      case 'offline.play':
        this.out.server = 'offline';
        return;
      case 'main.online':
        this.out.server = 'online';
        return;
      case 'main.help':
      case 'menu.help':
        return this.openHelp();
      case 'help.close':
        return this.closeHelp();
      // configurator
      case 'newgame.set': {
        const [key, value] = arg.split(':') as [keyof GameSettings, string];
        const v = key === 'peopleGoal' || key === 'goldGoal' ? Number(value) : key === 'bot' && value === 'none' ? undefined : value;
        this.newSettings = { ...this.newSettings, [key]: v };
        return this.changed();
      }
      case 'newgame.random':
        this.newSettings = { ...this.newSettings, seed: this.randomSeed() };
        return this.changed();
      case 'newgame.back':
        return this.showScreen('main');
      case 'newgame.start':
        this.switchedByMe = true;
        this.wantGame = true;
        return this.send({ t: 'newGame', settings: this.newSettings });
      // load
      case 'load.open':
        this.switchedByMe = true;
        this.wantGame = true;
        return this.send({ t: 'loadGame', id: arg });
      case 'load.back':
        if (this.loadReturnsTo === 'menu' && this.myId) {
          this.showScreen('game');
          return this.openMenu(now);
        }
        return this.showScreen('main');
      // login
      case 'login.color':
        this.chosenColor = arg;
        return this.changed();
      case 'login.continue':
        return this.send({ t: 'resume', token: arg });
      case 'login.join':
        this.loginError = '';
        this.changed();
        if (!this.chosenColor) {
          this.loginError = 'All colours are taken, the game is full';
          return;
        }
        // The form's `required`: an empty name does not submit.
        if (this.name === '') return;
        return this.send({ t: 'join', name: this.name, color: this.chosenColor });
      case 'login.back':
      case 'menu.main':
        this.wantGame = false;
        return this.send({ t: 'leaveGame' });
      // top bar
      case 'top.group':
        if (!this.openGroups.delete(arg)) this.openGroups.add(arg);
        return this.changed();
      case 'top.me':
        return this.openStats();
      case 'top.player':
      case 'stats.player':
        return this.openStats(arg);
      case 'top.pause':
      case 'pause.resume':
        return this.togglePause();
      case 'top.speed':
        return this.send({ t: 'setSpeed', speed: Number(arg) as Speed });
      case 'top.news':
        return this.newsUnreadFrom === null ? this.openNews() : this.closeNews();
      case 'top.stats':
        return this.openStats();
      case 'top.menu':
        return this.openMenu(now);
      case 'stats.close':
        return this.closeStats();
      // build bar
      case 'build.toggle':
        return this.setBuildBarOpen(!this.buildBarOpen);
      case 'build.tab':
        if (CATEGORIES.some((c) => c.id === arg)) this.toggleCategory(arg as Category);
        return;
      case 'build.pick':
        return this.pick(arg as BuildingType);
      case 'placing.stop':
        return this.setPlacing(null);
      case 'confirm.build':
        if (this.pending) this.build(this.pending.x, this.pending.y);
        return;
      case 'confirm.cancel':
        return this.setPending(null);
      case 'zoom.home':
        return this.centerOnMine();
      // panel
      case 'panel.upgrade': case 'panel.upgradeFree': case 'panel.toggle': case 'panel.demolish': case 'panel.research': case 'panel.market':
      case 'panel.priority': case 'panel.fullCut': case 'panel.autoPlant': case 'panel.digDeeper': case 'panel.plant':
      case 'panel.reserves': case 'panel.help':
        return this.act(name.slice('panel.'.length) as PanelAction, now);
      // research book
      case 'research.pick':
        this.selectedTech = arg as TechId;
        return this.changed();
      case 'research.go': {
        const player = this.me();
        if (!player) return;
        const tech = selectedTechFor(this, player);
        if (tech) this.send({ t: 'research', tech });
        return;
      }
      case 'research.upgrade': {
        const library = this.myId ? libraryOf(this.world, this.myId) : undefined;
        if (library) {
          this.send({ t: 'upgrade', id: library.id });
          this.haptic('light');
        }
        return;
      }
      case 'research.close':
      case 'market.close':
        return this.closeBook();
      // market
      case 'market.route':
        this.shownRoute = arg as TradeRoute;
        return this.changed();
      case 'market.trade': {
        const [resource, amount] = arg.split(':');
        const player = this.me();
        const route = player ? postToShow(this, player) : undefined;
        this.send({ t: 'trade', resource: resource as Resource, amount: Number(amount), route });
        this.haptic('success');
        return;
      }
      case 'market.auto':
      case 'market.up': {
        const player = this.me();
        if (!player) return;
        return this.sendAutoSell(rulesFrom(player, arg as Resource, name === 'market.up' ? { moveUp: true } : { toggle: true }));
      }
      case 'market.village': {
        // village-market.ts: buy from (> 0) or sell to (< 0) the village's trader (#24).
        const [resource, amount] = arg.split(':');
        this.send({ t: 'villageTrade', resource: resource as Resource, amount: Number(amount) });
        this.haptic('success');
        return;
      }
      // news center (#22) and the village's quests (#25)
      case 'news.close':
        return this.closeNews();
      case 'news.show': {
        const [x, y] = arg.split(',').map(Number) as [number, number];
        this.closeNews();
        this.centerOn(x, y);
        const b = buildingAt(this.world, x, y);
        if (b) this.select(b.id);
        return;
      }
      case 'news.quest': {
        const [t, id] = arg.split(':') as ['questAccept' | 'questDecline' | 'questDeliver', string];
        if (t !== 'questAccept' && t !== 'questDecline' && t !== 'questDeliver') return;
        this.send({ t, id: Number(id) });
        if (t === 'questDeliver') this.haptic('light');
        return;
      }
      case 'news.mute': {
        const kind = arg as NewsKind;
        const muted = (this.me()?.newsMuted ?? []).includes(kind);
        return this.send({ t: 'newsMute', kind, muted: !muted });
      }
      // pause menu
      case 'menu.save':
        // The form's `required`: an empty name does not submit.
        if (this.saveName === '') return;
        return this.send({ t: 'saveGame', name: this.saveName });
      case 'menu.nerd':
        return this.setNerd(!this.nerdOn);
      case 'menu.sound':
        this.sound = !this.sound;
        this.store({ set: 'sound', value: this.sound });
        return this.changed();
      case 'menu.renderer': {
        const renderer = arg === '3d' ? '3d' : '2d';
        if (renderer === this.renderer) return;
        this.renderer = renderer;
        this.store({ set: 'renderer', value: renderer });
        return this.changed();
      }
      case 'menu.fps': {
        const fps = Number(arg) as Fps;
        if (!FPS_OPTIONS.includes(fps) || fps === this.fps) return;
        this.fps = fps;
        this.store({ set: 'fps', value: fps });
        return this.changed();
      }
      case 'main.settings':
        return this.openSettings('main');
      case 'menu.settings':
        return this.openSettings('menu');
      case 'settings.open':
        return this.openSettings(this.menuOpen ? 'menu' : 'main');
      case 'settings.close':
        return this.closeSettings();
      case 'settings.uiScale': {
        const scale = Number(arg);
        if (!(UI_SCALES as readonly number[]).includes(scale) || scale === this.uiScale) return;
        this.uiScale = scale;
        this.store({ set: 'uiScale', value: scale });
        return this.changed();
      }
      case 'menu.load':
        return this.openLoad('menu');
      case 'menu.end':
        // The browser asks with confirm(); the app asks before it sends this button.
        this.switchedByMe = true;
        this.wantGame = false;
        return this.send({ t: 'closeGame' });
      case 'menu.close':
        return this.closeMenu();
      case 'victory.close':
        this.victoryOpen = false;
        return this.changed();
    }
  }

  private sendAutoSell(rules: AutoSell[]): void {
    this.send({ t: 'autoSell', rules });
  }

  // --- text fields ---

  private onInput(field: CoreEventInputField, value: string, key: string | undefined, commit: boolean): void {
    switch (field) {
      case 'name':
        this.name = value.slice(0, 16);
        return;
      case 'saveName':
        this.saveName = value.slice(0, 40);
        return;
      case 'seed': {
        const digits = value.replace(/\D/g, '');
        this.newSettings = { ...this.newSettings, seed: Math.min(Number(digits || 0), 2 ** 31) };
        return this.changed();
      }
      case 'reserve': {
        // The browser sends on `change`, not on every keystroke.
        if (!commit || !key) return;
        const amount = Math.max(0, Math.min(10_000, Math.floor(Number(value) || 0)));
        return this.send({ t: 'setReserve', resource: key as Resource, amount });
      }
      case 'autoSellKeep':
      case 'autoSellMax': {
        const player = this.me();
        if (!commit || !key || !player) return;
        return this.sendAutoSell(rulesFrom(player, key as Resource, field === 'autoSellKeep' ? { keep: value } : { max: value }));
      }
    }
  }

  // --- tick ---

  private onTick(now: number): void {
    const before = this.toasts.length;
    this.toasts = this.toasts.filter((t) => t.until > now);
    if (this.toasts.length !== before) this.changed();
    // The browser redraws the panel CONFIRM_MS after arming Demolish (setTimeout).
    if (this.demolishArmedUntil !== 0 && now >= this.demolishArmedUntil) {
      this.demolishArmedUntil = 0;
      this.changed();
    }
    // The offline banner's countdown (#102).
    const offline = offlineText(this, now);
    if (!this.online && offline !== this.offlineShown) {
      this.offlineShown = offline;
      this.changed();
    }
    // "Play offline" appears in the banner once the server stayed away long enough (#108).
    const offer = canOfferOffline(this, now);
    if (offer !== this.offerShown) {
      this.offerShown = offer;
      this.changed();
    }
    // Nerd mode redraws every 500 ms in the browser.
    if (this.nerdOn && this.screen === 'game' && this.nerd.due(now)) this.changed();
  }
}

type CoreEventInputField = Extract<CoreEvent, { e: 'input' }>['field'];

export const MAP_TYPE_NAMES = { island: 'Island', coast: 'Coast', lakes: 'Lakes', land: 'Land' } as const;
