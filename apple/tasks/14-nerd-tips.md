# 14 · Nerd mode and long-press tooltips (#90)

## Goal
Nerd mode with the browser's sections plus the app's own render numbers, and the browser's
hover tooltips as long-press tips.

## Browser reference
- `client/src/nerd.ts`: all sections (`clientRows`: fps, slowest frame, messages/s, bytes,
  last update, reconnects; `gameRows`: time, speed, upkeep timer…; `economyRows`; `hoverRows`
  for the cell under the pointer; `selectedRaw` JSON of the selected building), redraw every
  500 ms, on/off remembered.
- `client/src/main.ts`: `hoverTip` (placing: `canPlace` error or forecast; plant mode:
  `plantTip`; building: "Woodcutter · Level 2 · Milan"; else `cellTip`), `cellTip` (water,
  ore vein with iron/dug deeper, seedlings, clearing, forest wood and regrowth), the "values
  change without the pointer moving" refresh on every state.

## Core
`NerdView { sections: { title, rows: { label, value, tone? }[] }[], raw: string | null }` with
the client section filled from the last `nerdClient` event (fps, frame ms, node count, JS call
ms, draw calls if known). `tip { text, x, y }` while a long press is active (`pressCell` …
`pressEnd`), refreshed on every state like the browser.

## Swift
- `NerdView.swift`: glass panel under the top bar on the left, monospaced digits, small
  font (11 pt), collapsible sections, scrollable; `raw` in a monospaced block.
- The map sends `nerdClient` once per second (fps from `SKView`'s frame timing — measure with
  `CACurrentMediaTime()` in `update(_:)`; node count = `scene.children` recursive count cached
  per second; JS call time from `JSCoreBridge.lastCallMs`).
- `TipView.swift`: small glass capsule above the finger (convert cell → screen with the
  camera), stays while pressing, follows when the finger moves to another cell (send a new
  `pressCell` when the cell changes during the long press).

## Done when (Mac)
Nerd mode shows ~120 fps on the device while panning; long press on forest, ore, water and
buildings shows the same texts as the browser's hover.
