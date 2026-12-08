# Plebus artwork for 1.3 and 1.4

All new atlases use transparent 192 × 192 px cells. Row and column indices start at 0, with row 0 at the top. Building level 1 uses column 0. The buildings share a centered ground-contact baseline at about y = 163 px and are drawn for a 2 × 2 field footprint.

| File in `client/src/assets/` | Size | Row | Columns from left to right |
| --- | ---: | ---: | --- |
| `medieval-needs.webp` | 960 × 768 | 0 | Orchard levels 1–5 |
| | | 1 | Joinery levels 1–5 |
| | | 2 | Bookbindery levels 1–5 |
| | | 3 | Market levels 1–5 |
| `medieval-wool.webp` | 960 × 576 | 0 | Sheep farm levels 1–5 |
| | | 1 | Weaving mill levels 1–5 |
| | | 2 | Chapel levels 1–5 |
| `goods-needs.webp` | 960 × 192 | 0 | Cider, furniture, books, wool, cloth |
| `terrain-ore.webp` | 768 × 384 | 0 | Active iron veins, variants 0–3 |
| | | 1 | Exhausted veins, corresponding variants 0–3 |

Use column 0 of the relevant building row in the research book. Draw an ore cell over its mountain cell and keep the column fixed when the vein is exhausted. The ore cells include transparent margins around a deposit centered on the mountain’s lower rock face.

The previews pair every new cell with the existing paper mill at 192 px and 48 px. The ore entries show the overlays on top of the existing mountain artwork.

[Light preview](Grafiken/preview-1.3-1.4-light.webp) · [Dark preview](Grafiken/preview-1.3-1.4-dark.webp)
