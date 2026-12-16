# 07 · Map: buildings, bars, traders, territories, areas, forest, ore, wilds (#83)

## Goal
Everything on top of the terrain, drawn like the browser and updated cheaply.

## Browser reference
`client/src/scene.ts` (after #76 on develop the same file is optimised — on this branch it is
the 1.8.1 version, which already contains the #76 fixes): `setState`, `createBuildingView`,
`drawPlate` (`art.ts`), `drawPause`, `drawWarning`, `animate`/`barFor`, `animateTrader`
(`SHIP_APPROACH_MS 12000`), `traderSide`, `seaSide`, `syncCoveredTrees`, `updateTree`
(factor 1 / 0.82 / 0.64 by wood ≥ 6 / ≥ 3 / else), `setOre` (`terrain-ore.webp`, 192 px cells,
row 0 full, row 1 empty, variant `cell % 4`, size `TILE·2.2`, anchor y `150/192`), `setForest`
(stumps/seedlings/young forest shapes when there is no painted regrowth), `placeRegrowth`
(40 × 40, anchor `REGROWTH_FOOT`), `drawPatches`, `drawGround` (3 fade layers
`GROUND_FADE = [0.4, 0.45, 0.6]`, calm outlines, holes cut), `setTerritories` (stroke 9 pt α 0.16
+ 2.5 pt α 0.9, round joins), `drawCarpet` (own α 0.14 in own colour, others black α 0.28),
`setArea` (fill + 1 pt stroke; green `#4ade80` α 0.14, plant mode yellow `#facc15` α 0.22),
`drawSelection` (white 3 pt rounded rect around the footprint incl. berth, radius 11),
`updateGhost` (plate green/red α 0.3, berth, neighbour hints, art α 0.7), grid while placing.
`client/src/fields.ts` (`placeWild`, `drawHaze`/`drawPatch` fallbacks, `SPECIES`),
`client/src/regrowth.ts`, `client/src/outline.ts`.

## Core side (apple/core)
- `SceneView` (task 02) complete: buildings with art cell (`client/src/atlas.ts`
  `buildingCell`), owner colour (`#888888` fallback), bar formula `a + b·t` derived from
  `barFor` (house: `(timerMs + t)/HOUSE_INTERVAL_MS`; producer: `(progressMs + t·pace_meadow·
  running)/batch`; trader: docked `(timerMs − t)/TRADER_DOCKED_MS` else `1 − (timerMs −
  t)/TRADER_AWAY_MS`), colour and status exactly like `barFor`.
- Territory loops via `outline.ts` `contours` + `calm`, in **cell units** (Swift multiplies
  by `TILE`), plus `own`. Only recomputed when the territory key changes (`showTerritories`).
- Patch ground: `patchGround: { kind, layers: { alpha, outer: [x,y][][], holes: [x,y][][] }[] }[]`
  computed like `drawGround` (cell units).
- Wild sprites: **move** the pure layout of `placeWild` (positions, sizes, flips, which
  texture: season/kind/clump index, animal species/pose) into a Pixi-free module
  `client/src/fields-layout.ts` that returns plain data; the browser's `placeWild` uses it to
  create sprites (no visual change — verify with the browser UI test or a screenshot), the
  core uses it for `SceneView.wilds: { file, col, row, x, y, size, flipX, anchorY }[]`.
  Same for `scatterPatches` (TerrainView.patches) and `regrowthStage/regrowthVariant`.
- Forest: `trees` (map trees whose visibility/scale differs from full), `forest` marks with
  painted regrowth cells (art cell) or fallback shapes.

## Swift side (`apple/Plebus/Map/`)
- `BuildingNodes.swift`: one `SKNode` per building id, children: plate (`SKShapeNode` rounded
  rects exactly as `drawPlate` — build once per colour and cache as texture via
  `view.texture(from:)` to avoid many shape nodes), art sprite 64 × 64, level badge (circle
  r 9 at (54, 10), fill `#0f172a`, 2 pt stroke in owner colour, `SKLabelNode` bold 11 pt
  white; cache badge textures per level+colour), bar (track: black α 0.55 rounded 44 × 5 at
  (10, 55); fill: white rounded rect scaled by `xScale = fraction`, `color` blend = bar colour —
  set `colorBlendFactor = 1`), status sign (pause / warning drawn once as textures), berth
  rect + ship/wagon sprite for trade posts. Update per frame **only** bar `xScale`/colour and
  ship position/alpha/texture (`SKScene.update(_:)`), using `t = (now − at)·pace`.
  Rebuild a building node only when type or owner colour changed (key like the browser).
- `Overlays.swift`: territories (`SKShapeNode` with `CGPath` from loops, `lineJoin = .round`,
  glow stroke + line stroke, `isAntialiased = true`), carpet (filled paths, even-odd for holes),
  area (one `CGPath` with all cell rects, fill + stroke), selection, grid (one path; only while
  placing). Recreate a node only when its input changed (compare arrays) — every path rebuild
  costs.
- `ForestNodes.swift`: hide/scale map trees per `trees`; regrowth sprites (sorted by y);
  fallback shapes for stumps/seedlings/young forest (`ART-FALLBACK`).
- `Wilds.swift`: patch ground: render each kind's layers into the scene once per change —
  recommended: a `CGContext` bitmap per 32 × 32 chunk where the ground texture is drawn as a
  pattern clipped by the path (`ctx.addPath; ctx.clip(using: .evenOdd)`, `ctx.draw(image,
  in:byTiling: true)`, alpha per layer), then one `SKSpriteNode` per chunk; wild sprites from
  `SceneView.wilds`.
- Ore: sprites per vein from `SceneView.ore`.
- `Ghost.swift`: the placing preview from `SceneView.placing.ghost`; the grid and the carpet
  only while placing.

## Done when (Mac)
A prod mid-game (e.g. Milan's game with 131 buildings) looks like the browser: buildings with
plates, levels and running bars, the trader ship docking, territory outlines, woodcutter reach
when selected, forest and ore; the browser's `npm test` and UI test still pass after the
`fields-layout.ts`/`regrowth-stage.ts` extraction.
