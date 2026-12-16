# 02 · Client core in TypeScript (#78)

The biggest and most important task. Everything here can and must be tested in Node.

## Goal
`apple/core` holds the whole client logic of the browser (screens, game state, what taps and
buttons do, every text the browser shows), produces **plain JSON view models**, and is bundled
into `apple/Plebus/Resources/plebus-core.js` for JavaScriptCore.

Tasks 05–14 add the view models of their screen to the core *and* the Swift views. This task
builds the foundation **and** the view models listed below; later tasks may refine them.
It is fine (and recommended) to write all view models here in one go, screen by screen,
because they are the testable part.

## Specification = the browser
Port from these files (on this branch they are the `main` 1.8.1 versions):

| Browser | Core file | What |
|---|---|---|
| `client/src/main.ts` (whole file) | `core.ts`, `tips.ts`, `scene.ts` | state (`world`, `gameId`, `myId`, `wantGame`, `switchedByMe`, `placing`, `pending`, `selectedId`, `plantFor`, `demolishArmedUntil`, `statsFor`, `book`, `chosenColor`, `newSettings`, `victoryShownFor`, `loadReturnsTo`, `screen`), `onMessage`, `canPlace`, `hoverTip`, `cellTip`, `plantTip`, `plantAt`, `showArea`, `showTerritories`, `warehouseText`, `suggestMainBase`, `meadowText`, `marketText`, `forecastText`, `showScreen`, `enterGame`, `openGame`, `describeGoals`, `describeGame`, `showVictory`, `renderMain`, `build`, `setPending`, `renderConfirm`, `setPlacing`, `select`, `render`, the configurator, load list, login, `act`, books, stats, speed, pause, menu, help, `centerOnMine` |
| `client/src/ui.ts` | `topbar.ts`, `buildbar.ts`, `panel.ts`, `stats.ts`, `rich.ts` | `renderTopBar` (+ `GOOD_GROUPS`, `visibleGoods`, open groups), `CATEGORIES`, build bar/menu (`renderBuildMenu`, `infoHtml`, `chainHtml`, `yieldHtml`, `needsText`, locks, caps, `updateBuildBar`, placing pill), `describe`, `renderPanel`, `tickPanel` (→ countdown parts), `renderStats`, `costHtml` (→ cost parts with "missing" tone), `toast` |
| `client/src/library.ts` + `tech-groups.ts` | `research.ts` | `renderResearch`, `techState`, `techCard`, `detailHtml`, `describeTech`, `missingText`, tiers/groups |
| `client/src/market.ts` + `ago.ts` | `market.ts` | `postToShow`, `renderMarket`, rows, `logHtml`, `rulesFrom` (auto-sell edits), route switch |
| `client/src/nerd.ts` | `nerd.ts` | every section; FPS/frame data comes from Swift in the `nerdClient` event |
| `client/src/preview.ts` | `core.ts` | the preview becomes `newGame.preview = { width, height, tiles }` (Swift draws the pixels with the same `COLORS`) |
| `client/src/net.ts` `sessions` | `core.ts` | known sessions + current session; persistence via `store` ops (Swift keeps them in UserDefaults) |
| `client/index.html` | `view.ts` | every static text (menu controls list for touch, hints, labels, button captions) |

Do **not** port: Pixi, DOM, CSS, keyboard shortcuts (keep the `{key}` rich part for a later
iPad/Mac keyboard; the phone hides it), `ResizeObserver`, iframe handling.

## Files

### `src/view.ts` — the contract (write this first, completely)
TypeScript types only. Suggested shape (adjust names freely, but keep everything JSON):

