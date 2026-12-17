# 35 · Settings menu with UI size — Schreib-Session (Milan, 2026-12-17; GitLab ticket still to create)

Milan: "a proper settings menu in the main menu and in the pause menu; there I should also be
able to choose the size of the UI, on a 4K screen the things are quite small."

App only (the browser has no settings page; it zooms with the browser). Note it in STATUS.

## Core
- New overlay `settings` (`SettingsView`): title "Settings", then
  - "Interface size": 75 %, 100 % (default), 125 %, 150 %, 200 % (`settings.uiScale:<n>`),
  - "Frame rate" (moved from the pause menu), "Sound: on/off", "Nerd mode: on/off",
    "Map renderer" (nerd mode only) — all moved out of the pause menu,
  - "Done" (`settings.close`).
- Main menu: row "Settings" (`main.settings`); pause menu: "Settings" (`menu.settings`).
  Closing returns to where it was opened (pause menu again, or the main menu). Esc / cancel
  close it like the other overlays.
- `uiScale` persisted (store op `{set:'uiScale'}`, `InitData.uiScale`), `AppView.uiScale`
  (number, 1 = 100 %) for Swift.
- Tests: open from both places, close goes back, every option sends its store op, default 1.

## Swift
- `RootView`/`GameScreen`/sheets: scale the HUD and menus by `view.uiScale` (lay out at
  size ÷ scale, then `scaleEffect` from the top-left corner); the map is not scaled (it has
  its own zoom). `SettingsSheet` with the core's groups (`CoreSegmentedPicker`, `CoreButtonView`).

## Try on the Mac
4K screen: Settings → 150 % → top bar, panel, build bar, sheets are bigger, text sharp, taps
hit; 75 % smaller. Restart: kept. Pause menu → Settings → Done → back in the pause menu.
