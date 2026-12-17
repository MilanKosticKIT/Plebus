// THE CONTRACT between the TypeScript core and the Swift app: every type the Swift side decodes
// (apple/PlebusKit/Sources/PlebusKit/View/*.swift mirrors this file field by field). Plain JSON
// only. Change both sides together and regenerate the fixtures (`npx vitest run apple/core`).
import type { BuildingType, ClientMessage, Resource } from '../../../shared/src/index.ts';
import type { CoreEvent } from './events.ts';

export type Tone = 'good' | 'bad' | 'muted' | 'accent';

/** One piece of rich text. Swift looks at which key is present. */
export type Part =
  | { text: string; bold?: boolean; tone?: Tone }
  /** A good's icon (painted or vector, `ArtCatalog.goods`). */
  | { good: Resource }
  /** A building's picture at a level (`ArtCatalog.buildings`). */
  | { building: BuildingType; level: number }
  /** The residents icon. */
  | { people: true }
  /** A coloured dot, a player's colour. */
  | { dot: string }
  /** Seconds left, ticking: `ceil(max(0, untilMs − (now − at) · pace) / 1000)`. */
  | { countdown: { untilMs: number; at: number; pace: number } }
  /** A keyboard hint; shown only when `AppView.keyboard` (hardware keyboard present). */
  | { key: string };
export type Rich = Part[];

export type ButtonTone = 'primary' | 'danger' | 'action' | 'primaryAction';

/** Every button carries the complete event it sends: Swift calls `event(button.action)`. */
export interface Button {
  id: string;
  label: Rich;
  enabled: boolean;
  tone?: ButtonTone;
  action: CoreEvent;
  /** VoiceOver label when the visible one is only icons or numbers (#100): "Buy 10 Wood". */
  a11y?: string;
}

export interface Row {
  label: string;
  value: Rich;
}

export interface Toast {
  id: number;
  text: string;
  kind: 'error' | 'info';
  /** `now` when it disappears (3 s after it came, like ui.ts toast). */
  until: number;
}

export type Screen = 'main' | 'newgame' | 'load' | 'login' | 'game';
export type Overlay = 'menu' | 'settings' | 'stats' | 'news' | 'research' | 'market' | 'help' | 'victory';

export interface AppView {
  screen: Screen;
  /** The overlay on top, the browser's `hidden` flags reduced to one (only one is open at a time). */
  overlay: Overlay | null;
  /** E.g. "1.8.1". */
  version: string;
  offline: boolean;
  /** index.html `#offline`: "Connection lost, reconnecting…". */
  offlineText: string;
  /** In the offline banner after 10 s without the server (#108): play on the app's own server. */
  offlinePlay: Button | null;
  /** Frames per second of the map (app setting, not in the browser): 30, 60 or 120. */
  fps: number;
  /** The map renderer to show (#99): '3d' only while nerd mode is on and 3D was chosen. */
  renderer: Renderer;
  /** The ambient track plays (#37): sound on. Swift also stops it in the background. */
  sound: boolean;
  /** Interface size (Auftrag 35): the HUD and menus are drawn this much larger; 1 = 100 %. */
  uiScale: number;
  /** A hardware keyboard is there: Swift shows `{key}` parts (the browser's key hints). */
  keyboard: boolean;
  /** The Mac menu bar (#95): the same buttons the screens have, enabled where they work. */
  commands: CommandsView;
  toasts: Toast[];
  mainMenu: MainMenuView | null;
  newGame: NewGameView | null;
  load: LoadView | null;
  login: LoginView | null;
  game: GameHud | null;
  menu: PauseMenuView | null;
  /** The settings (app only, Auftrag 35), from the main menu or the pause menu. */
  settings: SettingsView | null;
  stats: StatsView | null;
  research: ResearchView | null;
  market: MarketView | null;
  /** The news center (#22) with the village's quests (#25). */
  news: NewsView | null;
  /** The encyclopedia page to show (absolute URL); kept while closed so the page survives. */
  help: { url: string; open: boolean; close: Button; title: string; external: string; failText: string } | null;
  victory: VictoryView | null;
}

