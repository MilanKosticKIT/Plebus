# Art requirements

Every picture the game needs, what exists, what is missing, and the prompts to paint it. An image
model or agent (ChatGPT, Codex) reads this folder from the repository, paints what is marked
**missing**, and hands back files in the exact format given here. Claude (or a developer) then
puts them into `client/src/assets/` and wires them up.

## How to use it

1. Start every request with [MASTER_PROMPT.md](MASTER_PROMPT.md): the look of the whole game.
2. Add the prompt of the area: [buildings](areas/buildings.md), [goods](areas/goods.md),
   [animals and wild patches](areas/animals.md), [ground and terrain](areas/ground.md),
   [research](areas/research.md), [interface icons](areas/ui.md), [iPhone app](areas/apple-app.md), [iPhone app 3D](areas/apple-3d.md).
3. Add the rows of the requirements table you want painted (file, grid, what is in each cell).
4. Hand the result back as PNG with real transparency (no checkerboard), named like the table's
   file but ending in `.png`. The repository keeps WebP; converting is part of wiring it up.

## Rules for every file

- **Atlas grids:** square cells, exact pixel sizes as in the table, nothing crosses a cell border.
- **Objects on a map** (buildings, trees, plants, animals) stand on an invisible ground line near
  the cell's bottom edge, centred: 8 px above the bottom in 160 px cells, about 10 px in 192 px
  cells. Small contact shadow only; no ground plate, no background.
- **Ground textures** are seamless tiles (left/right and top/bottom edges meet), no objects, no
  shadows, no lighting direction that would show the repeat.
- **Icons** (goods, research) fill about 80 % of their cell, centred, readable at 24 px.
- No text, letters, numbers, frames or grid lines in any picture.

## Status

Each table row has a status:

| Status | Meaning |
|---|---|
| exists | in `client/src/assets/`, in the game |
| missing | wanted now; the game draws a simple shape or reuses another picture meanwhile |
| planned | for a feature not built yet (ticket number); paint only when asked |

When a file comes in and is wired up, set its row to **exists** in the same merge request.
