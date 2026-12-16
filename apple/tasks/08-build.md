# 08 · Building: build bar, build menu, placing with confirmation (#84)

## Goal
Placing buildings works exactly like the browser on a phone: open a category in the build
bar, pick a card, tap the map to show the spot, tap again (same cell) or **Build** to place it,
✕ to stop. The main base is suggested at the start.

## Browser reference
- `client/src/ui.ts`: `CATEGORIES` (ids, names, types, `about` texts), `NEEDS`/`needsOf`,
  `chainHtml`, `yieldHtml`, `needsText`, `infoHtml`, `renderBuildMenu`, `closeBuildMenu`,
  `toggleCategory`, `pick`, `setBuildBarOpen` (folded state remembered), `createBuildBar`,
  `updateBuildBar` (locks `🔒 reason`, `poor` when not affordable, caps `n/m`), placing pill.
- `client/src/main.ts`: `setPlacing`, `setPending`, `renderConfirm` (texts per type:
  forecast, market reach, iron in reach, meadow, warehouse/main base), `build`, `canPlace`,
  `suggestMainBase` (+ its two toasts), `showArea` while placing, the `onClick` handler
  (touch flow), `onCancel`.
- `client/index.html`: `#buildbar`, `#buildmenu`, `#placing`, `#confirm`.
- Phone layout in `style.css` (`.buildbar`, `.build-tab`, `.buildmenu`, `.placing`,
  `.confirm` within `@media (max-width: 700px)`; build bar at the bottom, tabs share one
  height, menu above the bar).

## Core
`BuildBarView { open, toggle: Button, tabs: { id, key, name, icon: {building,level}, active,
action }[] }`, `BuildMenuView { title, about: Rich, cards: { type, name, icon, cost: Rich (with
missing amounts in bad tone like costHtml), needs: Rich (needs text or 🔒 lock), cap: string,
locked, poor, action }[], info: Rich[] (chain + yield of the card last touched, else the
category about) }`, placing pill, confirm (`text`, `ok`, buttons), ghost and area in
`SceneView`. Card tap = `pick` (opens placing and closes the menu, like the browser); a tap on
the map while the menu is open only closes the menu. The main-base suggestion sends a camera
`centerOn` output. Haptic `light` on a successful `build` send, `error` on a refused tap.

## Swift (`apple/Plebus/UI/Game/`)
- `BuildBarView`: glass bar at the bottom inside the safe area; a fold button (hammer +
  chevron SF Symbols: `hammer.fill`, `chevron.down`/`chevron.up`) and 6 tabs with icon and
  name (two lines allowed, `minimumScaleFactor 0.8`); folded = only the button. Landscape:
  same bar, centred, max width 720 pt.
- `BuildMenuView`: glass card above the bar: title, horizontally scrolling cards (or a 2-column
  grid in portrait — use the browser's phone layout as guide) each with icon (64 pt), name,
  cost, needs/lock line, cap; locked cards dimmed with the lock text; poor cards show the cost
  in bad tone; tapping a card picks it. Info text below.
- `PlacingPillView`: small glass pill at the top centre under the top bar: icon, "Placing
  **Woodcutter**", cost, ✕ button.
- `ConfirmBarView`: glass bar above the build bar: text (bad tone when not ok), Cancel and
  **Build** (primary, disabled when not ok).
- Map: ghost from SceneView; tap → `model.tapCell`. While placing, `toCell` uses the footprint
  centre offset (task 06).

## Done when (Mac, dev server)
Join a game on **dev** (never build on prod for testing), the main base is suggested and can be
built with Build; a woodcutter can be placed by two taps; a refused spot shows the reason;
category with locked buildings shows the lock reasons.
