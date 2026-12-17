# 22 · 3D preparation: swappable map renderer, RealityKit prototype (#99) — Schreib-Session

Milan's goal: 3D models later, only in the app (browser stays 2D). Related idea ticket: #34
("Holzfäller in 3D"). This task only prepares the ground and proves the way with one building;
no art pipeline, no full 3D map.

## Part 1 — renderer behind a protocol (no visible change)
- `Plebus/Map/MapRendering.swift`:
  ```swift
  @MainActor protocol MapRendering: AnyObject {
    func apply(terrain: TerrainView, art: ArtCatalog)
    func apply(scene: SceneView)
    func setFrameRate(_ fps: Int)
    var camera: MapCameraState { get }          // zoom, centre cell
    func cell(at point: CGPoint) -> (x: Int, y: Int)?
    func screenPoint(ofCell x: Double, _ y: Double) -> CGPoint
    func zoom(by factor: Double, around point: CGPoint?)
    func centerOn(x: Double, y: Double)
  }
  ```
  Make the current SpriteKit `MapScene` conform (thin adapter, no rewrite). `MapView` and the
  tooltip/UI-test code talk only to `MapRendering`.

## Part 2 — RealityKit prototype behind a nerd-mode switch
- Nerd mode (core, `nerd.ts`): a new toggle "Renderer: 2D / 3D (prototype)" stored like the
  frame-rate setting (`store` op `renderer`), sent in `init`.
- `Plebus/Map3D/RealityMapView.swift`: a `RealityView` (iOS 18+) with an orthographic-looking
  perspective camera at ~55° looking down, the same camera controls (pan, pinch, tap → cell)
  through a ray cast onto the ground plane (y = 0, 1 cell = 1 m, map origin at the top-left
  like the 2D map; x right, z down the map).
- Ground: one plane mesh per 32 × 32-cell chunk, textured with the **2D terrain rendered to an
  image** (reuse `TerrainBuilder` + `SKView.texture(from:)` once per chunk) — cheap way to get
  the painted map under the 3D buildings.
- Buildings: a `ModelEntity` per building. Woodcutter: a **procedural** model built from
  `MeshResource.generateBox` / `generateCylinder` / `generateCone` (hut, roof, log pile, tree
  stumps) with `SimpleMaterial` colours from the 2D art (owner colour as a base plate) —
  `ART-FALLBACK`. All other types: a box with the 2D art as an unlit textured quad standing on
  it (billboard). Level = height or number of parts.
- Trees: instanced cones/cylinders for forest cells (one `ModelEntity` per chunk with merged
  mesh is better than thousands of entities: `MeshDescriptor` with all positions).
- Bars and status signs: small billboards (`BillboardComponent`, iOS 18).
- Selection, territories, areas: draw as decals on the ground texture of the chunk
  (re-render the chunk image when they change) or thin quads slightly above ground.
- Art request: `art/areas/apple-3d.md` — what a real woodcutter model (USDZ, size, polygon
  budget, texture size) should look like, for later (prompt for an artist/AI 3D tool).

## Core
Only the nerd toggle and its store op; everything else is rendering.

## Try on the Mac
Switch 3D on in nerd mode, see the map with 3D woodcutters, pan/zoom/tap to select, fps in nerd
mode; switch back to 2D without restart.
