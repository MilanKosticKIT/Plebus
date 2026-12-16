# 06 · Map: terrain, shoreline, mountains, forest, camera (#82)

## Goal
The map of a game looks like the browser's (same art, same placement, same shoreline) and
pans/zooms smoothly at 120 Hz on the iPhone 17 Pro Max.

## Browser reference (port the *drawing*, not via the core)
- `client/src/scene.ts`: `Scene.create` (asset loading), `setMap` (layers, chunking with
  `CHUNK = 32`, meadow tiling, grid), `centerOn`, `cull`, `zoomAt` (`MIN_ZOOM 0.3`,
  `MAX_ZOOM 3`, start scale `0.75`), `toCell` (screen → cell; while placing the finger is the
  **centre** of the 2 × 2 footprint: `offset = FOOTPRINT/2 − 0.5`), `bindInput` (pan, pinch,
  tap vs drag thresholds: 10 pt for touch).
- `client/src/terrain.ts`: atlases (`ATLAS_CELL = 160`, 4 variants per row; mountain rows
  isolated/summit/saddle/spur; vegetation rows deciduous/mixed/detail), `variantAt`, `hash`,
  `drawTerrainChunk` (exact positions, sizes, anchors `(0.5, 1)`, relief jitter, which chunk
  owns a ridge), `treesByCell`.
- `client/src/shoreline.ts`: `createShoreline`, `shoreDistances`, `paintShore`, `paintSand`,
  `paintWater`, `sampleOffset`, `mix`, `smooth` (`PIXEL_SIZE 2`, `SHORE_CHUNK 16`,
  `WATERLINE_DETAIL 23`, `BEACH_LIMIT 16`). Deep-water squares use the ocean texture tiled at
  2× scale; shore squares get a painted bitmap.
- `client/src/art.ts`: `TILE = 32`.

These are pure drawing algorithms: port them to Swift **exactly** (same constants, same
`hash`, same order of operations — `Math.sin` = `sin` on `Double`). Use `Double` everywhere to
get the same results as JS.

## Data
- `TerrainView` from the core (task 02): `width`, `height`, `tiles` (one char per cell:
  `g f s o m` = grass, forest, shallow, ocean, mountain), patches (task 07).
- Art from the bundle folder `assets/` (`Bundle.main.url(forResource: "assets/medieval-meadow",
  withExtension: "webp")`): `medieval-meadow.webp`, `medieval-ocean.webp`,
  `medieval-sand.webp`, `medieval-mountains.webp`, `medieval-vegetation.webp`.

