# 19 · The app on the Mac (ticket: open)

Not to be confused with 17 (the Mac as build machine). Goal: Plebus runs as an app on Milan's
Mac (Apple Silicon), from the same code as the iPhone app. The TypeScript core stays the same;
Swift only shows, as before.

## Decide first (write the choice into STATUS.md)
- **Designed for iPad** on Apple Silicon: least work, but iPad layout and touch idioms.
- **Mac Catalyst**: UIKit/SwiftUI app with Mac window, menus and pointer.
- **Own macOS target**: SwiftUI and SpriteKit run natively; `UIViewRepresentable` parts
  (WKWebView, haptics) need macOS counterparts.
Recommendation to check: start with Catalyst or "Designed for iPad", move to a macOS target only
if they fall short.

## Swift
- Freely resizable window: map, bars, panel and sheets adapt (today `UIRequiresFullScreen`,
  only the iPhone's portrait/landscape).
- Mouse and trackpad: click = tap, right click / Esc = cancel (`{ e: 'cancel' }`, like the
  browser), scroll wheel / pinch = zoom, drag = pan, **hover = tooltip** (`pressCell` /
  `pressEnd` today come from a long press).
- Keyboard: the browser's shortcuts (B, P, I, E, Space …). The core already sends `key` parts;
  the phone only hides them.
- Menu bar: New game, Save, Load, Encyclopedia, Pause.
- Signing, `xcodebuild` for the Mac destination, UI tests on the Mac.

## Core
Only if needed: the browser already does pointer and keys, so port missing events 1:1 from
`client/src/main.ts` (e.g. hover tooltips) instead of inventing them in Swift.

## Done when
The app starts on the Mac against dev, a game can be played with mouse and keyboard (build,
panel, market, news), the window can be made small and large, and STATUS.md names the chosen
way and what is still missing.