/** Menu bar items (Mac Catalyst); not in the browser, which has no menu bar. */
export interface CommandsView {
  /** "Settings…" (⌘,, Auftrag 35). */
  settings: Button;
  newGame: Button;
  save: Button;
  load: Button;
  encyclopedia: Button;
  pause: Button;
}

// --- Screens before the game ---------------------------------------------------------------

export interface GameEntry {
  id: string;
  /** "2 players" / "No players yet". */
  title: string;
  /** "paused · played 1 h 5 min". */
  date: string;
  /** Map text and the players with their colour dots. */
  meta: Rich;
  open: Button;
}

export interface MainMenuView {
  title: string;
  subtitle: string;
  continue: Button | null;
  /** "Your game: …", empty when there is none. */
  current: Rich;
  /** "Running games" heading, shown when `games` is not empty. */
  gamesTitle: string;
  games: GameEntry[];
  newGame: Button;
  loadGame: Button;
  encyclopedia: Button;
  /** "Play offline" on a server, "Play online" on the app's own server (#108). */
  mode: Button;
  /** "Settings" (Auftrag 35). */
  settings: Button;
  /** "Version 1.8.1". */
  version: string;
}

export interface SegmentOption {
  label: string;
  small: string | null;
  selected: boolean;
  action: CoreEvent;
}

export interface SegmentGroup {
  key: string;
  label: string;
  options: SegmentOption[];
}

export interface NewGameView {
  title: string;
  groups: SegmentGroup[];
  seedLabel: string;
  seed: string;
  randomSeed: Button;
  hint: string;
  /** One character per cell (`g f s o m`), drawn with `colors`, one pixel per cell. */
  preview: { width: number; height: number; tiles: string; key: string };
  /** Accessibility label of the preview (the browser's canvas has none). */
  previewLabel: string;
  /** preview.ts COLORS: terrain code → '#rrggbb'. */
  colors: Record<string, string>;
  sizeText: string;
  back: Button;
  start: Button;
}

export interface SaveEntry {
  id: string;
  name: string;
  /** Saved at, in the device's locale (toLocaleString). */
  date: string;
  meta: Rich;
  load: Button;
}

export interface LoadView {
  title: string;
  loading: boolean;
  /** "Loading…" while loading, else the text for an empty list. */
  empty: string;
  saves: SaveEntry[];
  back: Button;
}

export interface ColorSwatch {
  color: string;
  /** Accessibility label, "Colour red" (the browser's swatch has none). */
  label: string;
  selected: boolean;
  enabled: boolean;
  action: CoreEvent;
}

export interface LoginView {
  title: string;
  /** "Join this game: …". */
  game: Rich;
  continueAs: Button[];
  nameLabel: string;
  name: string;
  namePlaceholder: string;
  nameMax: number;
  colorLabel: string;
  colors: ColorSwatch[];
  error: string;
  join: Button;
  back: Button;
}

// --- In the game ---------------------------------------------------------------------------

export interface Chip {
  icon: Part;
  amount: string;
  /** "/ 60", "/ 5k"; null without a limit. */
  cap: string | null;
  full: boolean;
  /** Tooltip / accessibility text: "Wood 12 of 60". */
  title: string;
}

export interface GoodGroup {
  id: string;
  name: string;
  open: boolean;
  full: boolean;
  head: Chip;
  chips: Chip[];
  toggle: Button;
  /** Accessibility value of the head chip, "open" or "closed" (the browser's aria-expanded). */
  state: string;
}

export interface TopBarView {
  me: Button;
  money: Chip;
  groups: GoodGroup[];
  people: Chip;
  players: Button[];
  speed: {
    paused: boolean;
    pause: Button;
    canPause: boolean;
    /** `title` is the browser's tooltip, "Speed 2×"; `a11y` the spoken label, "Speed 2 times" (#100). */
    options: { label: string; title: string; a11y: string; active: boolean; action: CoreEvent }[];
  };
  /** The news center's bell (#22) and its unread count ("3", "9+"), null without unread news. */
  news: Button;
  newsCount: string | null;
  stats: Button;
  menu: Button;
}

