# 09 · Building panel with all actions (#85)

## Goal
Tapping a building opens the same panel as in the browser: title with level, owner, the rows
for its type, and the owner's actions; countdowns tick; the `?` opens its encyclopedia page.

## Browser reference
- `client/src/ui.ts`: `describe(world, b, capacity, owner)` — **every branch**: market,
  chapel, library, harbor/caravan (trader status, budget, goods traded), woodcutter (status
  texts, produces, forest in reach, grows back, mode, replanting), warehouse, house (residents,
  eats, needs, next meal countdown, last meal, not growing), producers (produces with inputs,
  status texts incl. unpaid/blocked/noOre/no meadow/starved, mine ore + dig deeper cost,
  meadow speed, priority); `renderPanel` (upkeep row, action buttons and their order:
  Upgrade/locked/max, Pause/Resume, woodcutter Full cut/Sustainable + Plant trees +
  Replant by itself, Dig deeper, Give/Remove priority, Research book / Market / Reserves per
  good, Demolish with "Tap again to demolish"), `tickPanel` (house and trader countdowns),
  `UNPAID` text, `upgradeLock`, `costFor`, `canAfford`, `costHtml`.
- `client/src/main.ts`: `act` (help → `building-<type>.html`, research/market → books,
  reserves → statistics, plant → plant mode toggle, priority/fullCut/autoPlant/digDeeper →
  messages, demolish twice within 3 s, upgrade/toggle), `select`, `plantAt`, `setPlantFor`
  (toast "Pick a free cell in the woodcutter’s reach to plant trees"), `showArea` for selected
  buildings (woodcutter reach / plant cells, market & chapel reach, meadow).

## Core
`PanelView { title: string ("Woodcutter · Level 1/5"), help: Button, owner: { name, color,
you: bool }, rows: Row[], actions: Button[] }`; countdowns as `countdown` parts; demolish
button label changes while armed; plant mode reflected in the area (`SceneView.area.plant`).
Tests: one fixture per building type in a mid-game world, compared with the browser's
`describe` output stripped of HTML (write a tiny HTML-to-text helper in the test).

## Swift (`apple/Plebus/UI/Game/PanelView.swift`)
Phone layout like the browser (`.panel` in the phone media query): a glass sheet at the
bottom above the build bar, max height 45 % of the screen in portrait, scrollable; in
landscape a side card on the right (width 340 pt) under the top bar. Header: title + `?`
circle button; owner line with dot. Rows as a two-column grid (label muted left, value right,
`RichTextView`). Actions as full-width buttons in a vertical stack (primary actions accent,
Demolish in bad colour); disabled buttons stay in place (the browser keeps them to avoid
mis-taps on Demolish). Swipe down or a tap on empty map closes the panel (`cancel` event /
tap elsewhere = select nothing, as the core decides).

## Done when (Mac, dev server)
Selecting each own building type shows the same rows and buttons as the browser for the same
game; upgrade, pause, demolish (twice), plant trees (then tap a cell), priority, dig deeper
send the right messages; foreign buildings show rows without actions.
