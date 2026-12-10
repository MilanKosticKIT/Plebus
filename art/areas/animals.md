# Animals and wild patches

Cells of **160 × 160 px**; objects stand 8 px above the cell's bottom edge.
Code: `client/src/fields.ts` (`placeWild`, `SPECIES`).

## Prompt

```
Area: wild meadow patches and wild animals. Plants grow in loose clumps (wild wheat, wild
flowers, tall pasture grass) that can be scattered over grass and overlap; each clump fills
about 70 % of the cell. Animals are seen from the side at the same 45° angle, small and calm
(grazing, standing, resting), true to European wildlife, with a soft contact shadow only.
```

## Requirements

| File | Grid | Rows (top to bottom) | Status |
|---|---|---|---|
| `medieval-wilds.webp` | 4 × 4 | wild wheat, flowers, pasture grass, small animals; base season | exists |
| `medieval-wilds-sunny.webp`, `-lush.webp`, `-late-summer.webp` | 4 × 4 | same rows in other seasons | exists |
| `medieval-wilds-animals.webp` | 6 × 7 | roe deer, hare, fox, wolf, brown bear, red deer, wild boar; 3 poses × 2 coats | exists |
| `medieval-farm-animals.webp` | 6 × 3 | sheep, cows, bees (hives with swarm) around their buildings | planned (#55) |
