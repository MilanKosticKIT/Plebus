# 13 · Statistics and reserves, victory, pause menu, save/load, encyclopedia (#89)

## Goal
All remaining overlays of the browser.

## Browser reference
- Statistics: `client/src/ui.ts` `renderStats` (player chips with residents, per-resource
  table: production, use, net per minute; `rate`), `client/src/main.ts` `openStats`,
  `closeStats`, `renderStatsView` (incl. the **reserves** editor `#stats-reserves`:
  `setReserve` per good on change), `economy()` from `shared/src/economy.ts`,
  `client/index.html` `#stats` (+ hint text).
- Victory: `main.ts` `showVictory` (title "You win!" / "<name> wins!", text with goal and
  `formatPlayTime`), shown once per game (`victoryShownFor`), "Play on".
- Pause menu: `index.html` `#menu` — save form (`saveGame` with a name; default name like the
  browser fills it), the **touch** controls list (`.for-touch` `dt/dd` texts), Encyclopedia,
  Nerd mode on/off, Load game, Main menu (`leaveGame`), the hint text, **End game for
  everyone** (`closeGame`, with the browser's confirmation if any), Back to the game, version.
  `main.ts` `openMenu`, `closeMenu`, menu handlers, `noGame` with `closed` toast.
- Encyclopedia: `main.ts` `openHelp(page)` (keeps the last page unless a page is asked for),
  `closeHelp`; static site at `<server>/manual/` (`building-<type>.html`, `index.html`).

## Core
`StatsView`, `PauseMenuView`, `victory`, `help: { url }` (absolute URL built from the server
choice passed in `init`, so the core does not need to know hosts: pass `manualBase` in init).

## Swift
- `StatsView.swift`: full-screen cover; player chips (horizontal scroll); table as a `Grid`
  with good icon, production (good tone), use (bad tone), net; reserves: one row per good with
  a number field; hint; Back.
- `PauseMenuView.swift`: glass card sheet; Save field + Save button; controls list (touch);
  buttons in the browser's order; End game in bad colour.
- `VictoryView.swift`: glass card with the trophy (draw the browser's SVG trophy with SwiftUI
  `Path`s — `ART-FALLBACK`), title, text, Play on; haptic `success` when it appears.
- `EncyclopediaView.swift`: `WKWebView` in a sheet (`UIViewRepresentable`), top bar with
  "Encyclopedia", Open in Safari (`UIApplication.shared.open`), ✕; dark background while
  loading; keeps the page between openings (keep one web view instance in `AppModel`).

## Done when (Mac)
Statistics match the browser for the same game; reserves edits send `setReserve`; saving on
**dev** shows the "Saved “…”" toast; the encyclopedia opens on the building's page from `?`.