export interface BuildTab {
  id: string;
  key: string;
  name: string;
  icon: { building: BuildingType; level: number };
  active: boolean;
  open: boolean;
  action: CoreEvent;
}

export interface BuildBarView {
  open: boolean;
  toggle: Button;
  tabs: BuildTab[];
}

export interface BuildCard {
  type: BuildingType;
  key: string;
  name: string;
  icon: { building: BuildingType; level: number };
  cost: Rich;
  yield: Rich;
  /** The needs text, or "🔒 reason". */
  needs: Rich;
  /** "2/4" built / allowed, or "". */
  cap: string;
  locked: boolean;
  poor: boolean;
  active: boolean;
  action: CoreEvent;
}

export interface BuildMenuView {
  title: string;
  cards: BuildCard[];
  /** The category's about text, or the details of the card last touched (title, chain, text, needs, lock). */
  info: { title: string | null; chain: Rich; text: Rich[] };
}

export interface PanelView {
  /** "Woodcutter · Level 1/5". */
  title: string;
  type: BuildingType;
  level: number;
  help: Button;
  /** `label` is the shown text: the name, plus " (you)" on my buildings (renderPanel). */
  owner: { name: string; color: string; you: boolean; label: string };
  rows: Row[];
  actions: Button[];
}

export interface GameHud {
  topBar: TopBarView;
  buildBar: BuildBarView;
  buildMenu: BuildMenuView | null;
  placingPill: { type: BuildingType; what: Rich; cost: Rich; stop: Button } | null;
  confirm: { text: string; ok: boolean; cancel: Button; build: Button } | null;
  panel: PanelView | null;
  pauseBanner: { text: Rich; resume: Button | null } | null;
  /** The long-press tip at a cell; Swift places it over that cell. */
  tip: { text: string; x: number; y: number } | null;
  nerd: NerdView | null;
  /** zoomIn/zoomOut: labels of the local zoom buttons (index.html `#zoom`). */
  zoom: { home: Button; zoomIn: string; zoomOut: string };
  /** Accessibility label of the map. */
  mapLabel: string;
}

// --- Overlays ------------------------------------------------------------------------------

/** The map renderers (#99): SpriteKit 2D, or the RealityKit prototype. */
export type Renderer = '2d' | '3d';

export interface PauseMenuView {
  title: string;
  saveTitle: string;
  saveName: string;
  saveMax: number;
  save: Button;
  controlsTitle: string;
  controls: { term: string; text: string }[];
  encyclopedia: Button;
  /** "Settings": nerd mode, sound, frame rate and the renderer moved there (Auftrag 35). */
  settings: Button;
  loadGame: Button;
  mainMenu: Button;
  hint: string;
  endGame: Button;
  /** The browser asks with confirm(); the app shows this text in an alert before sending. */
  endGameConfirm: string;
  close: Button;
  version: string;
}

/** The settings (app only, Auftrag 35). Their buttons keep the pause menu's ids (`menu.nerd`, …). */
export interface SettingsView {
  title: string;
  /** "Interface size": 75 % … 200 %. */
  uiScale: SegmentGroup;
  /** The map's frame rate: 30, 60, 120 fps. */
  fps: SegmentGroup;
  /** "Sound: on" / "Sound: off" (#37, index.html #menu-sound). */
  sound: Button;
  nerd: Button;
  /** Nerd mode only (#99): the map renderer, "2D" or "3D (prototype)"; null otherwise. */
  renderer: SegmentGroup | null;
  close: Button;
}

export interface StatsRow {
  resource: Resource;
  name: string;
  stock: string;
  cap: string | null;
  full: boolean;
  made: string;
  used: string;
  net: string;
  netTone: Tone | null;
}

