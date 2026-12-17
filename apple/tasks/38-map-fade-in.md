# 38 · New map: covered until the coast is painted, then faded in — Schreib-Session (Milan, 2026-12-17; GitLab ticket still to create)

Milan: "When loading the map the first time on the Mac, ocean and beach are drawn over the grass
— a half-loaded beach, 500 ms later complete, looks weird. Make a transition so the Mac has time
to load the map, then go into the map."

## Cause
`TerrainBuilder.build` puts the meadow and the deep water on the map at once and paints the shore
bitmaps per chunk in the background (`paintShore`), adding each chunk when done.

## Fix
- PlebusKit `ReadyGate` (jobs counted per map round, opens once when the last is done or after a
  timeout of 4 s, old rounds ignored), Linux tests.
- `TerrainBuilder` tells the gate how many shore chunks the map waits for and marks each done
  after its sprites are in; `MapScene` sets `AppModel.mapReady` false on a new map, true when the
  gate opens; `MapView` covers the map with the app background and a spinner and fades it out
  (0.45 s). The HUD stays visible above. Same on iPhone and iPad.

## Try on the Mac
Start a game on a large map: the map area is dark with a spinner, then the finished map fades
in — no beach growing chunk by chunk. Switch games / load a save: the same. With a very slow
start the cover lifts after 4 s anyway.
