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
| 19 | #95 | the app on the Mac | Schreib | [ ] |
| 20 | #96 | the app on the iPad | Schreib | [ ] |
| 21 | #98 | keyboard, mouse, hover | Schreib | [ ] |
| 22 | #99 | 3D preparation, RealityKit prototype | Schreib | [ ] |
| 23 | #100 | accessibility | Schreib | [ ] |
| 24 | #101 | App Store, TestFlight texts | Schreib | [ ] |
| 25 | #102 | robustness | Schreib | [ ] |
| 26 | #103 | measuring tools | Schreib | [ ] |
| 27 | #104 | more core tests | Schreib | [ ] |
| 28 | #105 (bug) | resource bar slides over/under the controls | Prüf | [x] |
| 29 | #106 (bug) | build menu cuts off its last row | Prüf | [x] |
| 30 | #107 (bug) | research detail: square corners above the button | Prüf | [x] |
| 31 | #108 | offline play: game server inside the app | Schreib | [ ] |
| 32 | #109 | manage news like Anno: show/receive filters, delete (after the browser) | Schreib | [ ] |
| 33 | #37 | sound on/off, ambient track (after the browser, MR !96) | Schreib | [ ] |
| 34 | #110 | research book button in the top bar (after the browser) | Schreib | [ ] |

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

## Not verified / needs the Mac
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
-
