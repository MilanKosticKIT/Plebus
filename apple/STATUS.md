# Status — iPhone app (milestone "Apple App iPhone 17 Pro Max")

Updated by every session that works on `app/iphone`. Newest notes first in each task.
Legend: [ ] open · [~] written, not verified (e.g. Swift not compiled) · [x] done and verified.

| # | Ticket | Task | State |
|---|---|---|---|
| 01 | #77 | skeleton | [~] |
| 02 | #78 | core (TypeScript) | [x] |
| 03 | #79 | PlebusKit | [ ] |
| 04 | #80 | app glue | [ ] |
| 05 | #81 | menus | [ ] |
| 06 | #82 | terrain + camera | [ ] |
| 07 | #83 | map objects | [ ] |
| 08 | #84 | building | [ ] |
| 09 | #85 | panel | [ ] |
| 10 | #86 | top bar | [ ] |
| 11 | #87 | research | [ ] |
| 12 | #88 | market | [ ] |
| 13 | #89 | stats, menu, encyclopedia | [ ] |
| 14 | #90 | nerd, tooltips | [ ] |
| 15 | #91 | polish | [ ] |
| 16 | #92 | Mac tests | [ ] |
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

## Not verified / needs the Mac
- 01: `xcodegen` and the first app build.

## Questions for Milan
-
