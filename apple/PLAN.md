# Plebus for iPhone — plan

Native iPhone app with the features of the browser client on `main` (1.8.1). First device:
**iPhone 17 Pro Max** (iOS 26, 440 × 956 pt, 120 Hz ProMotion, A19 Pro). Mac and iPad follow
later; 3D models later and only in the app. The browser version stays.

GitLab milestone: **Apple App iPhone 17 Pro Max** (tickets #77–#93). Branch: `app/iphone`
(pushed to GitLab `misc/plebus` and GitHub `MilanKosticKIT/Plebus`).

Work order for a session: read `apple/CLAUDE.md`, then this file, then do the tasks in
`apple/tasks/` in their numeric order. Progress goes into `apple/STATUS.md`.

---

## 1. The one big decision: a TypeScript client core, a thin Swift shell

The browser client is ~5000 lines of TypeScript. Almost all of it is *logic*: which screen
is shown, what a tap does, whether a building fits, what the panel says, which buttons it has,
what the research book and the market offer. Only `scene.ts`, `terrain.ts`, `shoreline.ts`,
`fields.ts` and the CSS are *drawing*.

Writing that logic a second time in Swift would mean two clients that drift apart with every
feature. So:

```
                ┌───────────────────────── iPhone app ─────────────────────────┐
 server  ──ws──►│ PlebusKit.GameConnection ──raw JSON──► CoreBridge (JavaScriptCore)│
 (main,         │        ▲                                   │  apple/core bundle    │
  unchanged)    │        │ outgoing ClientMessages           │  = shared/src rules   │
                │        └──────────────────────────────────┤  + client logic       │
                │                                            ▼                       │
                │  SwiftUI views ◄── AppView (Codable JSON) ── core.view()           │
                │  SpriteKit map ◄── SceneView (Codable JSON) ─ core.scene()         │
                │  gestures/buttons ──► core.event({...}) ──► Output {send, store…}  │
                └────────────────────────────────────────────────────────────────────┘
```

* **`apple/core/` (TypeScript)** — the *client core*: a port of `client/src/main.ts`,
  `ui.ts`, `library.ts`, `market.ts`, `nerd.ts`, `preview.ts` into code that produces **plain
  data** (view models) instead of HTML, and takes **events** instead of DOM listeners. It
  imports the game rules straight from `shared/src` (single source). Built into one JS file
  (`apple/Plebus/Resources/plebus-core.js`) that runs in JavaScriptCore. Tested with Vitest in
  Node — **testable without a Mac**.
* **`apple/PlebusKit/` (Swift package, Foundation only)** — WebSocket connection with
  reconnect, session storage, the Codable mirror of the core's view types, the `CoreBridge`
  protocol. Builds and tests on Linux (`swift test`) — **testable without a Mac**.
* **`apple/Plebus/` (app target)** — SwiftUI screens and HUD, the SpriteKit map, the
  JavaScriptCore bridge, art loading, gestures, haptics. Compiles only with Xcode on a Mac.
  Keep it thin: it draws what the core says and forwards what the player does.

The server is **not** changed. The app speaks the same WebSocket protocol as the browser
(`shared/src/protocol.ts`), to `wss://plebus.milan-kostic.ch/ws` (prod, runs `main`).

Later (not in this milestone): the browser can switch to the same core
(`client/src/main.ts` becomes a DOM renderer of `AppView`), and the core can move to
`shared/` or `client/core/`. Design the core so that this is possible: no DOM, no Pixi, no
timers of its own, no globals besides the one bridge object.

---

## 2. Repository layout (all new files under `apple/`, plus the few listed changes)

```
apple/
  AUFTRAG.md                the work order (German): start here
  CLAUDE.md                 rules for sessions working here
  PLAN.md                   this file
  STATUS.md                 checklist per task, updated with every commit
  README.md                 how to build on the Mac (XcodeGen, signing, run)
  project.yml               XcodeGen spec → generates Plebus.xcodeproj (not committed)
  Config/
    Base.xcconfig           shared build settings
    Local.xcconfig.example  DEVELOPMENT_TEAM etc.; copy to Local.xcconfig (git-ignored)
  core/                     TypeScript client core
    src/index.ts            bundle entry: defines globalThis.PlebusCore
    src/core.ts             class ClientCore: state machine (port of main.ts)
    src/view.ts             THE CONTRACT: every type the Swift side decodes
    src/events.ts           every event the Swift side sends in
    src/world.ts            building the World from map/state messages
    src/panel.ts            building panel (port of ui.ts describe/renderPanel)
    src/buildbar.ts         build bar + build menu (port of ui.ts)
    src/topbar.ts           top bar (port of ui.ts renderTopBar)
    src/research.ts         research book (port of library.ts)
    src/market.ts           market (port of market.ts)
    src/stats.ts            statistics + reserves (port of ui.ts renderStats + main.ts)
    src/nerd.ts             nerd mode (port of nerd.ts)
    src/tips.ts             cell tooltips, forecasts (port of main.ts hoverTip & co.)
    src/scene.ts            SceneView for the map (what scene.ts gets from main.ts)
    src/art.ts              art catalogue (re-exports client/src/atlas.ts data as JSON)
    src/rich.ts             Rich text parts (text, good icon, bold, countdown…)
    test/*.test.ts          Vitest; also writes Swift fixtures
    build.ts                bundles src/index.ts → ../Plebus/Resources/plebus-core.js
  PlebusKit/
    Package.swift
    Sources/PlebusKit/
      Net/Backoff.swift, Net/GameConnection.swift, Net/WebSocketTransport.swift,
      Net/ServerConfig.swift
      Core/CoreBridge.swift (protocol), Core/CoreOutput.swift, Core/JSONValue.swift
      View/*.swift          Codable mirror of core/src/view.ts
      Store/SessionStore.swift, Store/KeyValueStore.swift
    Tests/PlebusKitTests/
      Fixtures/*.json       written by core tests (contract)
      *.swift
  Plebus/                   app target sources
    App/PlebusApp.swift, App/AppModel.swift, App/RootView.swift
    Bridge/JSCoreBridge.swift
    Art/ArtCatalog.swift, Art/GoodIcons.swift
    Map/MapScene.swift, Map/MapView.swift, Map/Camera.swift, Map/TerrainBuilder.swift,
    Map/Shoreline.swift, Map/BuildingNodes.swift, Map/Overlays.swift, Map/ForestNodes.swift,
    Map/Wilds.swift, Map/Ghost.swift
    UI/Theme.swift, UI/RichTextView.swift, UI/Glass.swift,
    UI/Screens/MainMenuView.swift, NewGameView.swift, LoadView.swift, LoginView.swift,
    UI/Game/GameView.swift, TopBarView.swift, BuildBarView.swift, BuildMenuView.swift,
    PlacingPillView.swift, ConfirmBarView.swift, PanelView.swift, ZoomButtons.swift,
    PauseBanner.swift, ToastsView.swift, OfflineBanner.swift, TipView.swift,
    UI/Overlays/ResearchBookView.swift, MarketView.swift, StatsView.swift,
    PauseMenuView.swift, VictoryView.swift, EncyclopediaView.swift, NerdView.swift
    Resources/plebus-core.js     generated by `npm run build:core`, committed
    Resources/Assets.xcassets/   app icon, accent colour, vector good icons (SVG)
    Resources/LaunchScreen.storyboard (or Info.plist UILaunchScreen dict)
    Info.plist
  PlebusUITests/                 XCUITest (run on the Mac only)
```

Changes outside `apple/` (keep them minimal, browser behaviour unchanged, `npm test` green):

* `package.json`: script `"build:core": "node apple/core/build.ts"` (and nothing else).
* `vite.config.ts`: add `'apple/core/test/**/*.test.ts'` to the default `test.include`.
* `tsconfig.client.json` (or a new `apple/core/tsconfig.json` referenced by `npm run
  typecheck`): type-check `apple/core/src`.
* `.gitignore`: `apple/*.xcodeproj`, `apple/Config/Local.xcconfig`, `apple/PlebusKit/.build`,
  `apple/build/`, `*.xcuserstate`, `DerivedData/`.
* Pure helpers may be **moved out** of Pixi-importing browser files into Pixi-free modules so
  the core can import them (e.g. `scatterPatches`/`hash` from `client/src/fields.ts` →
  `client/src/fields-layout.ts`; `regrowthStage`/`regrowthVariant` from `regrowth.ts` →
  `regrowth-stage.ts`). The browser file re-exports or imports them; no behaviour change.
  Never import `pixi.js` (directly or transitively) from `apple/core` — a test checks this.

---

## 3. Tools and versions

| What | Version / setting |
|---|---|
| Xcode | 26.x on Milan's MacBook M1 Pro (16 GB) |
| Project generation | **XcodeGen** (`brew install xcodegen`, `cd apple && xcodegen`) — no `.pbxproj` in git |
| Deployment target | iOS 26.0 (Liquid Glass only, Milan 2026-12-16); `SUPPORTED_PLATFORMS = iphoneos iphonesimulator` |
| Device family | iPhone only (`TARGETED_DEVICE_FAMILY = 1`); iPad/Mac later |
| Orientation | portrait + both landscape (the browser supports both on phones) |
| Swift | Swift 6 toolchain, **language mode 5** (`SWIFT_VERSION = 5.0`) to avoid strict-concurrency errors nobody could see without a compiler; mark UI types `@MainActor` anyway |
| UI | SwiftUI (`@Observable`), SpriteKit inside `SpriteView` for the map |
| JS engine | JavaScriptCore (system framework) |
| Art | the existing `client/src/assets/*.webp`, bundled as a **folder reference** (`assets/`) — iOS decodes WebP natively |
| Bundle id | `ch.milan-kostic.plebus` |
| Display name | Plebus |
| Server | prod `wss://plebus.milan-kostic.ch/ws` (default); dev `wss://plebus-dev.milan-kostic.ch/ws` selectable in a hidden setting (long-press the version text) — dev runs `develop` (2.0.0-dev), whose protocol may already have more fields: decode tolerantly |
| Node | 22+ (Vitest; the core is bundled with Vite's library mode, i.e. Rolldown) |

---

## 4. The core contract (summary — details in `tasks/02-core.md`)

```ts
// apple/core/src/index.ts
globalThis.PlebusCore = {
  create(init: InitJSON): void,          // known sessions, server name, version, prefs
  server(raw: string, now: number): OutputJSON,   // one ServerMessage as received
  event(e: EventJSON, now: number): OutputJSON,   // tap, button, gesture result, timer…
  connection(online: boolean, now: number): OutputJSON,
  view(now: number): string,             // AppView as JSON
  scene(): string,                       // SceneView as JSON (only when sceneVersion changed)
  art(): string,                         // ArtCatalog as JSON (once)
  terrain(): string,                     // TerrainView as JSON (once per map)
};
```

* `now` is always `performance.now()`-like milliseconds from Swift (`CACurrentMediaTime()*1000`).
  The core never reads the clock itself → deterministic tests.
* **Output** = `{ send: ClientMessage[], store?: StoreOp[], haptic?: 'light'|'success'|'warning'|'error',
  open?: { url: string } , camera?: { centerOn: {x,y}, seq } , viewChanged: boolean,
  sceneChanged: boolean }`. Swift sends every `send` entry as JSON over the socket, applies
  `store` ops to `UserDefaults`, plays the haptic, moves the camera.
* **AppView** = everything the SwiftUI layer shows: `screen` (`main|newgame|load|login|game`),
  the overlay that is open (`menu|stats|research|market|help|victory|null`), and one view model
  per visible part (`mainMenu`, `newGame`, `load`, `login`, `topBar`, `buildBar`, `buildMenu`,
  `placingPill`, `confirm`, `panel`, `pauseBanner`, `research`, `market`, `stats`, `menu`,
  `victory`, `nerd`, `tip`, `toasts`, `offline`, `zoom`). Each part is `null` when hidden.
* **Every button in a view model carries what it does**: `{ label: Rich, enabled, tone,
  action: EventJSON }`. Swift calls `event(button.action)` — no game logic in Swift.
* **Rich** text = array of parts: `{text}`, `{text, bold}`, `{text, tone:'good'|'bad'|'muted'}`,
  `{good: Resource}` (icon), `{building: type, level}` (icon), `{people: true}`,
  `{countdown: {untilMs, at}}` (seconds left = `ceil(max(0, untilMs - (now - at)·pace)/1000)`,
  pace included by the core), `{dot: '#rrggbb'}`, `{key: 'U'}` (keyboard hint; hidden on touch).
* **SceneView** = what `client/src/scene.ts` receives from `main.ts` today: buildings with art
  cell, owner colour, level, progress-bar formula, status sign, trader animation inputs;
  territory outlines (already smoothed, in cell units); forest entries; ore veins; area
  highlight; selection; placing ghost; carpet. Plus `sceneVersion` so Swift only rebuilds what
  changed.
* **Per-frame motion without calling JS**: each bar is `fraction(t) = clamp(a + b·t, 0, 1)` with
  `t = (now − at) · pace` game-ms since the state arrived — the core computes `a`, `b`, `at`.
  Trader ships likewise (`traderTimerMs`, `docked`, side). Swift animates at 120 Hz on its own.

---

## 5. Rendering (SpriteKit on Metal)

World units = browser pixels: **1 cell = `TILE` = 32 points**. Building art 64 × 64 (2 × 2
cells). Zoom `0.3 … 3`, start `0.75`, centre on the map (`Scene.setMap`). Layer order
(bottom → top, same as `scene.ts` camera children):

1. ground (meadow tiling, shoreline/water chunks, small vegetation details)
2. patches (painted patch ground, wild plant clumps and animals)
3. ridges (mountain saddles/spurs)
4. forest marks (stumps, seedlings, young forest) / regrowth sprites (sorted by y)
5. terrain features (trees, mountain peaks; sorted by y within a chunk)
6. ore veins
7. carpet (own territory while placing, others dimmed)
8. grid (only while placing)
9. territory borders (glow + line)
10. area highlight (woodcutter reach, market reach, meadow…)
11. buildings (plate, art, level badge, bar, status sign, berth, ship/wagon)
12. selection frame
13. ghost (placing preview: plate, berth, neighbour hints, art at 70 %)

Performance rules (the lesson of #76): nothing is rebuilt per frame except bar widths/colours
and ship positions; terrain is built once per map into chunk nodes of 32 × 32 cells; hide
chunks outside the camera; textures come from a few atlases (`SKTexture(rect:in:)`) so
SpriteKit batches them; `preferredFramesPerSecond = 120`; `ignoresSiblingOrder = true` with
explicit `zPosition`; `shouldCullNonVisibleNodes = true`. Report FPS and node count in nerd mode.

3D later: keep `MapScene` behind a small protocol (`MapRendering`: `apply(scene:)`,
`apply(terrain:)`, `camera`, `hitTest(point) -> cell`) so a RealityKit renderer can replace it.

---

## 6. Screens on the iPhone 17 Pro Max

Follow the browser's **phone layout** (`client/src/style.css`, `@media (max-width: 700px)` and
the `(pointer: coarse)` rules) — it already works on this exact phone (`tests/ui.mjs` tests
440 × 956 portrait and 956 × 440 landscape). Colours (`style.css :root`):

| token | value |
|---|---|
| bg | `#0b1220` |
| glass | `rgba(15,23,42,0.72)` + 1 pt border `rgba(148,163,184,0.18)`, radius 14 → use `.ultraThinMaterial` tinted with the glass colour |
| text | `#e2e8f0` |
| muted | `#94a3b8` |
| accent | `#38bdf8` |
| good | `#4ade80` |
| bad | `#f87171` |
| gap | 12 pt |

Dark appearance always (the game is dark in the browser too). System font (SF), like
`system-ui`. Strings stay **English**, exactly as in the browser.

Touch model = the browser's touch model: tap = click; drag = pan; pinch = zoom; tap while
placing shows the spot (`pending`), a second tap on the same cell or **Build** in the confirm
bar places it; ✕ in the placing pill stops; **long press** shows the tooltip the browser shows
on hover. No keyboard hints (`{key}` parts are hidden).

---

## 7. Testing

| Layer | Where | How |
|---|---|---|
| core (TS) | any machine with Node | `npx vitest run apple/core` (part of `npm test`), `npm run typecheck` |
| PlebusKit (Swift) | Linux or Mac | `cd apple/PlebusKit && swift build && swift test` |
| contract | both | core tests write `apple/PlebusKit/Tests/PlebusKitTests/Fixtures/*.json`; Swift tests decode every fixture into the View types and fail on any unknown/missing field |
| app (Swift UI + SpriteKit) | Mac only | `xcodebuild -scheme Plebus -destination 'platform=iOS Simulator,name=iPhone 17 Pro Max' build test`; screenshots via `xcrun simctl io booted screenshot` |

The core bundle `apple/Plebus/Resources/plebus-core.js` is **generated and committed** (the Mac
needs no Node). A test (`apple/core/test/bundle.test.ts`) rebuilds it in memory and fails if
the committed file differs — so it can never be stale.

---

## 8. Order of work and what tonight needs

| # | Ticket | Task | Needs Mac |
|---|---|---|---|
| 01 | #77 | skeleton: folders, XcodeGen spec, configs, README, STATUS | to verify |
| 02 | #78 | core: contract types, world, state machine, all view models, bundle | no |
| 03 | #79 | PlebusKit: connection, backoff, sessions, Codable view types, fixtures tests | no |
| 04 | #80 | app glue: JSCoreBridge, AppModel, RootView | yes (compile) |
| 05 | #81 | main menu, game list, new game + preview, load, login | yes |
| 06 | #82 | map terrain + camera | yes |
| 07 | #83 | map objects (buildings, bars, traders, territories, areas, forest, ore, wilds) | yes |
| 08 | #84 | building: bar, menu, placing, confirm, main-base suggestion | yes |
| 09 | #85 | building panel + actions | yes |
| 10 | #86 | top bar, speed/pause, offline, toasts, zoom buttons | yes |
| 11 | #87 | research book | yes |
| 12 | #88 | market | yes |
| 13 | #89 | statistics + reserves, victory, pause menu, save/load, encyclopedia | yes |
| 14 | #90 | nerd mode, long-press tooltips | yes |
| 15 | #91 | icon, launch screen, haptics, art fallbacks + art requests | yes |
| 16 | #92 | UI tests, screenshots, TestFlight prep | yes |
| 17 | #93 | Mac as build machine (Milan + Claude, tonight) | — |
| 18 | #94 | news count on the bell readable (bug, 2026-12-16) | yes |
| 19 | #95 | the app on the Mac (Catalyst / Designed for iPad / macOS target) | yes |
| 20 | #96 | the app on the iPad (size classes, Split View) | yes |
| 21 | #98 | keyboard, mouse, hover (core + input layer) | to verify |
| 22 | #99 | 3D preparation: `MapRendering` protocol, RealityKit prototype | to verify |
| 23 | #100 | accessibility: VoiceOver, Dynamic Type, Reduce Motion | to verify |
| 24 | #101 | App Store / TestFlight texts, privacy, screenshot plan | no |
| 25 | #102 | robustness: lifecycle, network changes, memory | to verify |
| 26 | #103 | measuring tools: signposts, part timings, fewer core calls | to verify |
| 27 | #104 | more core tests: 2.0 features, scene deltas | no |
| 28 | #105 (bug) | resource bar slides over/under the controls (landscape) | yes |
| 29 | #106 (bug) | build menu cuts off its last row (LazyVGrid in FitOrScroll) | yes |
| 30 | #107 (bug) | research detail: square corners above the Research button | yes |
| 31 | #108 | offline play: the game server inside the app, single player vs. computer | to verify |
| 32 | #109 | news filters (show / receive) and delete — after the browser has it | to verify |
| 33 | #37 | sound on/off and the ambient track (AVAudioPlayer, ambient session) — after the browser | to verify |
| 34 | #110 | research book button in the top bar — after the browser | to verify |

**Roles since 17.12.2026** (details in `AUFTRAG.md`): the **Schreib-Session** (cloud, no Xcode)
writes the tasks marked "Schreib" in `STATUS.md` on branch `app/cloud`, testing what can be
tested without a Mac; the **Prüf-Session** (Milan's MacBook) builds `app/iphone`, fixes compile
errors and checks on the simulator and the iPhone; the **NUC session** merges `app/cloud` into
`app/iphone` when the GitLab pipeline is green and mirrors to GitHub. Order for the
Schreib-Session: 21, 20, 19, 27, 31, 25, 26, 23, 24, 22.
