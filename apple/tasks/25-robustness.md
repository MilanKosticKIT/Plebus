# 25 · Robustness: lifecycle, network changes, memory warnings (#102) — Schreib-Session

## Goal
The app behaves well when real life happens: it goes to the background, the network switches
from Wi-Fi to 5G, the server restarts (deploy, close code 1012), memory gets tight, the core
throws.

## PlebusKit (testable on Linux)
- `GameConnection`: an explicit `reachable(Bool)` input; when the path becomes satisfied again
  while waiting, connect at once (like `setActive(true)`). Tests with the fake scheduler.
- Connection timeout: if `onOpen` does not come within 10 s, close and retry (the browser
  relies on the socket's own timeout; URLSession's is long). Test.
- Ping: every 25 s while open send nothing, but if no message arrived for 15 s while a game is
  watched (the server sends state 5×/s), treat the connection as dead → reconnect. Test.
- `GameDriver`: a core exception during `server()` must not kill the app: log it, show the
  error once (`coreError`), keep the connection; after 3 exceptions in 10 s reload the core
  (`create` again with the stored init) and resend `watch`/`resume`. Test with a fake bridge.

## Swift
- `NWPathMonitor` (Network framework) in `AppModel` → `reachable`.
- Scene phase: background → stop the 0.25 s tick timer and the SpriteKit view (`isPaused`),
  foreground → resume, reconnect at once, request a fresh `view()`/`scene()`.
- `UIApplication.didReceiveMemoryWarningNotification` → drop cached textures that are not on
  screen (`ArtStore` cache, shoreline bitmaps of hidden chunks — rebuild on demand), log it in
  nerd mode.
- State restoration: `@SceneStorage` for which sheet was open and the camera (zoom, centre);
  after a cold start in the same game, put the camera back.
- Offline banner shows the reconnect countdown (core gets `{e:'connection', online, nextTryMs}`
  — port nothing new from the browser, the browser only shows the text; keep it simple).

## Try on the Mac
Simulator: Device → Network Link Conditioner / turn Wi-Fi of the Mac off and on; background
and foreground the app; Debug → Simulate Memory Warning; restart the dev server is not
possible — use the UI test's fake close if needed.
