# Status — iPhone app (milestone "Apple App iPhone 17 Pro Max")

Updated by every session that works on `app/iphone`. Newest notes first in each task.
Who: **Schreib** = cloud session (writes code, no Xcode, branch `app/cloud`), **Prüf** = Mac
session (builds, checks, fixes, branch `app/iphone`); see `AUFTRAG.md`.
Legend: [ ] open · [~] written, not verified (e.g. Swift not compiled) · [x] done and verified.

| # | Ticket | Task | Who | State |
|---|---|---|---|---|
| 01 | #77 | skeleton | Schreib | [x] |
| 02 | #78 | core (TypeScript) | Schreib | [x] |
| 03 | #79 | PlebusKit | Schreib | [x] |
| 04 | #80 | app glue | Schreib | [~] |
| 05 | #81 | menus | Schreib | [~] |
| 06 | #82 | terrain + camera | Schreib | [~] |
| 07 | #83 | map objects | Schreib | [~] |
| 08 | #84 | building | Schreib | [~] |
| 09 | #85 | panel | Schreib | [~] |
| 10 | #86 | top bar | Schreib | [~] |
| 11 | #87 | research | Schreib | [~] |
| 12 | #88 | market | Schreib | [~] |
| 13 | #89 | stats, menu, encyclopedia | Schreib | [~] |
| 14 | #90 | nerd, tooltips | Schreib | [~] |
| 15 | #91 | polish | Schreib | [~] |
| 16 | #92 | Mac tests | Prüf | [~] |
| 17 | #93 | Mac setup | Milan + Prüf | [ ] |
| 18 | #94 | news count readable on the bell | Prüf | [x] |
| 19 | #95 | the app on the Mac | Schreib | [~] |
| 20 | #96 | the app on the iPad | Schreib | [~] |
| 21 | #98 | keyboard, mouse, hover | Schreib | [~] |
| 22 | #99 | 3D preparation, RealityKit prototype | Schreib | [~] |
| 23 | #100 | accessibility | Schreib | [~] |
| 24 | #101 | App Store, TestFlight texts | Schreib | [~] |
| 25 | #102 | robustness | Schreib | [~] |
| 26 | #103 | measuring tools | Schreib | [~] |
| 27 | #104 | more core tests | Schreib | [x] |
| 28 | #105 (bug) | resource bar slides over/under the controls | Prüf | [x] |
| 29 | #106 (bug) | build menu cuts off its last row | Prüf | [x] |
| 30 | #107 (bug) | research detail: square corners above the button | Prüf | [x] |
| 31 | #108 | offline play: game server inside the app | Schreib | [~] |
| 32 | #109 | manage news like Anno: show/receive filters, delete (after the browser) | Schreib | [ ] |
| 33 | #37 | sound on/off, ambient track (after the browser, MR !96) | Schreib | [~] |
| 34 | #110 | research book button in the top bar (after the browser) | Schreib | [ ] |
| 35 | (new) | settings menu (main + pause menu) with interface size | Schreib | [~] |
| 36 | (new) | keyboard shortcuts get lost (macOS error sound) | Schreib | [~] |
| 37 | (new) | right click stops placing | Schreib | [~] |
| 38 | (new) | new map covered until the coast is painted, then faded in | Schreib | [~] |

## Notes per task

### 01 skeleton
- 2026-12-16, first build on the Mac (Xcode 27.2, iOS Simulator SDK 27.2, iPhone 17 Pro Max
  simulator with iOS 26.4.1): `xcodegen` + `xcodebuild build build-for-testing` succeed, app
  and UI tests compile. The device only exists with iOS 26.4.1, so build with its id or
  `-destination 'platform=iOS Simulator,name=iPhone 17 Pro Max,OS=26.4.1'` (`OS:latest` finds none).
  - Only error: `PlebusUITests` had no Info.plist → `GENERATE_INFOPLIST_FILE: YES` in project.yml.
  - Warnings fixed: `Text + Text` (deprecated in iOS 26) → `Text("\(a)\(b)")` in RichTextView,
    ResearchBook, StatsSheet; `MapTextures.detailScale` is `nonisolated` (default argument).
  - `UIRequiresFullScreen` (deprecated since iOS 26) removed on 17.12.2026 (Milan).
  - `Plebus/Info.plist` (written by xcodegen from project.yml) and `PlebusKit/.swiftpm/` are ignored.
- Folders, `project.yml`, xcconfigs, asset catalog (hand-written JSON), README, minimal app,
  `LaunchTests`. YAML and JSON validated. Not run through `xcodegen` (needs the Mac).
- `PlebusKit/Package.swift` uses `swift-tools-version: 6.0` instead of 5.10: `.macOS(.v15)`
  only exists from 6.0. Language mode stays 5 (`swiftLanguageModes: [.v5]`).
- Swift 6.1.2 toolchain installed on the Linux machine: PlebusKit builds and tests here.

### 02 core
- `apple/core/src`: contract `view.ts` + `events.ts` (button id scheme documented there),
  `core.ts` (main.ts state machine), `appview.ts` (menus, login, load, pause menu, victory,
  help), `topbar.ts`, `buildbar.ts`, `panel.ts`, `research.ts`, `market.ts`, `stats.ts`,
  `nerd.ts`, `tips.ts`, `scene.ts` (SceneView), `art.ts`, `index.ts` (globalThis.PlebusCore).
- Tests (37, part of `npm test`): `flow` (menu → login → game, placing, panel, pause, menus),
  `view` (**runs the browser's own ui.ts/library.ts/market.ts in a fake DOM and compares the
  text** of panel rows+buttons for 19 building types, top bar, build menu, research book,
  statistics, market), `world`, `bundle` (bundle current, no DOM/Pixi, runs as plain script),
  `fixtures` (23 JSON files for Swift).
- `scene(known)`: Swift passes the part versions it has; wilds/ground/territories/forest/ore
  come back `null` when unchanged. A state then costs ~30 KB of JSON instead of ~240 KB.
- Not ported, on purpose: Pixi, DOM, CSS, keyboard shortcuts (`{key}` parts stay for a later
  iPad/Mac), ResizeObserver, iframe handling, `panelHeld` (SwiftUI keeps buttons in place).
