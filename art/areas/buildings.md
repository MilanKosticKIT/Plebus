# Buildings

Cells of **192 × 192 px**; one row per building, one column per level (1–5, left to right), each
level clearly bigger and richer than the one before (more floors, better roof, extensions).
Layout in code: `client/src/atlas.ts` (`ATLASES`, `BUILDING_ATLAS`).

## Prompt

```
Area: buildings. One row per building type, five columns for its levels 1 to 5, each level
grown from the one before: level 1 a simple wooden building, level 3 timber frame on stone,
level 5 a proud stone building with tiled roof and extensions. The building fills about 75 %
of the cell width and stands on the ground line about 10 px above the cell's bottom edge, with
its typical yard objects (logs, barrels, crates, carts) close around it. Keep the same viewing
angle and light for all levels so they line up.
```

## Requirements

| File | Grid | Rows (top to bottom) | Status |
|---|---|---|---|
| `medieval-buildings.webp` | 5 × 6 | woodcutter, quarry, fishery, farm, house, warehouse | exists |
| `medieval-workshops.webp` | 5 × 4 | iron mine, sawmill, smithy, harbor market | exists |
| `medieval-caravan.webp` | 4 × 1 | caravan post (4 stages) | exists |
| `medieval-kilns.webp` | 5 × 2 | brickworks, glassworks | exists |
| `medieval-windowworks.webp` | 5 × 1 | window workshop | exists |
| `medieval-papermill.webp` | 5 × 1 | paper mill | exists |
| `medieval-library.webp` | 5 × 1 | library | exists |
| `medieval-needs.webp` | 5 × 4 | orchard, joinery, bookbindery, market | exists |
| `medieval-wool.webp` | 5 × 3 | sheep farm, weavery, chapel | exists |
| `medieval-bees-mill.webp` | 5 × 5 | beekeeper, candle maker, mill, bakery, confectioner | planned (#55) |
| `medieval-monuments.webp` | 5 × 3 | palace (5 building stages), cathedral (5 stages), monastery | planned (#57) |

Also open: sizes of all buildings relative to each other and to trees and animals (#46).