export interface StatsView {
  title: string;
  players: Button[];
  residents: number;
  /** "residents", after the bold count (renderStats). */
  residentsLabel: string;
  status: { text: string; tone: Tone }[];
  columns: string[];
  rows: StatsRow[];
  buildingsTitle: string;
  buildings: { type: BuildingType; count: string; name: string; level: string; title: string }[];
  /** "No buildings yet." when empty. */
  buildingsEmpty: string;
  reserves: { title: string; hint: string; goods: { resource: Resource; name: string; value: string }[] } | null;
  hint: string;
  close: Button;
}

export interface TechCard {
  id: string;
  name: string;
  icon: { building: BuildingType; level: number };
  state: 'done' | 'open' | 'locked';
  stateText: string;
  selected: boolean;
  action: CoreEvent;
}

export interface ResearchView {
  kicker: string;
  title: string;
  stock: Chip[];
  head: {
    icon: { building: BuildingType; level: number } | null;
    title: string;
    text: string;
    next: { title: string; cost: Rich; text: string; missing: string | null; upgrade: Button } | { title: string; highest: true } | null;
  };
  tiers: { label: string; icon: { building: BuildingType; level: number }; lines: string[]; state: 'current' | 'reached' | 'later' }[];
  groups: { title: string; techs: TechCard[] }[];
  detail: {
    kicker: string;
    icon: { building: BuildingType; level: number };
    title: string;
    text: string;
    facts: { value: Rich; label: string }[];
    requires: Rich;
    cost: Rich;
    note: { text: string; tone: Tone | null } | null;
    research: Button;
  };
  close: Button;
}

export interface MarketGood {
  resource: Resource;
  name: string;
  /** "12/60": the player's stock and storage. */
  have: string;
  open: boolean;
  /** Not traded at this level: "From harbor level 3". */
  later: string | null;
  offer: string;
  buyPrice: Rich;
  buy: Button[];
  sellPrice: Rich;
  sell: Button[];
  auto: {
    enabled: boolean;
    toggle: Button;
    keep: string;
    max: string;
    order: string;
    up: Button | null;
    note: string | null;
  } | null;
}

export interface MarketView {
  title: string;
  status: Rich;
  routes: Button[];
  goods: MarketGood[];
  logTitle: string;
  totals: Rich | null;
  log: { ago: string; text: Rich; money: Rich; tone: Tone }[];
  logEmpty: string;
  hint: string;
  close: Button;
  /** market.ts static HTML: titles of stock and offer, auto-sell labels and the max placeholder. */
  labels: { have: string; offer: string; keep: string; max: string; all: string };
  /** The NPC village's trader (#24), village-market.ts; null on maps without a village. */
  village: VillageMarketView | null;
}

/** village-market.ts renderVillageMarket. */
export interface VillageMarketView {
  /** "🏘️ Trader of Lindenau". */
  title: string;
  /** Where the village's trader is: "Arrives in 42 s", "Here, leaves in …". */
  status: Rich;
  /** "❤️ Reputation 12 / 100 · prices 2 % better", and the master builder. */
  reputation: Rich;
  /** Reputation for the bar, 0…1. */
  reputationFraction: number;
  /** What the village needs (sell) and its fish and bread (buy). */
  goods: VillageGood[];
}

export interface VillageGood {
  resource: Resource;
  name: string;
  side: 'buy' | 'sell';
  /** "12/60". */
  have: string;
  /** "needed", "15 left" or "–". */
  note: string;
  /** "Sell 9 [money]". */
  price: Rich;
  buttons: Button[];
}

/** news.ts renderNews and renderQuests. */
export interface NewsView {
  title: string;
  /** The village's quests: offers to take or turn down, accepted ones with Deliver. */
  quests: QuestCard[];
  /** Newest first; quest offers stand in `quests` instead. */
  items: NewsEntry[];
  /** Shown when there is nothing at all. */
  empty: string | null;
  /** The kinds that can be switched off. */
  kinds: { kind: string; label: Rich; on: boolean; action: CoreEvent }[];
  hint: string;
  close: Button;
}

