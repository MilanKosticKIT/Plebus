# Goods and traders

Goods icons in cells of **192 × 192 px**, one good per cell, shown at 16–24 px in the top bar,
the market and the encyclopedia. The trader's ship and wagon share these atlases.
Layout in code: `client/src/atlas.ts` (`resourceIcons`, `TRADER_CELLS`).

## Prompt

```
Area: goods icons. One good per cell, a small pile or bundle as a trader would sell it, filling
about 80 % of the cell, centred, seen slightly from above. Strong silhouette and distinct
colour per good so they tell apart at 16 px: e.g. boards pale wood, iron dark grey bars, nails
a small heap of grey nails, paper cream sheets, tiles red-orange, glass pale green panes.
No shadows beyond a soft contact shadow, no background.
```

## Requirements

| File | Grid | Cells (left to right, top to bottom) | Status |
|---|---|---|---|
| `goods-and-ship.webp` | 3 × 2 | boards, iron, nails / –, ship coming, ship docked | exists |
| `caravan-wagon.webp` | 2 × 1 | wagon coming, wagon docked | exists |
| `goods-paper.webp` | 1 × 1 | paper | exists |
| `goods-tiles-glass.webp` | 2 × 1 | roof tiles, glass | exists |
| `goods-windows.webp` | 1 × 1 | windows | exists |
| `goods-needs.webp` | 5 × 1 | cider, furniture, books, wool, cloth | exists |
| `goods-basics.webp` | 5 × 1 | wood (logs), stone (blocks), fish, bread, money (coins) | missing: drawn as simple SVG today |
| `goods-bees-mill.webp` | 5 × 1 | honey, beeswax, candles, flour, cake | planned (#55) |
| `goods-far-trader.webp` | 3 × 1 | spices, wine, silk | planned (#63) |