## Files (`apple/Plebus/Map/`)
- `ArtCatalog.swift` (in `Art/`): loads each atlas once as `UIImage` → `CGImage` →
  `SKTexture(image:)`, `filteringMode = .linear`, and **mipmaps**
  (`texture.usesMipmaps = true`, zoomed out the GPU reads small copies — the lesson of #76);
  `func cell(_ file: String, col: Int, row: Int, cell: Int) -> SKTexture` via
  `SKTexture(rect: CGRect(normalised, y flipped!), in: atlas)` — SpriteKit's texture rect
  origin is bottom-left, the atlas rows count from the top. Cache by key. Raw pixels of ocean
  and sand (`CGContext` RGBA8 premultiplied-last copy) for the shoreline painter.
- `MapScene.swift`: `final class MapScene: SKScene`, `scaleMode = .resizeFill`,
  `backgroundColor = #0b1220`, an `SKCameraNode`. World node with **y pointing down** like the
  browser: put everything in a `world` node with `yScale = -1` *or* convert every y with
  `worldY = -(y)`. Pick one convention and write it at the top of the file (recommended:
  keep browser coordinates in all code and convert in one function `p(x, y) -> CGPoint(x: x,
  y: -y)`, and sprites use `anchorPoint` adjusted accordingly: browser anchor (0.5, 1) =
  SpriteKit anchor (0.5, 0) when y is flipped).
  Layers as children with `zPosition` 0…13 in the order of PLAN §5.
- `TerrainBuilder.swift`: builds per 32 × 32 chunk three nodes (ground, ridges, features) like
  `drawTerrainChunk`; returns `treesByCell: [Int: SKSpriteNode]` and their base scale. Inside
  a chunk's features node, sort by y (`zPosition` = small fraction of y) so lower sprites
  overlap upper ones (Pixi draws in insertion order, which is row order).
- `Shoreline.swift`: `shoreDistances` + painter → one `SKSpriteNode` per 16 × 16-cell shore
  square with a `CGImage` of `(w/2+2) × (h/2+2)` px, cropped by one sample on each side
  (`SKTexture(rect:in:)`), `filteringMode = .linear`; deep-water squares: one sprite with the
  ocean texture repeated (SpriteKit has no tiling sprite: either an `SKShapeNode` filled with
  `fillTexture` (slow), or **pre-render** a 512 × 512 pt ocean tile node grid, or better: a
  single `SKSpriteNode` with an `SKShader` that samples `u_texture` with `fract(v_tex_coord *
  repeat)`. Recommended: the `SKShader` approach for both meadow and ocean (see below).
  Paint shore bitmaps on a background queue (`Task.detached`), add nodes on the main actor;
  show deep water/meadow first so the map appears at once.
- Tiling: `TilingShader.swift` — one `SKShader` (`source:` GLSL-like SpriteKit shader string):
  ```glsl
  void main() {
    vec2 uv = fract(v_tex_coord * u_repeat);
    gl_FragColor = texture2D(u_texture, uv) * v_color_mix.a;
  }
  ```
  with `u_repeat` = node size / (texture size × scale). The texture must be a standalone
  image (not an atlas sub-rect) and power-of-two sized for `fract` sampling without seams;
  `medieval-meadow.webp` and `medieval-ocean.webp` are standalone. If the shader fails on the
  device, the fallback is a grid of plain sprites (one per 512 pt) — keep both behind one
  function `tiledNode(texture:size:scale:)`.
- `Camera.swift`: pan (one finger), pinch (two fingers, zoom around the pinch midpoint,
  clamp 0.3…3), double-tap = zoom in ×1.5 around the tap (browser: none; small native extra),
  `centerOn(cell)`, keep the camera so the map cannot be dragged completely off screen
  (browser has no clamp; add a soft clamp: at least 20 % of the screen shows map). Culling:
  show only chunks intersecting the visible rect plus one `TILE` margin for features (`cull()`).
  Expose `zoom` for UI tests as an accessibility value on the map view (`"zoom 0.750"`), like
  `canvas.dataset.zoom` in the browser.
- `MapView.swift`: SwiftUI wrapper: `SpriteView(scene:options: [.ignoresSiblingOrder,
  .shouldCullNonVisibleNodes], preferredFramesPerSecond: 120)` inside
  `.ignoresSafeArea()`; gestures through UIKit recognisers attached in `didMove(to:)` (more
  reliable than SwiftUI gestures over SpriteView): `UIPanGestureRecognizer`,
  `UIPinchGestureRecognizer` (simultaneous), `UITapGestureRecognizer` (tap → `model.tapCell`),
  `UILongPressGestureRecognizer` (0.35 s → `model.pressCell`, release → `pressEnd`).
  Tap must not fire after a pan (the recogniser handles that).

## Performance budget
Medium map 192 × 120: ~3500 trees, ~1900 mountain cells (×3 sprites), ~200 shore squares.
Target: 120 fps while panning on the iPhone 17 Pro Max, < 1 s from `map` message to first
picture, < 3 s until all shore bitmaps are in. Nerd mode (task 14) shows fps and node count.

## Done when (Mac)
Watching a prod game in the simulator shows the same map as the browser at the same seed
(compare a screenshot of both side by side, 390 pt wide, in STATUS.md notes); pan, pinch,
double-tap work; zoom stays within 0.3–3.