export interface NewsEntry {
  id: number;
  kind: string;
  /** The kind's icon (emoji until the painted atlas exists, ui-icons.ts). */
  icon: string;
  text: string;
  /** "5 min ago · lapses in 3 min". */
  small: string;
  /** New since the list was opened. */
  unread: boolean;
  /** Centre the map on the place and select what stands there. */
  show: Button | null;
}

export interface QuestCard {
  id: number;
  icon: string;
  text: Rich;
  small: Rich;
  /** Delivered share of an accepted quest, 0…1; null for an offer. */
  progress: number | null;
  /** Accept and No for an offer, Deliver for an accepted quest. */
  buttons: Button[];
}

export interface VictoryView {
  title: string;
  text: string;
  close: Button;
}

export interface NerdRow {
  label: string;
  value: string;
  tone: 'bad' | 'warn' | null;
}

export interface NerdView {
  title: string;
  sections: { title: string; rows: NerdRow[]; table?: { head: string[]; rows: { cells: string[]; tone: 'bad' | 'warn' | null }[] }; notes?: string[] }[];
}

// --- Map -----------------------------------------------------------------------------------

export interface ArtCell {
  file: string;
  col: number;
  row: number;
}

export interface SceneBuilding {
  id: number;
  type: BuildingType;
  level: number;
  x: number;
  y: number;
  color: string;
  /** Rebuild the node only when this changes (`type|color`, like scene.ts). */
  key: string;
  art: ArtCell;
  /** fraction(t) = clamp(a + b·t, 0, 1), t = game-ms since `SceneView.at` (= (now − at) · pace). */
  bar: { a: number; b: number; color: string } | null;
  status: 'pause' | 'warning' | null;
  /** Harbor and caravan post: inputs of scene.ts animateTrader. */
  trader: { docked: boolean; timerMs: number; approachMs: number } | null;
  /** The side of the berth (unit step), trade posts only. */
  berth: [number, number] | null;
}

export interface GhostView {
  x: number;
  y: number;
  ok: boolean;
  berth: [number, number] | null;
  hints: { dx: number; dy: number; ok: boolean }[];
  art: ArtCell;
}

export interface ForestMark {
  cell: number;
  /** Painted regrowth (art set) or the drawn fallback shapes of scene.ts setForest. */
  art: ArtCell | null;
  shape: 'seedlings' | 'stumps' | 'young' | null;
  wood: number;
}

export interface WildSprite {
  art: ArtCell;
  /** World px; anchor (0.5, anchorY) with y down. */
  x: number;
  y: number;
  size: number;
  flipX: boolean;
  anchorY: number;
}

export interface GroundLayer {
  alpha: number;
  /** Outer loops with their holes, cell units. */
  shapes: { outer: [number, number][]; holes: [number, number][][] }[];
}

export interface SceneView {
  /** Bumps whenever anything below changed. */
  version: number;
  /** Bump per part, so Swift rebuilds only the part that changed. */
  versions: { buildings: number; territories: number; forest: number; ore: number; patches: number; area: number; selection: number; placing: number };
  myId: string | null;
  width: number;
  height: number;
  buildings: SceneBuilding[];
  // The parts below are null when Swift already has their version (scene(known)): keep the old one.
  /** Calm outlines in cell units; `own` = the viewer's territory (carpet while placing). */
  territories: { color: string; own: boolean; loops: [number, number][][]; outer: boolean[] }[] | null;
  /** With `trees`: version `forest`. */
  forest: ForestMark[] | null;
  /** Map trees whose look differs from full: hidden or thinner. */
  trees: { cell: number; visible: boolean; factor: number }[] | null;
  ore: { cell: number; full: boolean; variant: number }[] | null;
  /** Wild plants and animals on the meadow (fields.ts placeWild). With `ground`: version `patches`. */
  wilds: WildSprite[] | null;
  /** Painted patch ground per kind (scene.ts drawGround). */
  ground: { kind: 'wheat' | 'flowers' | 'pasture'; file: string; layers: GroundLayer[] }[] | null;
  area: { cells: number[]; plant: boolean } | null;
  /** Cells, inclusive, of the selected building's footprint (berth included). */
  selection: { x0: number; y0: number; x1: number; y1: number } | null;
  placing: { type: BuildingType; ghost: GhostView | null } | null;
  /** Game speed; 0 while paused. */
  pace: number;
  /** `now` when the last state arrived. */
  at: number;
}