```ts
export type Tone = 'good' | 'bad' | 'muted' | 'accent';
export type Part =
  | { text: string; bold?: boolean; tone?: Tone }
  | { good: Resource }                 // painted/vector good icon
  | { building: BuildingType; level: number }
  | { people: true }
  | { dot: string }                    // '#rrggbb'
  | { countdown: { untilMs: number; at: number; pace: number } }
  | { key: string };                   // keyboard hint, hidden on touch
export type Rich = Part[];

export interface Button { id: string; label: Rich; enabled: boolean; tone?: 'primary' | 'danger' | 'action' | 'primaryAction'; action: CoreEvent; }
export interface Row { label: string; value: Rich; }
export interface Toast { id: number; text: string; kind: 'error' | 'info'; until: number; }

export interface AppView {
  screen: 'main' | 'newgame' | 'load' | 'login' | 'game';
  overlay: 'menu' | 'stats' | 'research' | 'market' | 'help' | 'victory' | null;
  version: string;                     // '1.8.1'
  offline: boolean;
  toasts: Toast[];
  mainMenu: MainMenuView | null;
  newGame: NewGameView | null;
  load: LoadView | null;
  login: LoginView | null;
  game: GameHud | null;                // only on screen 'game'
  menu: PauseMenuView | null;
  stats: StatsView | null;
  research: ResearchView | null;
  market: MarketView | null;
  help: { url: string } | null;        // encyclopedia page to show
  victory: { title: string; text: string; close: Button } | null;
}
export interface GameHud {
  topBar: TopBarView;
  buildBar: BuildBarView;
  buildMenu: BuildMenuView | null;
  placingPill: { what: Rich; cost: Rich; stop: Button } | null;
  confirm: { text: string; ok: boolean; cancel: Button; build: Button } | null;
  panel: PanelView | null;
  pauseBanner: { text: string; resume: Button | null } | null;
  tip: { text: string; x: number; y: number } | null;   // cell coords; Swift places it
  nerd: NerdView | null;
  zoom: { home: Button };
}
// … MainMenuView, NewGameView (segmented settings with selected value, seed, preview tiles,
// size text, start/back buttons), LoadView, LoginView (continue-as buttons, name, colours
// with taken ones disabled, error, join/back), TopBarView (me, money chip, good groups with
// open/closed state and chips with amount/capacity/full, people with goal, other players as
// buttons, speed segmented incl. pause state and whether this player may pause, stats/menu
// buttons), BuildBarView (open/folded, tabs with key/name/icon, active tab), BuildMenuView
// (title, cards: icon, name, cost parts, needs/lock text, cap 'n/m', poor/locked flags,
// button; info section = category about or hovered card's chain/yield), PanelView (title,
// level, max, owner, rows, actions, help button), ResearchView, MarketView, StatsView
// (players chips, per-resource table, reserves editor), PauseMenuView (save form default
// name, touch controls list, buttons), NerdView (sections of label/value rows).

export interface SceneView {
  version: number;                     // bumps whenever anything below changed
  myId: string | null;
  buildings: SceneBuilding[];
  territories: { color: string; own: boolean; loops: [number, number][][] }[]; // cell units, calm()ed
  forest: { cell: number; mark: 'stump' | 'seedling' | 'young' | 'regrowth'; stage?: string; variant?: number; wood: number }[];
  trees: { cell: number; visible: boolean; factor: number }[];   // map trees that differ from default
  ore: { cell: number; full: boolean; variant: number }[];
  area: { cells: number[]; plant: boolean } | null;
  selection: { x0: number; y0: number; x1: number; y1: number } | null;   // cells, inclusive
  placing: { type: BuildingType; ghost: GhostView | null; carpet: boolean; grid: boolean } | null;
  patchesHidden: number[];             // patch cells hidden by buildings/planted forest
  pace: number;                        // speed, 0 while paused
  at: number;                          // `now` when the state arrived
}
export interface SceneBuilding {
  id: number; type: BuildingType; level: number; x: number; y: number;
  color: string;                       // owner colour
  art: { file: string; col: number; row: number };
  bar: { a: number; b: number; color: string } | null;   // fraction(t) = clamp(a + b·t), t = game-ms since `at`
  status: 'pause' | 'warning' | null;
  trader: { route: 'harbor' | 'caravan'; side: [number, number]; docked: boolean; timerMs: number;
            approachMs: number; dockedMs: number; awayMs: number } | null;   // inputs of animateTrader
  berth: [number, number] | null;      // side of the 2×2 berth, harbor/caravan only
}
export interface GhostView { x: number; y: number; ok: boolean; berth: [number, number] | null; hints: { dx: number; dy: number; ok: boolean }[]; art: { file: string; col: number; row: number } }
export interface TerrainView { width: number; height: number; tiles: string; seed: number; patches: { cell: number; kind: 'wheat' | 'flowers' | 'pasture'; edge: boolean }[] }
export interface ArtCatalog { atlases: Record<string, { cols: number; rows: number; cell: number }>; buildings: Record<BuildingType, { file: string; row: number; stages: number }>; trader: Record<string, { file: string; col: number; row: number }>; goods: Record<Resource, { file: string; col: number; row: number } | { vector: string }>; }
```

### `src/events.ts`
```ts
export type CoreEvent =
  | { e: 'tapCell'; x: number; y: number }          // tap on the map (cell under the finger)
  | { e: 'pressCell'; x: number; y: number }        // long press: tooltip (hover)
  | { e: 'pressEnd' }                               // finger lifted after long press
  | { e: 'cancel' }                                 // ✕ / back gesture: like right click / Esc
  | { e: 'button'; id: string; arg?: string | number }   // every Button.action is this
  | { e: 'input'; field: 'name' | 'seed' | 'saveName' | 'reserve' | 'autoSellKeep' | 'autoSellMax'; value: string; key?: string }
  | { e: 'nerdClient'; fps: number; frameMs: number; nodes: number; drawCalls?: number }
  | { e: 'tick' };                                  // Swift calls ~4×/s: expires toasts, demolish arming, held panel
```
Button ids are strings like `main.new`, `game.open:<id>`, `newgame.set:mapType:lakes`,
`panel.upgrade`, `research.pick:<tech>`, `market.buy:<res>:<n>`… — choose a scheme, document it
in `events.ts`, use it consistently. `Button.action` always contains the complete event.

