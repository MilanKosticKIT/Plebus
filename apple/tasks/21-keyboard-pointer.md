# 21 · Keyboard, mouse and hover (#98) — Schreib-Session

Basis for the iPad (#96) and the Mac (#95): both have hardware keyboards, trackpads and mice.
The browser already does all of it, so port it into the core; Swift only translates input.

## Browser reference
- `client/src/main.ts`: the second `window.addEventListener('keydown', …)` handler (game keys:
  `R` research, `M` market, `S` statistics, `I` news, `E` encyclopedia, `B` build bar, `1–9`
  build categories/cards via `buildKey`, `Esc` cascade (plant mode → build menu → placing →
  selection → menu), `U` upgrade, `P` pause/resume building, `Delete` demolish, `Space` pause
  game, `+`/`=`/`-` zoom, `H` home, `N` nerd), the overlay rules at its top (menu, stats, news,
  books close with Esc or their own key; nothing while typing in an input), the help overlay's
  Esc handler.
- `client/src/scene.ts` `bindInput`: right click = cancel, wheel = zoom around the pointer
  (`Math.pow(1.0015, -deltaY)`), mouse drag threshold 5 px (touch 10), `pointerleave` clears
  the hover.
- `client/src/main.ts` `onHover` + `hoverTip`: the tooltip follows the pointer; while placing a
  woodcutter/warehouse/market/chapel/meadow building the area preview follows the pointer too
  (`showArea`).
- `client/src/ui.ts` `buildKey`.

## Core (`apple/core`)
- New events:
  `{ e: 'key'; key: string; shift?: boolean; meta?: boolean }` (key names like the browser's
  `KeyboardEvent.key`: `'r'`, `'Escape'`, `' '`, `'Delete'`, `'1'` …) and
  `{ e: 'hoverCell'; x: number; y: number } | { e: 'hoverEnd' }`.
- `key`: port the handler 1:1, including the "only on screen game, not while an input has
  focus" rule — Swift sends `key` only when no text field is focused. Zoom keys and `H` return
  a `camera` output (`zoomBy` with the factor, `centerOn`) because zooming is Swift's.
- `hoverCell`: what `onHover` does (tip, area preview while placing, nerd hover rows). Unlike
  `pressCell` it does not need a long press. `hoverEnd` = `pointerleave`.
- Show keyboard hints (`{key}` parts) when the device has a hardware keyboard: `init` gets
  `keyboard: boolean`, and a new event `{ e: 'keyboard'; present: boolean }` changes it.
  Touch-only texts (pause menu "Touch" list) vs. the browser's "Controls" list: show the
  controls list when a keyboard is present, like the browser's `.for-keys` / `.for-touch`.
- Tests: every key of the handler, the Esc cascade in each state, keys ignored in menus/books,
  hover tip and area preview while placing, hint parts on/off.

## Swift
- `Plebus/Input/KeyCommands.swift`: SwiftUI `.onKeyPress` on the game screen (iOS 17+) for
  letters, digits, space, delete, escape, `+`/`-`; map `KeyPress` to the browser's key names;
  send `{e:'key'}`; return `.handled` only if the key is one of the browser's. Also
  `UIKeyCommand`-style discoverability: a `.keyboardShortcut` on the visible buttons where
  natural (menu button: Esc is already the system back on iPad, keep it simple).
- Pointer: `MapView` gets `.onContinuousHover { phase in … }` (SwiftUI) → convert the location
  to a cell with the camera (same as the tooltip placement code) → `hoverCell` when the cell
  changes, `hoverEnd` on `.ended`. Throttle to cell changes only.
- Right click / secondary click on the map: `UIContextMenuInteraction` is wrong here; use a
  `UITapGestureRecognizer` with `buttonMaskRequired = .secondary` → `{e:'cancel'}`.
- Scroll wheel / two-finger trackpad scroll = zoom around the pointer (browser behaviour):
  `UIPanGestureRecognizer` with `allowedScrollTypesMask = .continuous` + `.discrete`, map
  `translation.y` to the browser's factor `pow(1.0015, -deltaY)`. Pinch on the trackpad already
  works through the pinch recogniser.
- Pointer hover effects on buttons: `.hoverEffect()` on the HUD buttons (iPad pointer).
- Keyboard presence: `GCKeyboard.coalesced != nil` (GameController framework) plus
  `NotificationCenter` `.GCKeyboardDidConnect/.GCKeyboardDidDisconnect` → `{e:'keyboard'}`.

## Try on the Mac (write into STATUS.md for the Prüf-Session)
iPad simulator with the Mac keyboard: every key of the list; Esc cascade; hover tooltip with the
Mac's mouse in the simulator (Simulator → I/O → Input → send pointer to device); right click
cancels placing; scroll zooms around the pointer.
