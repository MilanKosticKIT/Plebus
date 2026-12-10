# Ground and terrain

Seamless ground textures and map features (trees, mountains, ore, regrowing forest).
Code: `client/src/terrain.ts`, `client/src/shoreline.ts`, `client/src/fields.ts`,
`client/src/regrowth.ts`.

## Prompt (seamless ground)

```
Area: ground texture. A seamless square tile seen straight from above: edges meet left to right
and top to bottom without a seam. Only the surface (grass, soil, sand, water), fine natural
variation, no objects, no shadows, no light direction, no vignette, so the repeat cannot be
seen when tiled over a large map.
```

## Prompt (map features)

```
Area: map features. Trees, mountains and ore veins seen at the game's 45° angle, standing on the
ground line near the cell's bottom edge, 4 variants per row that mix without repeating.
```

## Requirements

| File | Size / grid | Content | Status |
|---|---|---|---|
| `medieval-meadow.webp` | 512² seamless | meadow grass, the base ground | exists |
| `ground-wheat.webp`, `ground-flowers.webp`, `ground-pasture.webp` | 512² seamless | ground under the wild patches | exists |
| `medieval-ocean.webp`, `medieval-sand.webp` | 256² seamless | sea and beach | exists |
| `medieval-vegetation.webp` | 4 × 3 of 160 | deciduous trees, mixed trees, small ground details | exists |
| `medieval-forest-regrowth.webp` | 4 × 6 of 160 | planted, saplings, young forest, nearly grown, thinned, clear-cut | exists |
| `medieval-mountains.webp` | 4 × 4 of 160 | single peak, summit in a range, saddle, spur | exists |
| `terrain-ore.webp` | 4 × 2 of 192 | ore vein with iron, the same vein empty | exists |
| `ground-dug-ore.webp` | 4 × 1 of 192 | a vein dug deeper: shaft, timber frame, spoil heap | planned (#61) |
