# 05 · Main menu, game list, new game with preview, load, login (#81)

## Goal
The screens before the game look and behave like the browser's overlays on a phone.

## Browser reference
`client/index.html` (`#main`, `#newgame`, `#load`, `#login`), `client/src/main.ts`
(`renderMain`, `describeGame`, `describeGoals`, `formatPlayTime`, `renderConfigurator`, the
`newgame-form` handlers, `openLoad`, `renderSaves`, `renderLogin`, colours/continue/join/back
handlers), `client/src/preview.ts`, `client/src/style.css` (`.overlay`, `.card`, `.segmented`,
`.save-list`, `.colors`, `.swatch`, phone media queries). Screenshots of the browser on this
phone: run `tests/ui.mjs` or look at `ui-shots/iphone-*.png` if present.

## Core (apple/core)
View models (already sketched in task 02, complete them here):
- `MainMenuView`: `continue: Button | null` (shown under the same condition as
  `main-continue`), `current: Rich` ("Your game: …"), `games: { id, title ("2 players" /
  "No players yet"), date ("paused · played 1 h 5 min"), meta: Rich (map text + player dots),
  open: Button }[]`, buttons New game, Load game, Encyclopedia, `version`.
- `NewGameView`: one entry per segmented control in the order of `index.html` (`start`,
  `mapType`, `mapSize`, `peopleGoal`, `goldGoal`) with `label`, options
  `{ label, small?, selected, action }`; `seed` (string), `randomSeed: Button`, `hint` (the
  paragraph text), `preview: { width, height, tiles }` (tiles = one char per cell from
  `generateTiles` + `TERRAIN_CODES`, recomputed only when settings change), `sizeText`
  (`preview-size` text), `back`, `start`.
- `LoadView`: `loading: boolean`, `saves: { id, name, date (localised like the browser:
  `toLocaleString()` — JavaScriptCore formats with the device locale), meta, load: Button }[]`,
  `empty` text, `back`.
- `LoginView`: `title` ("Join this game: …" as Rich), `continueAs: Button[]`, `name` (current
  text, max 16), `colors: { color, selected, enabled, action }[]`, `error`, `join`, `back`.

Events: `input` for `name` and `seed` (seed: digits only, `min(value, 2^31)` like the
browser), button ids for everything else.

## Swift (apple/Plebus/UI/Screens)
- `MainMenuView`: centred glass card (max width 420 pt, scrolls when the phone is in
  landscape), title "Plebus" (large, bold), subtitle, primary Continue, list of running games
  as tappable rows (bold title, date, meta in muted small text), New game / Load game
  (`action big` = full-width secondary buttons), Encyclopedia (secondary), version (muted, small,
  centred; long-press → server switch sheet prod/dev — writes `plebus.server`, reconnects).
- `NewGameView`: card with segmented pickers built from `NewGameView.groups` (custom segmented
  control: equal-width capsules, selected = accent background, `small` text under the label),
  seed `TextField` with `.keyboardType(.numberPad)` + dice button, hint text, **preview**: a
  `Canvas` (or `Image(uiImage:)` rendered once into a `UIGraphicsImageRenderer`) with one pixel
  per cell using exactly `preview.ts` `COLORS`, `.interpolation(.none)`, aspect-fit into the
  frame; on the phone the map fills the frame (browser: `toScale = false` on phones). Back and
  Start game buttons; **Start game must be visible without scrolling in portrait** (the browser
  UI test checks the same).
- `LoadView`: list of saves; empty text; Back.
- `LoginView`: "Plebus", game description, Continue-as buttons, name `TextField` (max 16,
  `.textInputAutocapitalization(.words)`, submit = Join), colour swatches (36 pt circles,
  selected = white ring, taken = 30 % opacity and disabled), error text in bad colour, Join
  (primary), Main menu (secondary).
- All buttons call `model.send(button.action)`; text fields send `input` events on change.

## Done when (Mac)
On the iPhone 17 Pro Max simulator in portrait and landscape: the main menu shows prod's
running games; New game shows a preview that changes with the settings (do **not** press
Start on prod unless Milan agrees — use the dev server for that); a game from the list opens
the login with free colours; Back returns.