### `src/core.ts` — `class ClientCore`
- Holds the browser's state variables (table above) and the `World` (built like `main.ts`
  `onMessage` `map`/`state`, tiles via `TERRAIN_CODES`).
- `server(raw, now)`: `JSON.parse`, then the `onMessage` switch of `main.ts`, 1:1. Remember
  `at = now` for every `state`.
- `connection(online, now)`: the `Connection` callback of `main.ts` (watch own game or resume
  session) → `send`.
- `event(e, now)`: dispatches taps (the `onClick` handler of `Scene.create` in `main.ts`, with
  `touch = true` always), buttons, inputs.
- `view(now)` builds `AppView` from the current state using the module functions below.
- `scene()`, `terrain()`, `art()` as in PLAN §4. `scene().version` increments when the world,
  selection, placing, pending, area or plant mode changed.
- Output accumulates `send` messages, `store` ops (`{ set: 'known', value: KnownSession[] }`,
  `{ set: 'current', value: {token, gameId} | null }`, `{ set: 'nerd', value: boolean }`,
  `{ set: 'buildBarOpen', value: boolean }`), `haptic`, `camera` (`centerOn` when the browser
  calls `scene.centerOn`: suggested main base, "welcome" with own buildings, home button).
- Toast handling: `toast(text, kind)` pushes `{ id, text, kind, until: now + 3000 }` (same
  3 s as `ui.ts toast`); `tick` drops expired ones.
- Demolish needs two taps within `CONFIRM_MS` (3000) like `act('demolish')` in `main.ts`.
- `panelHeld` (1 s after touching the panel the panel does not re-render) is **not** needed:
  SwiftUI diffing keeps buttons in place. Leave it out and note it.

### Rules to keep
- Never mutate `World` from the core except in `server()` (the server is authoritative).
- No `Date.now()`, no `Math.random()` except for the new-game seed: take
  `randomSeed` from the `init` (Swift passes a random number) or from `now`.
- Numbers formatting exactly like the browser (`formatAmount`, `toLocaleString('en-US')`,
  `ordinal`, `seconds`). JavaScriptCore supports `toLocaleString('en-US')`.

### `build.ts`
Bundle with **Vite's `build()` in library mode** (Vite 8 bundles with Rolldown; esbuild is
*not* installed — do not add it): `configFile: false`, `build.lib = { entry:
'apple/core/src/index.ts', formats: ['iife'], name: 'PlebusCoreBundle', fileName: () =>
'plebus-core.js' }`, `build.outDir = 'apple/Plebus/Resources'`, `emptyOutDir: false`,
`minify: false` (readable stack traces in JavaScriptCore), `target: 'es2022'`,
`copyPublicDir: false`. Prepend the banner `// Generated by npm run build:core — do not edit.`
`src/index.ts` assigns `globalThis.PlebusCore = {...}` itself (the IIFE name is irrelevant).
Export a function `coreBuildOptions(write: boolean)` so `bundle.test.ts` can build with
`write: false` and compare the output chunk with the committed file.

### Tests (`apple/core/test/`)
- `world.test.ts`: map + state messages → World like the browser's.
- `flow.test.ts`: main menu → watch → login → join (`welcome`) → screen `game`; placing a
  woodcutter by two taps sends `build`; a tap on a building selects it; panel buttons send
  `upgrade`/`toggle`/`demolish` (second tap within 3 s); research/market buttons send the
  right messages; reconnect resumes the session.
- `view.test.ts`: for a mid-game world (generate one headless: see `sim/simulate.ts` for how
  the bot plays a game; or build a world with `shared/src` helpers and run ticks) compare key
  texts with what the browser functions produce for the same world (the panel rows for each
  building type, the top bar numbers, build menu locks, research states, market prices).
  Where practical, call the browser's pure helpers to get expected values.
- `nopixi.test.ts`: bundle the core (in memory, as above) and assert the output contains no
  `pixi` / `document.` / `window.` / `localStorage`.
- `bundle.test.ts`: in-memory build equals the committed `plebus-core.js`.
- `fixtures.test.ts`: writes one JSON file per view type and scenario into
  `apple/PlebusKit/Tests/PlebusKitTests/Fixtures/` (`appview-main.json`,
  `appview-game-woodcutter-selected.json`, `appview-research.json`, `appview-market.json`,
  `appview-stats.json`, `appview-menu.json`, `scene-midgame.json`, `terrain-small.json`,
  `art.json`, `output-build.json`, …). Deterministic (fixed seed, fixed `now`).

### Repository changes
`package.json` script `build:core`; `vite.config.ts` test include; type-checking of
`apple/core` in `npm run typecheck` (e.g. add `"apple/core/src"` to `tsconfig.client.json`'s
`include`, or a new `apple/core/tsconfig.json` and a second `tsc -p` in the script).

## Done when
- `npm test` and `npm run typecheck` green, bundle committed and current.
- Every screen of the browser has its view model with tests; STATUS.md lists anything not
  ported and why.