export interface TerrainView {
  key: string;
  width: number;
  height: number;
  /** One character per cell: g f s o m. */
  tiles: string;
  seed: number;
}

export interface ArtCatalog {
  cell: number;
  atlases: Record<string, { cols: number; rows: number; cell: number }>;
  buildings: Record<string, { file: string; row: number; stages: number }>;
  trader: { shipComing: ArtCell; shipHere: ArtCell; wagonComing: ArtCell; wagonHere: ArtCell };
  /** Painted goods: an atlas cell (inset 8 px like atlasSvg); vector goods: an SVG string. */
  goods: Record<string, { file: string; col: number; row: number; inset: number } | { svg: string }>;
  people: string;
}

// --- Output of every call ------------------------------------------------------------------

export type StoreOp =
  | { set: 'known'; value: KnownSession[] }
  | { set: 'current'; value: { token: string; gameId: string | null } | null }
  | { set: 'nerd'; value: boolean }
  | { set: 'fps'; value: number }
  | { set: 'renderer'; value: Renderer }
  | { set: 'buildBarOpen'; value: boolean }
  /** The browser's `plebus.sound` (#37). */
  | { set: 'sound'; value: boolean }
  /** Interface size (Auftrag 35). */
  | { set: 'uiScale'; value: number };

export interface KnownSession {
  token: string;
  name: string;
  gameId?: string;
}

export type Haptic = 'light' | 'success' | 'warning' | 'error';

export interface Output {
  send: ClientMessage[];
  store: StoreOp[];
  haptic: Haptic | null;
  open: { url: string } | null;
  camera: { centerOn: { x: number; y: number } | null; zoomBy: number | null; seq: number } | null;
  viewChanged: boolean;
  sceneChanged: boolean;
  terrainChanged: boolean;
  /**
   * Filled by the bundle entry (index.ts, #103) so Swift needs one JS call per message instead
   * of three: the new view when `viewChanged`, and the scene delta when `sceneChanged` or
   * `terrainChanged` (against the versions the bundle last handed out; full after a terrain
   * change). Missing from ClientCore's own output.
   */
  view?: AppView;
  scene?: SceneView;
  /**
   * Switch servers (#108): 'offline' to the app's own server, 'online' back to the last
   * server on the internet. Swift starts over with a new core.
   */
  server: 'offline' | 'online' | null;
}

/** What Swift passes to `create`. */
export interface InitData {
  version: string;
  known: KnownSession[];
  current: { token: string; gameId: string | null } | null;
  nerd: boolean;
  /** The saved frame rate; missing or unknown means the default. */
  fps?: number;
  /** The saved map renderer (#99); missing or unknown means '2d'. */
  renderer?: string;
  /** A hardware keyboard is connected (iPad with keyboard, Mac); missing = none. */
  keyboard?: boolean;
  /** The saved sound switch (#37); missing = off, like the browser. */
  sound?: boolean;
  /** The saved interface size (Auftrag 35); missing or unknown = 1. */
  uiScale?: number;
  buildBarOpen: boolean;
  /** E.g. "https://plebus.milan-kostic.ch/manual/". */
  manualBase: string;
  /** Playing on the app's own server (offline play, #108); missing = a server on the internet. */
  local?: boolean;
  randomSeed: number;
  /** Wall clock (ms since 1970) and `now` at the same moment, for the default save name. */
  epochMs: number;
  nowMs: number;
  /**
   * Open this game as soon as the list shows it, as if its button was tapped (App Store
   * screenshots, `-plebus.game <id>`, #101). Only from the main menu, only once.
   */
  openGame?: string;
}
