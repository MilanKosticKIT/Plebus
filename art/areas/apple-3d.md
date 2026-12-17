# iPhone app — 3D models (prototype, #99)

Only the native app gets 3D (the browser stays 2D). The RealityKit prototype
(`apple/Plebus/Map3D/`, nerd mode → pause menu → Map renderer → 3D) draws the woodcutter from
boxes, a cone and cylinders and every other building as a board with its 2D art; the ground has
flat colours per terrain and the forest is green pyramids. All of it is marked `// ART-FALLBACK:`.
This file says what real models should look like, for an artist or an AI 3D tool later.

## Prompt (woodcutter, the first model)

```
A small medieval woodcutter's hut for a top-down strategy game, seen from about 55° above.
Low-poly but warm and hand-painted, same style and palette as the game's painted 2D buildings:
timber walls, a steep red-brown shingle roof, a stack of logs on the right, an axe in a stump,
two tree stumps in front. Footprint exactly 2 × 2 m (one game building = 2 × 2 cells, 1 cell =
1 m), height about 1.6 m. The base is a flat 1.9 × 1.9 m plate in neutral grey-green that the
game tints with the owner's colour. Origin at the centre of the footprint on the ground, +Y up,
the front faces +Z (towards the camera). Real-world scale in metres.
```

## Requirements

| File | Format | Budget | Motif | Used in | Fallback today | Status |
|---|---|---|---|---|---|---|
| `apple/Plebus/Resources/models/woodcutter-1.usdz` | USDZ, PBR (base colour, roughness), one material | ≤ 3 000 triangles, textures ≤ 1024², metres, origin centre bottom | woodcutter level 1, see prompt | `RealityMap.woodcutter` (`Map3D/RealityMap.swift`) | boxes, cone roof, cylinder logs and stumps | missing |
| `woodcutter-2.usdz`, `woodcutter-3.usdz` | as above | as above | the same hut larger: second storey, more logs, a saw horse | as above | taller box | planned |
| `tree-deciduous.usdz`, `tree-mixed.usdz` | USDZ | ≤ 300 triangles each (instanced by the thousand) | a round leafy tree / a conifer, 1.3 m, fits in one cell | forest (`applyTrees`) | green 4-sided pyramids, one merged mesh | planned |
| ground chunks | rendered at run time | — | the painted 2D terrain under the models | ground (`makeGround`) | flat colour per terrain code | planned (render `TerrainBuilder` chunks into textures) |
| every other building | USDZ like the woodcutter | ≤ 3 000 triangles | as its 2D art | `RealityMap.billboard` | board with the 2D art, facing the camera | planned |
