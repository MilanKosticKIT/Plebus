# Plebus for iPhone

Native iPhone app with the features of the browser client (`main`, 1.8.1). First device:
iPhone 17 Pro Max. Plan: [`PLAN.md`](PLAN.md), progress: [`STATUS.md`](STATUS.md).

## Architecture in one paragraph

The client logic of the browser (screens, what a tap does, every text, panel rows, build
menu, research book, market, statistics, nerd mode) lives in a **TypeScript core**
(`apple/core`) that imports the game rules from `shared/src` and turns server messages and
player events into plain JSON view models. It is bundled into
`Plebus/Resources/plebus-core.js` and runs in **JavaScriptCore**. The Swift package
**PlebusKit** (Foundation only, builds and tests on Linux) holds the WebSocket connection with
reconnect, session storage, the bridge protocol and the `Codable` mirror of the view models.
The **app target** (`Plebus/`) only draws: SwiftUI for menus and the HUD, SpriteKit for the
map. No game logic in Swift.

For offline play (#108) the real lobby and game server (`server/src`, via `apple/local-server`)
are bundled into `Plebus/Resources/plebus-server.js` and run in a second JavaScriptCore
context; `LocalServerTransport` stands in for the WebSocket, so the core does not notice.

## Build on a Mac

1. `brew install xcodegen` (once).
2. `cp apple/Config/Local.xcconfig.example apple/Config/Local.xcconfig` and set your team id
   (Xcode → Settings → Accounts, or developer.apple.com → Membership). Simulator builds need
   no team.
3. `cd apple && xcodegen && open Plebus.xcodeproj`.
4. Scheme **Plebus**, destination *iPhone 17 Pro Max* (simulator) or the connected iPhone; Run.
5. Command line:
   ```sh
   xcodebuild -project apple/Plebus.xcodeproj -scheme Plebus \
     -destination 'platform=iOS Simulator,name=iPhone 17 Pro Max' build
   ```
6. After changing `apple/core`, `apple/local-server` or `server/src`: `npm run build:core` (needs
   Node 24; it builds both bundles, which are committed, so this is only needed after a change).

The painted art is the browser's own `client/src/assets/*.webp`, copied into the app as the
folder `assets/` (a folder reference in `project.yml`); iOS decodes WebP natively.

### Server

The app talks to prod (`wss://plebus.milan-kostic.ch/ws`) by default. Long-press the version
text in the main menu to switch to dev (`wss://plebus-dev.milan-kostic.ch/ws`). The launch
argument `-plebus.server dev` does the same (UI tests use it). **Never build or start games on
prod for testing.**

## Tests

| What | Command | Where |
|---|---|---|
| core (TypeScript) | `npm test`, `npm run typecheck` | any machine with Node |
| bundle up to date | `npm run build:core` (a test fails when it is stale) | any |
| PlebusKit | `cd apple/PlebusKit && swift build && swift test` | Linux or Mac |
| app + UI tests | `apple/scripts/test.sh` | Mac only |
| screenshots | `apple/scripts/shots.sh` | Mac only |
| profiling | `apple/scripts/profile.sh [seconds]` | Mac only |

The core tests write JSON fixtures into `PlebusKit/Tests/PlebusKitTests/Fixtures/`; the
Swift tests decode every one of them, so the two sides of the contract cannot drift apart.

## Measuring (#103)

- **Nerd mode** (pause menu → Nerd mode): the Client section lists `⏱ <part>` rows, the
  average milliseconds of the last 2 s per part, slowest first (amber over 4 ms, red over
  8 ms): `core.server` / `core.event` / … (the JS call), `decode.output` / `decode.view` /
  `decode.scene` (JSON → Swift), `map.buildings`, `map.forest`, `map.ore`, `map.wilds`,
  `map.territories`, `map.overlays`, `map.terrain`, `map.shore` (per chunk, off the main
  thread). Updates/s and KB/s are in the same section.
- **Instruments**: `apple/scripts/profile.sh 60` builds Release for the simulator, launches
  it against dev and records 60 s of Time Profiler plus Points of Interest into
  `apple/build/profile-<time>.trace`. Open it (`open apple/build/profile-*.trace`), pick the
  Points of Interest track: every interval is named `part`, its message is the part name
  above, so you can filter for e.g. `map.buildings` and see the time per call. Play a while
  (pan, zoom, open sheets) during the recording.
- **Logs**: `Logger` categories `net`, `core`, `map`, `ui` under the app's bundle id
  (Console.app → filter by subsystem `ch.milan-kostic.plebus`).
- One JS call per message: the core's output carries the new view and scene delta
  (`CoreOutput.view`, `.scene`); `view()`/`scene()` are only for the first load.

## App icon

Until a painted icon exists (`art/areas/apple-app.md`), the icon is the browser's favicon
motif. `node apple/scripts/icon.ts` rasterises `apple/art/icon.svg` into
`Plebus/Resources/Assets.xcassets/AppIcon.appiconset/icon-1024.png` (already committed).
On a Mac the SVG can also be rendered with `qlmanage -t -s 1024 -o . apple/art/icon.svg`.

## TestFlight

Needs the paid Apple Developer Program and an App Store Connect app record "Plebus" with the
bundle id `ch.milan-kostic.plebus` (create it once on appstoreconnect.apple.com).

```sh
apple/scripts/version.sh    # build number = commit count (the version comes from scripts/version.ts)
cd apple && xcodegen
xcodebuild archive -project Plebus.xcodeproj -scheme Plebus -configuration Release \
  -destination 'generic/platform=iOS' -archivePath build/Plebus.xcarchive
xcodebuild -exportArchive -archivePath build/Plebus.xcarchive \
  -exportOptionsPlist ExportOptions.plist -exportPath build/export
```

`ExportOptions.plist` uses `method = app-store-connect` and `destination = upload`, so the
export uploads the build to App Store Connect. Signing is automatic with the team from
`Config/Local.xcconfig` (`DEVELOPMENT_TEAM`), and `manageAppVersionAndBuildNumber` is off, so
the build number from `version.sh` is the one uploaded (do not commit the changed
`Base.xcconfig` unless the version really changed).

Store texts, privacy answers, the privacy policy, review notes, age rating and the screenshot
plan are in `apple/store/` (fastlane `deliver` layout under `metadata/`, plain text, usable by
hand too). Store screenshots: `apple/scripts/shots.sh --store <dev-game-id>`.