- Differences from the browser (all small, for touch):
  - Pause banner hint "Space to resume" → "tap Resume" (the banner has a Resume button).
  - Pause menu shows the touch list plus one extra line "Long press" (the app's hover).
  - Build menu info shows the card tapped last (the browser: card under the mouse).
  - Haptics (task 15) are decided in the core: light on build/upgrade/plant, success on
    research done/trade/victory, warning on an error toast or arming Demolish, error on a
    refused tap and on connection lost.
  - "End game for everyone": the browser's `confirm()` becomes an alert in Swift
    (`PauseMenuView.endGameConfirm`) before the button's event is sent.
  - The app is one "tab": its session (`current`) persists in UserDefaults instead of
    sessionStorage, so the app resumes its game after a restart.

### 03 PlebusKit
- `Net/` Backoff (same cases as reconnect.test.ts), ServerConfig, WebSocketTransport +
  `URLSessionWebSocketTransport` (compiles on Linux too, but only tested through a fake),
  GameConnection (port of net.ts; `setActive` = `document.hidden`; a new transport per try,
  like `new WebSocket`, and closes of an old one are ignored; `close()` for a server switch).
- `Store/` KeyValueStore (UserDefaults, memory), SessionStore (keys `plebus.known/current/
  nerd/buildbar/server`; build bar defaults to open like the browser).
- `Core/` JSONValue, CoreBridge (`scene(known:)` takes the versions it has), CoreOutput/StoreOp/
  InitData, GameDriver (pulls view/scene/terrain only when changed, merges scene deltas with
  `SceneView.merged(over:)`).
- `View/` mirrors view.ts; closed string sets decode unknown values as `.unknown`.
- 30 tests on Linux (Swift 6.1.2): every fixture decodes, and a round trip (decode → encode)
  of all appview/output/art fixtures and the scene delta gives the same JSON, so no field is
  missed.
- Fixtures fixed: the bot world had already won (victory overlay in every game fixture), the
  login fixture had a session for the game (it never showed the login), and the build menu
  fixture was taken after the pick (menu closed).

### 04 app glue
- `Bridge/JSCoreBridge.swift` (console → print, exceptions with stack → `CoreError`, call
  time for nerd mode), `App/AppModel.swift` (@Observable; owns `GameDriver`; `send(action)` is
  the one entry point; 0.25 s tick timer; haptics; server switch prod/dev; launch argument
  `-plebus.server dev`), `App/RootView.swift`, `Art/ArtStore.swift` (atlas cells as UIImage
  and SKTexture, good/building/people icons), `UI/RichTextView.swift` (+ `CoreButtonView`
  styled like `button.action`/`button.primary`), `UI/Glass.swift`.
- Naming: app views end in `Screen`/`Sheet`/`Bar`/`Card`/… so they never clash with the
  PlebusKit view models of the same name (`MainMenuView`, `PanelView`, `MarketView` …).
- The scene phase goes to `GameConnection.setActive` from `PlebusApp`.

### 06 terrain + camera
- `Map/MapDraw.swift` (browser coordinates, y down, flipped in one place `mapPoint`),
  `Camera.swift` (`CameraController`: zoom 0.3…3 around a point like scene.ts, soft clamp),
  `TerrainBuilder.swift` (port of terrain.ts, 32-cell chunks, culling), `Shoreline.swift`
  (port of shoreline.ts, painted off the main thread per chunk), `MapScene.swift` (layers,
  observation of model, gestures: pan, pinch, tap, long press 0.35 s), `MapView.swift`.
- No tiling shader: tiled sprites anchored at the world origin (fewer risks, SpriteKit batches).
- No double-tap zoom (the browser has none; it would delay every tap by ~0.25 s).
- `CADisableMinimumFrameDurationOnPhone` in project.yml, else iPhones cap apps at 60 Hz.
- `AppModel.mapCamera` (zoom, centre) is published at gesture ends (tooltip placement, UI
  tests); the map's accessibility value is `zoom 0.750 cx 64.0 cy 40.0`.

### 07 map objects
- `BuildingNodes.swift` (plate, art, badge, bar, sign, berth, ship/wagon; per frame only bars
  and traders), `Overlays.swift` (grid, territories, carpet, area, selection),
  `ForestNodes.swift` (+ ore), `Wilds.swift` (wild sprites, patch ground painted per chunk),
  `Ghost.swift`.
- Known small differences: overlapping translucent territory strokes do not add up as in
  Pixi; building draw order follows id instead of insertion order.

### 16 Mac tests
- `PlebusUITests/LaunchTests.swift`: the phone flow of tests/ui.mjs against **dev** (version,
  new game seed 4242, login, main base, build tabs, woodcutter by two taps, panel, pinch,
  landscape, nerd mode), screenshots as attachments. Results through the server state:
  `DevServer.swift` opens its own WebSocket and only sends `listGames`/`watch`.
- Cells → screen through the map's accessibility value. Taps rely on the accessibility
  identifiers listed in the views (button ids, `field.seed`, `field.name`, `buildbar` …).
- `scripts/test.sh`, `scripts/shots.sh`, `ExportOptions.plist`, `PrivacyInfo.xcprivacy`
  (UserDefaults CA92.1, no tracking). TestFlight steps in README.

### Design: native Liquid Glass (Milan, 2026-12-16)
- Everything native with Apple's Liquid Glass look, Apple components wherever possible,
  instead of copying the browser's CSS. `UI/Glass.swift` is the one place with the
  helpers (`glassEffect`, `.glass`/`.glassProminent` button styles, `GlassEffectContainer`).
  Deployment target **iOS 26** (Milan: only iOS 26), no fallback. PlebusKit's Package.swift
  keeps `.iOS(.v18)` as its minimum: `.v26` needs swift-tools 6.2 and the Linux toolchain is
  6.1.2; a lower package minimum is fine inside an iOS 26 app.
- Screens before the game: `NavigationStack` + `Form`/`List`, segmented pickers, toolbar back
  buttons, the primary action pinned at the bottom as a prominent glass button.
- Overlays are native sheets (`RootView`: `.sheet(item:)`); swiping one away sends the core's
  close action. Each sheet: NavigationStack, inline title, ✕ in the toolbar, detents.
- HUD: floating glass capsules/circles/cards grouped in `GlassGroup`s over the map.
- The research book lost the browser's parchment look (now a glass List).

### 05 menus
- `UI/Screens/`: MainMenuScreen, NewGameScreen (segmented pickers; the option's small text is
  the section footer; preview one pixel per cell), LoadScreen, LoginScreen, EntryRow,
  MapPreviewImage, BackToolbarButton. Hidden prod/dev switch: long press on the version.

### 08 building · 09 panel · 10 top bar
- `UI/Game/`: BuildBar, BuildMenuSheet, BuildCardButton, BuildingIconImage, PlacingPillBar,
  ConfirmBar; PanelCard (two button columns in portrait, 340 pt right column in landscape),
  FitOrScroll; GameScreen, TopBar, ChipLabel, GoodGroupChips, SpeedControl, PauseBannerBar,
  ZoomButtons (+/− zoom locally via `AppModel.zoom(by:)`, ZOOM_STEP 1.4), ToastsList,
  OfflineBanner.
- 2026-12-16, simulator: the panel and the build menu filled `maxHeight` and centred their
  content in empty glass (`.frame(maxHeight:)` grows to the offer). `FitOrScroll` now measures
  the content and only scrolls above `maxHeight`; build cards of one row are equally tall.

### 11 research · 12 market · 13 stats, menu, encyclopedia · 14 nerd, tooltips
- `UI/Overlays/`: ResearchBook (List, detail pushed), MarketSheet (section per good, auto-sell
  Toggle), StatsSheet, PauseMenuSheet (Form; End game behind an alert), VictorySheet (trophy
  drawn in Canvas), EncyclopediaSheet (one shared WKWebView keeps page and scroll position),
  CommitNumberField (sends `input` with `commit` and `key` on leaving the field, like the
  browser's change event), SheetCloseButton. `UI/Game/`: TipBubble (placed over its cell via
  `AppModel.mapCamera`), NerdPanel.
- Texts come from the core (see "Decisions" below).

### 15 polish
- Vector good icons and the residents icon as SVG imagesets (`good-*.imageset`, from
  atlas.ts); painted goods are cut from their atlases at runtime (`ArtStore`).
- App icon `icon-1024.png` rasterised by `node apple/scripts/icon.ts` from `apple/art/icon.svg`
  (favicon motif, no alpha). Launch screen = `LaunchBackground` colour.
- Haptics decided by the core (02), played in `AppModel`.
- Art requests: `art/areas/apple-app.md` (icon, launch image, trophy) and listed in art/README.

### 2.0 in the app (2026-12-16, after merging develop 2.0.0-dev)
- develop merged into `app/iphone` (0153101). Since then the app has the 2.0 features of the
  browser, ported 1:1 and compared with the browser's own HTML in `view.test.ts`:
  - **News center (#22)**: bell in the top bar with the unread count ("9+"), `NewsSheet`
    (quests on top, messages newest first with Show, switches for warnings/trader/milestones).
    Opening sends `newsRead`; new messages after joining come as toasts (warnings red).
    `core.ts` openNews/closeNews/markNewsRead/toastNews, view model `apple/core/src/news.ts`.
  - **Village quests (#25)**: Accept / No / Deliver (`news.quest:<t>:<id>`), progress bar.
  - **NPC village (#24)**: village colour for its buildings and area, no bars on them, tip
    "Bakery · village of Lindenau"; the village's trader as a section of the market
    (`market.village:<resource>:<amount>`), reputation bar, master builder; "Upgrade free"
    in the panel sends `upgrade` with `free: true`.
  - **Computer opponent (#19)**: new-game setting None/Easy/Medium/Hard, the opponent in the
    game description, nerd-mode section "Computer opponent".
  - The emoji table of the interface icons moved from `client/src/ui-art.ts` (vite glob) to
    `client/src/ui-icons.ts`, so the core can import it; ui-art.ts re-exports it.
- Frame rate of the map selectable in the pause menu: 30 / 60 / 120 fps, default 60 (9b85093).
  Grey texts brighter (`plebusMuted` #cbd5e1, c912675).

### 21 keyboard, mouse, hover (Schreib, 2026-12-17)
- Core: events `key` (browser key names), `hoverCell` / `hoverEnd`, `keyboard {present}`,
  `tapCell.pointer`; `InitData.keyboard`, `AppView.keyboard`. `onKey` is main.ts's keydown
  handler 1:1 (help Esc first, then menu/stats/news/books only close with Esc or their key,
  R M S I E B 1–9 Esc U P Delete Space + = - H N); `buildKey` from ui.ts; zoom keys and H give
  `camera` outputs (`zoomBy`, `centerOn`). Hover sets the tip, ghost and area like the long
  press. A pointer click builds at once (browser mouse), a finger still shows the spot first.
  With a keyboard: the pause menu shows the browser's "Controls" list instead of "Touch", the
  pause banner says "Space to resume". Tests: `apple/core/test/keys.test.ts` (12), fixture
  `appview-menu-keyboard`.
- Swift: `Input/KeyCommands.swift` (`.gameKeys(model)` = `.onKeyPress` on RootView and on
  every sheet), `Input/KeyboardWatcher.swift` (GameController `GCKeyboard`, connect/disconnect;
  always on with Catalyst), `{key}` parts shown in RichText when `AppView.keyboard`,
  `.hoverEffect(.highlight)` on core buttons; map: `UIHoverGestureRecognizer` (only cell
  changes), secondary click = cancel, scroll pan (`allowedScrollTypesMask = .all`) = zoom
  around the pointer by `1.0015^(−deltaY)`, tap knows mouse vs finger (`touch.type`);
  `UIApplicationSupportsIndirectInputEvents` in project.yml.
- Deviation: backspace also demolishes (Mac laptops have no forward delete; the browser only
  knows `Delete`).

### 20 iPad (Schreib, 2026-12-17)
- `TARGETED_DEVICE_FAMILY: "1,2"`; iPad gets all four orientations (needed for Split View /
  Stage Manager).
- Layout by window size, not device: `GameScreen` uses the wide layout (panel in a 340 pt
  column on the right, one-row top bar, build bar/menu/confirm centred at most 720 pt) when the
  window is wider than tall **or wider than 700 pt** (the browser's phone breakpoint), so iPad
  portrait is wide too and narrow Split View windows get the phone layout.
- Statistics, news, research and market: a native `.inspector` sidebar next to the map on
  regular width (in the game); compact width keeps the sheets. Closing the sidebar sends the
  core's close action like swiping a sheet away. Pause menu, encyclopedia and victory stay
  sheets (form/page sheets on the iPad).
- Core: no change (same view models on every device). Keyboard/trackpad from #98.

### 19 Mac (Schreib, 2026-12-17)
- **Way: Mac Catalyst** (decided 17.12.2026), "Optimize for Mac": `TARGETED_DEVICE_FAMILY
  "1,2,6"`, `SUPPORTS_MACCATALYST`, no "Designed for iPad", `MACOSX_DEPLOYMENT_TARGET 26.0`,
  same bundle id (`DERIVE_MACCATALYST_PRODUCT_BUNDLE_IDENTIFIER: NO`; set it to YES if signing
  wants `maccatalyst.ch.milan-kostic.plebus`).
- Window: default 1280 × 800, minimum 480 × 560, freely resizable; the layout follows the window
  (#96: wide above 700 pt, sidebar for stats/news/research/market on regular width).
- Mouse, trackpad, keyboard: from #98 (hover tooltip, right click cancels, scroll zooms, keys;
  a keyboard always counts as present on the Mac, so key hints and the Controls list show).
- Menu bar: File → New Game ⌘N, Load Game… ⌘O, Save Game… ⌘S (opens the pause menu with its
  save field, like the browser), Game → Pause/Resume Game, Help → Encyclopedia ⌘?. The items
  come from the core (`AppView.commands`: label, enabled, action), Swift only shows them; the
  same list is the iPad's ⌘ shortcut overlay.
- Not done: Mac UI tests (the iOS UI test target is iOS only; run the app by hand first),
  signing for the Mac (Milan's team in Local.xcconfig should cover it).

### 22 3D preparation (Schreib, 2026-12-17)
- Core: nerd mode → pause menu → "Map renderer: 2D / 3D (prototype)", store op `renderer`,
  `InitData.renderer`, `AppView.renderer` ('3d' only while nerd mode is on; the choice stays).
- `Map/MapRendering.swift`: the protocol from the task; `MapScene` conforms with a thin
  extension at its end (its own `cell(at:)` lost `private`). Both renderers still read the
  model themselves; the protocol is the seam, `MapView`/tooltip were not rewired (no visible
  change wanted, and the tooltip uses `model.mapCamera`).
- `GroundCamera` (PlebusKit, tested): 55° camera from the south, ray onto the ground for taps,
  screen point of a cell, pan that keeps the ground under the finger, clamped zoom.
- `Map3D/RealityMap.swift` + `RealityMapView.swift` (RealityView, not on Mac Catalyst yet:
  `#if !targetEnvironment(macCatalyst)`): ground as one mesh with a texture of flat colours per
  terrain code; forest as one merged mesh of pyramids (cut trees left out, thinner smaller);
  woodcutter procedural (plate in the owner's colour, hut, cone roof, logs, stumps; taller per
  level); every other building a plate plus a camera-facing board with its 2D art; selection
  as a translucent slab. Pan, pinch, tap → `tapCell`; core camera commands and zoom buttons
  move the 3D camera.
- **Deviation**: the ground is flat colours, not the painted 2D chunks via
  `SKView.texture(from:)` — that needs an offscreen SKView with the terrain built and is the
  next step once the prototype runs. No bars, territories, area or ghost in 3D yet; the
  tooltip sits at the 2D position.
- Art request: `art/areas/apple-3d.md` (woodcutter USDZ: 2 × 2 m, ≤ 3 000 triangles, prompt).

### 23 accessibility (Schreib, 2026-12-17)
- Core (`apple/core/src/a11y.ts`): `Button.a11y` where the label alone says too little,
  set in one pass over the built view: market ± steps "Buy 10 Wood" / "Sell 1 Fish", the sell
  order ↑ "Sell Wood earlier" (browser title "Sell earlier"), the bell "News, 3 unread"
  (index.html aria-label "News" + the badge), and any label with good/building/people icons
  spoken with names ("Upgrade Wood 12"). Speed options get `a11y` "Speed 2 times". The map's
  label is a summary: "Map, 131 buildings, your Woodcutter level 2 selected, placing
  Sawmill". `fixtures.test.ts` checks that every button in every view says something in words.
- Swift: `CoreButton.spokenLabel` (a11y or label text) on every button; sheets already have
  navigation titles (headers for VoiceOver), panel and build menu titles are headers. New
  toasts are announced when VoiceOver runs.
- Dynamic Type: `RichTextView` scales with `@ScaledMetric(relativeTo: .body)`, so all rich
  text (panel, sheets, news, market rows) grows; top bar, build bar and zoom buttons are capped
  at `xxxLarge`. Texts set with a fixed `.font(.system(size:))` outside `RichTextView` do not
  grow yet (sheet subtitles, small notes) — moving them to text styles would touch many files;
  left until Milan has looked at the largest size.
- Reduce Motion: the trader ship no longer sails in, it is at the berth. Camera moves were
  already jumps, toasts only fade.
- Increase Contrast: `plebusMuted` becomes the text colour (dynamic `UIColor`).
- Hit targets: top-bar circles (34 pt) and speed segments (28 pt) get a 44 pt content shape
  without changing the layout.

### 24 App Store and TestFlight (Schreib, 2026-12-17)
- `apple/store/`: `metadata/en-US` and `metadata/de-CH` (fastlane deliver layout: name,
  subtitle ≤ 30, description, keywords ≤ 100, promotional text, release notes from the 2.0
  changelog fragments, support and privacy URL), `privacy.md` (App Privacy answers),
  `privacy-policy.md`, `review-notes.txt`, `age-rating.md` (4+), `screenshots.md` (7 shots,
  captions de/en, 6.9″ first, iPad later).
- `PrivacyInfo.xcprivacy` now declares what `privacy.md` says: Gameplay Content and Other User
  Content (the player name), not linked, no tracking, app functionality. Before it declared
  nothing, which did not match: the name and the game actions do go to the server.
- `apple/scripts/version.sh`: `CURRENT_PROJECT_VERSION` = `git rev-list --count HEAD`, written
  into `Config/Base.xcconfig` (BSD and GNU sed). `MARKETING_VERSION` comes from the
  Prüf-Session's `scripts/version.ts` (xcodegen, `Version.xcconfig`).
  `ExportOptions.plist`: `manageAppVersionAndBuildNumber` now false so those numbers are the
  uploaded ones. README TestFlight section updated.
- Store screenshots: `apple/scripts/shots.sh --store <dev-game-id>` (Release build, status bar
  9:41, launches with `-plebus.game <id>` → core `InitData.openGame` opens that game at once,
  nerd mode off; one shot per return press into `ui-shots/store/`).

### 25 robustness (Schreib, 2026-12-17)
- `GameConnection` (PlebusKit, tested with the fake clock):
  - `setReachable(Bool)`: no tries without a network, a try at once when it is back.
  - A socket that does not open within 10 s is given up (closed, next try after the backoff).
  - While a game is watched (login or game screen, set by `GameDriver` from the view),
    15 s without a message counts as dead → close and reconnect.
  - `onRetry(seconds)` → core event `{e:'reconnect', inMs}`: the offline banner reads
    "Connection lost, reconnecting in 4 s…" and counts down (the tick redraws once a second).
- `GameDriver`: a core exception on a server message is reported (`onError`) and skipped, the
  connection stays. Three within 10 s: the core is created again with the stored sessions
  and, if online, told so (it resumes its game with the stored token). `refresh()` pulls the
  view and the whole scene.
- App: `SystemWatcher` (new file) with `NWPathMonitor` → `setReachable`, and the memory
  warning → `ArtStore.dropCaches()` (decoded atlases, cells, icons; textures stay, nodes hold
  them) + core event `memoryWarning` (nerd mode: "Memory warnings" row in Client). Scene
  phase: not active → the 0.25 s tick stops, the SKView pauses; active again → tick, map,
  `refresh()`, and the connection tries at once if it was waiting.
- Camera: saved with the terrain key in UserDefaults at every gesture end; a cold start in
  the same game puts it back when the terrain arrives. The core's own centring on a new
  session still wins (as in the browser).
- Not done, on purpose: restoring the open sheet with `@SceneStorage`. The core owns what is
  open and starts fresh after a cold start; Swift opening a sheet would bypass it. Shoreline
  bitmaps of hidden chunks are not dropped on a memory warning (they are built once per map;
  rebuilding them on demand would mean changing `TerrainBuilder` — not worth the risk now).

### 26 measuring tools (Schreib, 2026-12-17)
- **One JS call per message**: the bundle entry (`apple/core/src/index.ts`) puts the new view
  and the scene delta into every output (`Output.view`, `.scene`), the delta against what it
  last handed out (full after a new map, `create` or `scene()`). `GameDriver` uses them and
  only calls `view()`/`scene()` when they are missing; a delta that does not fit (parts
  missing after merging) makes it fetch the whole scene once (`SceneView.isComplete`).
- **Measured in Node** (midgame at 120 min, 128 × 80, ~100 buildings): a state message of
  23 KB takes 0.9 ms in `server()` including the inlined view and scene; the output is 34 KB,
  of which the view is 5.9 KB and the scene delta 28 KB (almost all `buildings`).
- **Not done, on purpose: `view()` diffing.** The view is 6 KB and builds in 0.05 ms; the
  research book and the other overlays are only in it while open. The bulk is the scene's
  `buildings` array (sent whole every state). If Instruments shows `decode.output` or
  `map.buildings` as the cost, diffing buildings (only changed ones, by id) is the next step.
- App: `Log` (`Logger` categories net/core/map/ui instead of `print`) and `Measure.run(part)`
  (new file `App/Log.swift`): an `OSSignposter` interval "part" with the part name as message
  plus a sample in `PartTimes` (PlebusKit, tested): core calls, JSON decoding per kind, each
  map part in `MapScene.applyScene`, terrain build, shore painting per chunk (off main).
  Nerd mode gets the 2 s averages in `nerdClient.parts`; the core shows them as `⏱ part`
  rows in the Client section (amber > 4 ms, red > 8 ms).
- `apple/scripts/profile.sh`: Release build, simulator, Time Profiler + Points of Interest
  into `apple/build/profile-*.trace`; README section "Measuring".

### 27 more core tests (Schreib, 2026-12-17)
- New `apple/core/test/more.test.ts`; news (#22), village market and Upgrade free were
  already compared with the browser in `view.test.ts` / `flow.test.ts`.
- **Scene deltas**: the bot plays 120 states (10 game minutes, a warehouse every 40, selection,
  placing and cancel in between); after every state `scene(known)` merged over the last scene
  equals a full `scene()`. The first 25 states are the fixture `scenes-deltas.json` (buildings
  left out, wild plants and ground cut to three each, to stay at ~230 KB); PlebusKit replays it
  with `SceneView.merged(over:)` (`FixtureTests.testSceneDeltasMerge`). Merging is correct.
- **A newer server**: unknown message types, unknown fields in state/players/buildings, an
  unknown toast kind: nothing throws, the view stays the same.
- Quests (#25): Accept/No/Deliver send `questAccept`/`questDecline`/`questDeliver`, progress
  12 / 30 = 0.4, emergency text and icon, Deliver off with an empty store.
- Village (#24): its buildings have the village colour, no bar, no status; the tip
  "House · village of Lindenau". Opponent (#19): game description, nerd section with the plan
  ("thinking" without one).
- **Found and fixed in the core**:
  - A news kind the app does not know (newer server) gave `icon: undefined`; Swift's
    `NewsEntry.icon` is a non-optional String, so the **whole AppView would not decode** and
    the screen would freeze. Now 📰. (The browser would show "undefined"; not changed there.)
  - "Upgrade free" from a stale button (master builder used meanwhile, before the next render)
    still sent `upgrade` with `free: true`; now ignored unless the master builder is ready.
- Found, ported as is (the browser does the same): the territory key includes `world.nextId`,
  which the client never gets (always 0), so it only reacts to changed area sizes. A
  demolished and a new warehouse covering exactly as many cells in one state would leave the
  old outline until the next change. Harmless in practice.

### 28–30 bugs from Milan (#105–#107, 2026-12-17)
- [x] 28 resource bar (landscape): three glass containers instead of one around the scroll
  view; the goods row is clipped at its own edges, the name keeps its width (max 150 pt).
  Checked in the simulator: chips end before the speed control and stay behind "Test" when
  scrolled. The bell's count is readable in landscape too (rest of #94).
- [x] 29 build menu: plain `Grid` instead of `LazyVGrid`, columns like `.adaptive(minimum: 104)`
  from the measured width. Checked: Workshops scrolls to the full last row (Bookbindery).
- [x] 30 research detail: the Research button in its own section. Checked 2026-12-17 in a grown
  local game (Trade league): the cost card has four round corners, the button stands apart.
- Screenshots `ui-shots/app/28-*.png`, `29-*.png`.

### #97 2.0 on the iPhone, looked at (2026-12-17, simulator against dev)
- [x] New game: "Computer opponent" None/Easy/Medium/Hard and the new hint; login shows
  "… · easy computer opponent · Duke Heinrich (bot, easy)"; the opponent is in the players row.
- [x] Village on the map: six level-2 buildings in the village colour, its area outlined, no
  bars. The long-press tip vanishes with the finger, so it is checked by a core test
  (`world.test.ts`: colour, no bars, area, "House · village of …").
- [x] Bell with "2", news sheet: quest offer (Accept / No), milestone of the opponent; Accept →
  "0 / 40 Fish", progress bar, Deliver; Deliver → "5 / 40", Deliver disabled at 0 in store;
  the Warnings switch goes off and on through the server.
- [x] Village trader in the market and "Upgrade free" (2026-12-17, grown local game, see
  below): "Trader of Eichstetten" after the goods with status, reputation 100/100, master
  builder, needed goods; "Upgrade free · master builder" in the panels of house, library and
  harbor market.
- Screenshots in `ui-shots/app/97-*.png` (390 px wide, not committed).

### 18 news count on the bell (#94, 2026-12-17)
- The count was an overlay outside the glass and ended up behind it (the
  `GlassEffectContainer` draws its glass over overlays). Now it is part of the button's label,
  like the bell symbol (`TopBar.circleButton(badge:)`). Checked in the simulator against dev:
  "2" readable in front of the bell, gone after opening the news; the news sheet looks right.
  Landscape uses the same button, but had no unread news at the time of the check.

### Screens never tried before (2026-12-17, simulator, grown local game)
- How: `apple/scripts/grow-game.ts` (the balancing bot) grows a game (island, seed 4242, 90 min: 455 residents, library 4,
  harbor market, reputation 100) and writes it as a running game; a local server
  (`PORT=8090 DATA_DIR=… node server/src/main.ts`) continues it, the debug app connects with
  the launch argument `-plebus.url ws://127.0.0.1:8090/ws` (new, `#if DEBUG` only) and the
  session is put into the simulator's defaults. No game on dev or prod was touched.
- [x] Research book (#87): library header, upgrade costs live (red until affordable), levels
  row, workshops/harbor/caravan/improvements with researched/available/locked, detail pushed.
- [x] Market (#88): trader status, per good buy/sell steps, auto-sell switch, keep/max, order
  #1…#n with ↑, village trader, trade log with totals, footer.
- [x] Statistics, pause menu, encyclopedia (#89): encyclopedia loads from dev
  ("Encyclopedia 2.0.0-dev.257") about 1 s after the menu closes; victory sheet "You win!
  Reached 400 people after 1 h 35 min of play" (goal set in the save), Play on.
- [x] Nerd mode (#90): client/game/economy sections; 58–60 fps, 3800 nodes, core call
  0.1–1 ms, 28 KB per update at 5/s (≈146 KB/s).
- [x] Offline banner (#86): "Connection lost, reconnecting…" when the server stops, back by
  itself when it returns (Reconnects 1).
- Fixed on the way:
  - Costs broke the line between an icon and its amount ("🧱" at the end of one line, "60" on
    the next): a word joiner after every icon that a number follows (`RichText.text`).
  - The reputation bar was red (`plebusBad`); now the browser's `.rep-bar` colour #c9b48a.
  - The keep/max/reserve number fields were solid black boxes (`.roundedBorder` in dark
    mode); now a soft fill like the other controls.
  - The menus showed "Version 1.8.1" (a fixed `MARKETING_VERSION`), while the app has develop
    up to v2.0.0-dev.257: `apple/scripts/version.ts` (run by xcodegen as `preGenCommand`)
    writes `Config/Version.xcconfig` (not committed) with `MARKETING_VERSION` = the version
    this leads to (2.0.0, numbers only for the App Store) and `PLEBUS_VERSION_LABEL` = the
    newest dev tag the branch contains (2.0.0-dev.257, like the dev server), else "2.0.0-dev".
    Info.plist `PlebusVersionLabel` → main and pause menu. Needs `git fetch --tags`.
- Not changed: the camera may show up to 80 % beyond the map edge (`Camera.clamp`, on purpose
  so edge buildings can be moved above the panel); "#1" of the auto-sell order stands alone
  in its row like in the browser.
- Screenshots `ui-shots/app/87-*`, `89-*`, `90-*`, `86-*`, `97-*`, `30-*`, `fix-*`,
  `version-pausenmenue.png`.

### Speed control slides (Milan, 2026-12-17, #86)
- [x] 1× 2× 5× in the top bar: tap one, or hold and slide the finger across them; the speed
  under the finger lights up while sliding (selection haptic per step) and is sent once when
  the finger lifts; lifting beyond the ends picks the first/last. Pause stays a plain button.
  Checked in the simulator: tap 5×, slide 5× → 1×, slide 1× → 5× ending outside the capsule,
  tap 2×; the map does not pan while sliding. The browser has no slide (phone only).

### 31 offline play (Schreib, 2026-12-17, #108)
- [x] Server refactor, no behaviour change: `SaveStorage` interface (`server/src/save-storage.ts`,
  with `newSaveId`; `saves.ts` re-exports it), `SaveStore` implements it, `Lobby` takes it.
  Ids via `setIdSource()` in `game-server.ts`; the default is the global Web Crypto
  `crypto.randomUUID()` (same as `node:crypto`'s in Node 24), so `main.ts` needs no setup and
  lobby/game-server import no `node:*`. Server tests, typecheck and `smoke.sh` green.
- [x] `apple/local-server/` → `apple/Plebus/Resources/plebus-server.js` (`npm run build:core`
  builds both bundles): `PlebusLocalServer.create/connect/message/disconnect/tick/saveAll/drain`.
  Different from the task text: store ops carry the file content as text,
  `{dir:'saves'|'running', save:id, json}` / `{dir, delete:id}`, and `create` takes
  `{saves:[{id,json}], running:[{id,json}], uuidSeed}`; `drain` also returns the server's `log`
  lines. Saves are kept as JSON text inside, so a save never shares objects with a running game.
  Ids: UUID-shaped from a seeded generator (JavaScriptCore has no Web Crypto), seed random per
  launch. Running games are saved every 10 s of ticks, like the server. 10 tests: game flow,
  ticks, save/load round trip, restart with the old token, the bot plays, bundle up to date,
  free of `node:`/`process.`, runs as a plain script without `crypto`.
- [x] PlebusKit: `LocalServerHost` (creates the server from the files, ticks every 200 ms while
  active, nothing in the background + `saveAll`, delivers answers on the next turn — never back
  into the core while it is still sending), `LocalServerTransport` (open on the next turn),
  `LocalServerBridge`, `FileSaveStore` (`Documents/saves|running/<id>.json`, atomic writes,
  only file-safe ids). `ServerChoice.offline` (manual base = prod's website). `SessionStore`
  keeps the offline sessions apart (`plebus.offline.known/current`): the core forgets a token
  its server does not know, which must not cost the prod session; `onlineServer` remembers
  where "Play online" goes. `GameDriver.onServer`. 11 new Swift tests (fake bridge, real files,
  GameConnection over the local transport).
- [x] Core: main menu button "Play offline" (`main.offline`) / on the own server "Play online"
  (`main.online`), subtitle "Offline: your own games on this device.", "Your running games";
  `Output.server` asks Swift to switch; offline banner offers "Play offline"
  (`AppView.offlinePlay`) once the server stayed away 10 s (at start or later; never on the
  own server); new game on the own server defaults to a Medium opponent (still choosable);
  `help.failText` "The encyclopedia needs a connection." (Swift shows it when the page fails).
- [~] App: `Bridge/JSLocalServer.swift` (second JSContext), `AppModel` (offline transport, host
  kept while offline, saved and dropped when leaving, ticks follow the scene phase, network
  state ignored offline), main menu row, banner button, encyclopedia failure overlay. **Not
  compiled** (no Xcode here).

### 33 sound (Schreib, 2026-12-17, #37)
- [x] Ported from `origin/develop` (9e11072, `client/src/sound.ts`) **before** develop reached
  `app/iphone` (Milan: the other sessions are paused). Not merged: the Schreib-Session only
  merges `app/iphone`. Until the NUC session merges develop, the MP3
  `client/src/assets/audio/ambient-where-sunlight-meets-the-sea.mp3` is not in this branch:
  the app logs "ambient track missing" and stays silent, nothing else breaks.
- [x] Core: pause menu "Sound: on"/"Sound: off" right after nerd mode (`menu.sound`), store op
  `{set:'sound'}`, `InitData.sound` (default off), `AppView.sound`. 3 tests, fixtures.
- [x] PlebusKit: `StoreOp.sound`, `SessionStore.sound` (`plebus.sound`), `InitData.sound`.
  Also fixed: `InitData.encode` did not write `local` (#108), so the core never knew it was
  on the own server; now encoded and tested in the JSON.
- [~] App: `Audio/AmbientPlayer.swift` (`AVAudioPlayer`, loops, fade 0 ↔ 0.35 over 1.5 s with
  `setVolume(_:fadeDuration:)`, pause after the fade, `.ambient` session), driven from
  `AppModel` (view's `sound` + scene phase), speaker symbol in the pause menu. Not compiled.

### 37 right click stops placing (Schreib, 2026-12-17, Milan)
- [x] Core event `rightClick` = the browser's `onCancel` (plant mode → placing → selection, menus
  stay). 2 tests. The Esc cascade (`cancel`) is unchanged.
- [~] `MapScene`: right click now sends `rightClick`; on Mac Catalyst it comes from a
  `UIContextMenuInteraction` that returns no menu (`RightClickCatcher`), because the
  secondary-button tap apparently never fired there. iPad keeps the tap. Not compiled.

### 36 keyboard shortcuts get lost (Schreib, 2026-12-17, Milan)
- [x] Cause: keys reached the core only through SwiftUI focus (`.focusable()` + `.onKeyPress`);
  after a click on the map, a button or a closed sheet nothing had the focus and Catalyst beeped.
- [x] Key rules moved to PlebusKit `GameKeyNames` (browser names; Command/Control/Option keep
  the key for the system), 2 Linux tests; `GameKeysModifier` uses it.
- [~] `Input/PlebusApplication.swift`: `UIApplication` subclass, `NSPrincipalClass` in
  `project.yml` (run `xcodegen`). `sendEvent` takes game keys before the focus: only while a
  game is on screen and no `UITextField`/`UITextView` is first responder; taken presses (and
  their release) are not passed on, so no beep. The SwiftUI modifier stays as fallback. Not
  compiled. Unsure API: whether SwiftUI's app lifecycle honours `NSPrincipalClass` — if not,
  `PlebusApplication.sendEvent` is never called (breakpoint) and the old focus path still works.

### 35 settings with interface size (Schreib, 2026-12-17, Milan)
- [x] Core: overlay `settings` (`SettingsView`): "Interface size" 75/100/125/150/200 %
  (`settings.uiScale:<n>`, store op `uiScale`, `InitData.uiScale`, `AppView.uiScale`), "Frame
  rate", "Sound", "Nerd mode", "Map renderer" (nerd only), "Done". Opened with "Settings" in the
  main menu (`main.settings`) and the pause menu (`menu.settings`), and ⌘, in the menu bar
  (`settings.open`); closing goes back to the pause menu when it came from there. Esc closes,
  game keys do nothing while open. Frame rate, sound, nerd mode and renderer **left the pause
  menu** (their button ids stay `menu.*`). App only: the browser has no settings page.
  6 tests, fixture `appview-settings`, existing tests moved to the settings.
- [x] PlebusKit: `SettingsView`, `Overlay.settings`, `StoreOp.uiScale`, `SessionStore.uiScale`
  (`plebus.uiScale`), `CommandsView.settings`. 2 tests.
- [~] App: `SettingsSheet.swift`; `ScaledLayer`/`uiScaled` (lay out at size ÷ scale, then
  `scaleEffect` from the top-left) on the game HUD (not the map), the tooltip, the menu screens,
  sheets, the inspector, toasts and the offline banner; ⌘, in the app menu; UI test step 9 now
  goes through the settings. Not compiled.

### 38 map fade-in (Schreib, 2026-12-17, Milan)
- [x] PlebusKit `ReadyGate` (count jobs per round, open once, 4 s timeout), 3 tests.
- [~] `TerrainBuilder` reports the shore chunks to the gate (each after its sprites are in),
  `MapScene` drives `AppModel.mapReady`, `MapView` covers the map (app background + spinner,
  `map.loading`) and fades it out. UI test waits for the cover to go. Not compiled.

## Not verified / needs the Mac
- 38 map fade-in: start a game on a Large/Huge map on the Mac: dark map area with a spinner
  (HUD visible), then the complete map fades in, no beach drawn chunk by chunk. Same after
  loading a save. Nerd ⏱ `map.shore` shows how long the coast takes; if the cover stays ~4 s
  every time, the gate is not told (check `shoreGate` in `TerrainBuilder.addShore`).
- 35 settings (Mac on a 4K screen, iPad, iPhone):
  - Main menu → Settings → sheet with Interface size, Frame rate, Sound, Nerd mode → Done → main
    menu. In a game: pause menu → Settings → Done → back in the pause menu. ⌘, opens it too.
  - Interface size 150 %/200 %: top bar, panel, build bar, build menu, sheets, sidebar, toasts
    are bigger; **text must stay sharp** (if blurry, `scaleEffect` rasterizes: then try
    `.drawingGroup()` off / report); taps hit what they show; the map is not scaled; the layout
    switches to the phone layout when the scaled window gets narrower than 700 pt. 75 % smaller.
    Restart: kept.
  - The pause menu no longer has nerd mode, sound or frame rate; nerd mode via Settings still
    shows the nerd panel; N still toggles it.
- 36 keys (Mac, and iPad with keyboard): in a game click the map, then a panel button, open and
  close research (R, R), click the build bar, then press 1, 1, R, Esc, Space, U, P: every key
  works, **no macOS error sound**. Pause menu save name: typing "rpm 1" types it, nothing else
  happens. ⌘S, ⌘N, ⌘Q still work. Main menu: Space/Return still press focused buttons.
  Breakpoint in `PlebusApplication.sendEvent` must hit (else `NSPrincipalClass` is ignored).
  Full screen (Milan): Esc used to leave full screen because the game never got it. Now, in a
  game, Esc goes to the core (closes menus, stops placing) and must **not** leave full screen;
  outside a game (main menu) Esc stays the system's and still leaves it.
- 37 right click (Mac): 1, 1 → woodcutter ghost follows the mouse → right click on the map →
  ghost gone, nothing built, no context menu appears. Select a building → right click →
  deselected. iPad with a mouse: the same. If the Mac still does nothing, the context-menu
  delegate is not called: check `view.addInteraction` on the SKView in `MapScene.didMove`.
- 33 sound (#37), after develop is merged (the MP3 must be in `client/src/assets/audio/`):
  - Menu → "Sound: off" → tap → "Sound: on", music fades in; tap again → fades out.
  - iPhone silent switch on → silent; a podcast in another app keeps playing alongside.
  - Background → stops; foreground → plays on. Restart → still on (remembered).
  - Compiles: `AmbientPlayer` (`@MainActor`, `AVAudioSession.setCategory(.ambient)`).
- 31 offline play (#108), iPhone in airplane mode (or the Mac's Wi-Fi off for the simulator):
  - Compiles: `JSLocalServer.swift` (new file in `Bridge/`, picked up by `project.yml`),
    `EncyclopediaSheet` navigation delegate (`MainActor.assumeIsolated` in the coordinator),
    `OfflineBanner` now takes `model` and `play`. `plebus-server.js` must be in the app bundle.
  - Start the app offline → after 10 s the banner shows "Play offline" → tap it → main menu
    says "Offline: your own games on this device." → New game (opponent preselected Medium) →
    place the main base, build; the opponent settles and builds too.
  - Save → quit the app (swipe away) → start again (still offline, it starts on the own server)
    → Continue resumes the running game; Load lists the save and loads it.
  - Background: home button, wait a minute, back: the game time did not move on.
  - Encyclopedia while offline: "The encyclopedia needs a connection." with the wifi.slash icon;
    online again, reopening loads the page.
  - Back online: main menu "Play online" → prod/dev games are listed again and "Continue" of
    the online game still works (offline sessions are kept apart).
  - Files: `Documents/saves/*.json`, `Documents/running/*.json` (Xcode → Devices → download
    container). Console.app category `server` shows the server's log lines.
  - Speed: nerd mode ⏱ rows `server.tick`, `server.drain` (should stay a few ms on a large map).
- 22 (iPhone simulator, nerd mode on → pause menu → Map renderer → 3D (prototype)):
  - Compiles: RealityKit APIs used — `RealityView`, `PerspectiveCamera`, `DirectionalLight`,
    `MeshDescriptor` + `MeshResource.generate(from:)`, `generateCone`/`generateCylinder`,
    `TextureResource(image:options:)`, `UnlitMaterial.blending`, `BillboardComponent`.
  - The map shows: ground colours the right way round (if upside down, swap the v values in
    `makeGround`), forest pyramids where the 2D forest is, woodcutters as huts, others as
    boards with their art.
  - Pan, pinch, tap select the building under the finger (if taps are off sideways, the
    camera's field of view may be horizontal — check `PerspectiveCameraComponent`'s fov
    orientation against `GroundCamera.fov`, which is vertical).
  - Build a woodcutter in 3D (tap, confirm): it appears as a hut; fps in nerd mode.
  - Switch back to 2D without restart; nerd mode off also returns to 2D.
- 24: `apple/scripts/shots.sh --store <id>` with a running dev game (the game opens by itself,
  no nerd panel, status bar 9:41); `apple/scripts/version.sh` on macOS (BSD sed) then an
  archive shows the numbers in Organizer; App Store Connect accepts the privacy manifest.
- 23 (Accessibility Inspector / VoiceOver in the simulator):
  - Main menu → new game or join → build a woodcutter with VoiceOver only: every button is
    read with words (market: "Buy 10 Wood"; bell: "News, 3 unread"; speed: "Speed 2 times");
    the map reads "Map, … buildings, your Woodcutter level 1 selected".
  - Largest text size (Settings → Accessibility → Larger Text, max): panel, news, market and
    pause menu grow and stay usable; the top bar stops growing at xxxLarge.
  - Reduce Motion on: the trader's ship appears at the berth without sailing in.
  - Increase Contrast on: muted text turns bright.
  - The 44 pt hit areas (`contentShape(… .inset(by: -5/-8))`) really catch taps just outside
    the drawn circle/segment, without stealing taps from the neighbour.
- 26 (please write the numbers here):
  - Compiles: `OSSignposter.beginInterval("part", id:, "\(part, privacy: .public)")` in
    `App/Log.swift`, the `Measure.run` closures in `MapScene.applyScene` (implicit self in
    non-escaping closures), the signpost in the detached shore task.
  - Nerd mode in a big dev game: the `⏱` rows appear and move; note `core.server`,
    `decode.output`, `map.buildings` while panning.
  - `apple/scripts/profile.sh 60` runs (xctrace flags: `--instrument 'Points of Interest'`,
    `--device <udid>`, `--launch -- app args`); the trace shows the "part" intervals.
  - Before/after: JS time per state (`core.server` + `decode.output` now vs. the old
    `core.server` + `core.view` + `core.scene` + their decodes) — one number each into STATUS.
- 25 (iPhone simulator against dev):
  - Background the app (home gesture) for a minute, come back: the map moves again at once,
    toasts and countdowns are right, no doubled tick (watch the nerd panel's Updates).
  - Mac Wi-Fi off while in a game: the offline banner counts down ("reconnecting in 2 s…",
    then 4, 8 …); Wi-Fi on: it reconnects at once (not after the countdown) and the game is
    back.
  - Network Link Conditioner "100% Loss": after ~15 s the app counts the connection as dead
    and reconnects (banner appears); back to normal: it comes back by itself.
  - Debug → Simulate Memory Warning with nerd mode on: "Memory warnings 1" in Client;
    buildings and icons still draw (images are made again).
  - Zoom and move the map, kill the app in the app switcher, start it again and continue the
    game: the camera is where it was.
  - `Network` framework import: compiles (`NWPathMonitor`, no entitlement needed).
- 19 (Mac, destination "My Mac (Mac Catalyst)": `xcodebuild -scheme Plebus -destination
  'platform=macOS,variant=Mac Catalyst' build`):
  - Builds for Catalyst at all (frameworks: JavaScriptCore, SpriteKit, WebKit, GameController
    exist there; `UIImpactFeedbackGenerator` is a no-op).
  - Starts against dev (`-plebus.server dev` as launch argument in the scheme), main menu,
    new game, login, a game played with mouse and keyboard: build (click builds at once),
    panel, market, news.
  - Window from small (480 × 560: phone layout) to full screen (wide layout, sidebar).
  - Menu bar items enable/disable with the screen (New Game only on the main menu, Pause only
    for the host) and do what they say; ⌘S opens the pause menu.
- 20 (iPad Pro 13″ and iPad mini simulators):
  - Portrait and landscape: panel on the right, top bar in one row, build bar centred; play a
    game: build, select, upgrade.
  - Split View / Stage Manager: shrink the window below ~700 pt → phone layout (three top-bar
    rows, panel from below); widen → wide layout; nothing cut off, map keeps working.
  - S / R / M / bell open a sidebar on the right; the map stays usable beside it; its ✕ and
    closing the column close it in the core too (open it again with the key/button). In a
    narrow window they are sheets again.
  - Watch for the inspector over the panel column (both on the right): if it looks crowded,
    the panel could move left while the sidebar is open.
- 21 (iPad simulator with the Mac keyboard and mouse; Simulator → I/O → Input → send
  keyboard/pointer to device):
  - Every key: R/M open and close research/market (with a library / trade post), S stats, I
    news, E encyclopedia (Esc closes it), B folds the build bar, 1 then 1 picks the woodcutter,
    U/P/Delete on a selected building (Delete twice demolishes), Space pauses (host), + − zoom
    around the centre, H centres, N nerd mode. Keys must do nothing while typing a save name.
  - Esc cascade: plant mode → build menu → placing → selection → pause menu → closes it.
  - The focus: keys must work right after start and after a sheet closes (`.focusable()` +
    `@FocusState` in `GameKeysModifier`; if keys are dead, focus is the suspect).
  - Hover: tooltip follows the mouse over buildings; while placing the ghost and the area
    (woodcutter reach) follow the pointer; a click builds at once.
  - Right click cancels placing / deselects. Scroll wheel and two-finger trackpad scroll zoom
    around the pointer — check the direction (scroll down = zoom out, like the browser).
  - Key hints (small grey letters, e.g. "Pause P" in the panel) only with a keyboard;
    disconnecting it hides them, the pause menu switches Controls ↔ Touch.
- 2.0 (news, quests, village market, Upgrade free, opponent): compiled for the device,
  `swift test` and all fixtures green, installed on the iPhone "iP17" — **not looked at** yet
  (the simulator hung under load). Please check: bell and badge in the top bar (portrait is
  now four round buttons wide), the news sheet, the village section in the market.
- 04–15: compiled and run in the iPhone 17 Pro Max simulator against **dev** (2026-12-16):
  main menu, server switch, new game, login, main base, build menu, woodcutter by two taps,
  panel, statistics, pause menu, landscape. Research, market, encyclopedia, victory, nerd
  mode and offline banner tried 2026-12-17 (above). Not tried yet: the UI tests
  (`scripts/test.sh`).
- The texts moved into the core (2026-12-16) are compiled and covered by `swift test` and the
  fixtures, but not looked at in the simulator: it hung under heavy load on the Mac.
- 03: `URLSessionWebSocketTransport` against a real server (only the fake is tested).

## Decisions by Milan (2026-12-17, Schreib-Session)
- Privacy policy at `/privacy/`: written as `client/privacy/index.html` (English + German, a
  Vite page like `/admin/`, public), `privacy_url.txt` points there. This is a client change on
  `app/cloud` on Milan's request; it reaches develop with the app branch.
- App Review uses the server the app is developed against: **dev**
  (plebus-dev.milan-kostic.ch); `review-notes.txt` says so. The review build must default to dev
  then (today the app defaults to prod; the hidden switch or `-plebus.server dev` picks dev) —
  to decide when archiving the first TestFlight build.

## Decisions by Milan (2026-12-16/17, answered in the NUC session)
- **`UIRequiresFullScreen` removed** (17.12.2026): windows may be resized (iPad Split View,
  Stage Manager, Mac). No effect on the iPhone.
- **Mac app = Mac Catalyst** (proposal of the NUC session, 17.12.2026, see task 19).
- **Offline play in the iPhone milestone** (17.12.2026), before the App Store release: task 31
  (#108), the real server runs in the app's JavaScriptCore.
- **Two roles**: Schreib-Session (cloud, `app/cloud`) writes, Prüf-Session (Mac, `app/iphone`)
  builds and checks; the NUC session merges `app/cloud` into `app/iphone` (`AUFTRAG.md`).
- **iOS 26 only**, Liquid Glass without fallback — done in f85ee23. (`PlebusKit/Package.swift`
  may stay at `.iOS(.v18)`: it has no UI; raise it only if something needs iOS 26 APIs.)
- **Move the remaining static texts into the core** — done 2026-12-16. New fields in view.ts ↔
  PlebusKit: `AppView.offlineText`, `help.title`/`help.external`, `PanelView.owner.label`
  (name + " (you)"), `StatsView.residentsLabel`, `MarketView.labels` (have, offer, keep, max,
  all), `GameHud.zoom.zoomIn/zoomOut`, `GameHud.mapLabel`, `GoodGroup.state` (open/closed),
  speed option `title` ("Speed 2×"), `NewGameView.previewLabel`, `ColorSwatch.label`
  ("Colour red"; the names are new, the browser's swatches have no label).
  Still in Swift, on purpose: Cancel/Done (system labels); "The game core stopped" (shown when
  the core itself failed, so it cannot come from there); the hidden prod/dev server dialog
  ("Server", "(current)": a developer tool, not part of the game).

## Questions for Milan
- (#101) Is the App Store name "Plebus" free? Milan does not know yet: check when creating the app record in App Store Connect.
-
