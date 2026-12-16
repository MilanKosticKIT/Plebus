# Status — iPhone app (milestone "Apple App iPhone 17 Pro Max")

Updated by every session that works on `app/iphone`. Newest notes first in each task.
Legend: [ ] open · [~] written, not verified (e.g. Swift not compiled) · [x] done and verified.

| # | Ticket | Task | State |
|---|---|---|---|
| 01 | #77 | skeleton | [~] |
| 02 | #78 | core (TypeScript) | [x] |
| 03 | #79 | PlebusKit | [x] |
| 04 | #80 | app glue | [~] |
| 05 | #81 | menus | [ ] |
| 06 | #82 | terrain + camera | [~] |
| 07 | #83 | map objects | [~] |
| 08 | #84 | building | [ ] |
| 09 | #85 | panel | [ ] |
| 10 | #86 | top bar | [ ] |
| 11 | #87 | research | [ ] |
| 12 | #88 | market | [ ] |
| 13 | #89 | stats, menu, encyclopedia | [ ] |
| 14 | #90 | nerd, tooltips | [ ] |
| 15 | #91 | polish | [ ] |
| 16 | #92 | Mac tests | [~] |
| 17 | #93 | Mac setup | [ ] |

## Notes per task

### 01 skeleton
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

## Not verified / needs the Mac
- 01: `xcodegen` and the first app build.
- 04–15: no Swift of the app target is compiled (no SwiftUI/UIKit/SpriteKit on Linux).
- 03: `URLSessionWebSocketTransport` against a real server (only the fake is tested).

## Questions for Milan
-
