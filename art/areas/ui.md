# Interface icons

Small icons of the game's interface that today are emoji or simple shapes: the news center
(#22), the village's trader and reputation (#24) and its quests (#25). The game uses a painted
icon as soon as the atlas below is in `client/src/assets/`; until then it shows the emoji in the
fallback column. Code: `client/src/ui-art.ts` (`uiIcon`), used by `client/src/news.ts` and
`client/src/village-market.ts`. Fallbacks in the code are marked `ART-FALLBACK`.

## Prompt

```
Area: small interface icons for the game's panels (news list, quests, market). Each icon is one
clear object, slightly larger than life, painted in the game's warm hand-painted style with a
soft dark outline so it reads on a dark glass panel at 24 px. Filling about 80 % of the cell,
centred, transparent background, no frame, no circle behind it, no letters or numbers.
```

## Requirements

`ui-icons.webp`, cells of **96 × 96 px**, **one row of 11 cells**, left to right in this order.
Status: **missing** (emoji meanwhile).

| # | Name in code | Where it appears | Motif | Fallback |
|---|---|---|---|---|
| 1 | `warning` | news: warnings (hungry houses, unpaid upkeep, empty mine) | a small iron bell or warning horn, red ribbon | ⚠️ |
| 2 | `trader` | news: the trader arrives or leaves | a little cog sail with a pennant | ⛵ |
| 3 | `milestone` | news: milestones of you and your rivals | a laurel wreath around a gold coin | 🏆 |
| 4 | `offer` | news: trade offers (#23, later) | two hands shaking over a coin | 🤝 |
| 5 | `quest` | news and quest cards: a village quest | a rolled parchment with a wax seal | 📜 |
| 6 | `emergency` | quest cards: an emergency quest | a burning torch or alarm bell with sparks | 🚨 |
| 7 | `village` | market: the village's trader | a small village gate with a thatched roof | 🏘️ |
| 8 | `reputation` | market: your reputation with the village | a heart-shaped village seal on a ribbon | ❤️ |
| 9 | `masterBuilder` | market and building panel: the master builder's free upgrade | a mason's square and trowel crossed | 🛠️ |
| 10 | `filter` | news: the filter (which topics to show and to receive, #109) | a small brass funnel or a magnifying glass over a scroll | 🔎 |
| 11 | `trash` | news: delete a message, delete all shown (#109) | a small wicker waste basket with a crumpled note | 🗑️ |

## Planned

| File | For | Motif |
|---|---|---|
| `village-trader.webp` (160 × 160, 2 cells: away, docked) | the village's trader at your trade post on the map (#24) | a small farmer's cart with fish and bread baskets, pulled by a donkey |
| `xp-bar.webp` (96 × 16, one cell; planned) | the experience bar in the building panel (#113); today drawn with CSS (`.xp-bar` in `client/src/style.css`, marked `ART-FALLBACK`) | an empty wooden trough with iron bands, its inside left transparent so the CSS fill shows through |
