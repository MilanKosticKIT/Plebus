# 16 · UI tests and screenshots on the Mac, TestFlight preparation (#92)

## Goal
The app is checked automatically on the iPhone 17 Pro Max simulator like the browser is
checked by `tests/ui.mjs`, and it is ready for TestFlight.

## UI tests (`apple/PlebusUITests/`) — write them now, run them on the Mac
Mirror the phone parts of `tests/ui.mjs` (read it), against the **dev** server (launch
argument `-plebus.server dev`, read by `AppModel` before connecting), never prod:
1. Main menu shows "Version x.y.z".
2. New game with seed 4242 → Start game visible without scrolling → start.
3. Login: name "iphone-app", first free colour, Join.
4. The main base is suggested; Build places it (verify through the game state: open a second
   `URLSessionWebSocketTask` in the test to `watch` the game and count buildings — like
   `serverGame()` in `ui.mjs`; do not compare screenshots).
5. Build bar tabs share one height; build menu opens on screen; a woodcutter is placed by two
   taps on a free spot (compute the spot from the state like `freeSpot()` in `ui.mjs`; map
   cell → screen through an accessibility element the app exposes for tests: the map view's
   `accessibilityValue` = `"zoom 0.750 cx 64 cy 40"` (zoom and camera centre cell)).
6. Panel opens fully on screen; Upgrade sends.
7. Pinch zooms (`pinch(withScale:velocity:)`), the zoom value changes.
8. Portrait and landscape (`XCUIDevice.shared.orientation`).
9. Nerd mode on/off from the menu.
Screenshots of each step as `XCTAttachment` (kept always).

## Scripts (`apple/scripts/`)
- `test.sh`: `xcodegen` + `xcodebuild test -scheme Plebus -destination 'platform=iOS
  Simulator,name=iPhone 17 Pro Max'` with `-resultBundlePath build/ui.xcresult`, then exports
  the attachments (`xcrun xcresulttool export attachments`) to `ui-shots/app/`.
- `shots.sh`: boots the simulator, installs the app, launches it with the dev server and
  takes `xcrun simctl io booted screenshot` of the main menu, game, panel, research, market —
  390 pt wide crops for Milan (see the root CLAUDE.md on showing images).

## TestFlight preparation
- `ExportOptions.plist` (method `app-store-connect`, team from `Local.xcconfig`).
- README section: archive (`xcodebuild archive … -archivePath build/Plebus.xcarchive`), upload
  (`xcodebuild -exportArchive … -exportOptionsPlist ExportOptions.plist` with
  `destination=upload`), needs an App Store Connect app record "Plebus" with the bundle id —
  Milan creates it once.
- Privacy manifest `PrivacyInfo.xcprivacy` (UserDefaults access reason `CA92.1`, no
  tracking, no collected data).

## Done when (Mac)
`apple/scripts/test.sh` passes on the simulator; screenshots exist; an archive builds.
