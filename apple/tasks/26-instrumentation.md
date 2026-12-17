# 26 · Measuring tools: signposts, time per part, fewer core calls (#103) — Schreib-Session

The lesson of #76: performance problems are found by measuring. Make the app measurable.

## Swift
- `os.Logger` categories (`net`, `core`, `map`, `ui`) instead of `print`.
- `OSSignposter` intervals around: every core call (`server`, `event`, `view`, `scene`,
  `terrain`), JSON decoding of `AppView`/`SceneView`, `MapScene.apply(scene:)` per part
  (buildings, territories, forest, wilds, overlays), shoreline painting per chunk, terrain
  build. Names stable so Instruments' "Points of Interest" shows them.
- Nerd mode: rolling averages (last 2 s) per part in ms, plus messages/s and bytes/s — sent in
  the `nerdClient` event (extend it: `parts: Record<string, number>`), shown by the core in
  its client section.
- `apple/scripts/profile.sh`: `xcrun xctrace record --template 'Time Profiler' --launch …`
  for the simulator, output into `apple/build/`, with a short README section how to open it.

## Core
- Fewer calls per state message: `server()` returns the new `AppView`/scene delta directly in
  its output when they changed (`output.view`, `output.scene`), so Swift does not call
  `view()`/`scene()` afterwards — one JS round trip instead of three. Keep `view()`/`scene()`
  for the first load. Update PlebusKit `GameDriver` and tests.
- `view()` diffing: only parts that changed (like `scene(known)`), keyed by part name, so a
  state message that only changes the top bar does not re-encode the research book.

## Try on the Mac
Instruments with the signposts while panning a big dev game; nerd mode shows the part times;
compare JS time per state before/after (write numbers into STATUS.md).
