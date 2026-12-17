# 36 · Keyboard shortcuts stop working (macOS error sound) — Schreib-Session (Milan, 2026-12-17; GitLab ticket still to create)

Milan: "I can not always use the shortcuts. I get the error sound of macOS when I press 1 or R.
Right after the app start 1 and 1 again worked (woodcutter)."

## Cause
The keys reach the core only through SwiftUI's `.focusable()` + `.onKeyPress` (`GameKeysModifier`).
Once something else takes the focus (a click on the map, a button, a closed sheet), the press
goes up the UIKit responder chain unhandled and Catalyst beeps.

## Fix
- Catch the keys before focus matters: a `UIApplication` subclass (`NSPrincipalClass` in
  Info.plist) whose `sendEvent(_:)` looks at key presses. Game keys (the browser's set) go to
  the core and are not passed on — unless a text field is being edited (the browser's INPUT
  rule) or Command/Control/Option is held. Everything else goes on as before.
- The key-name rules (browser names, which keys count) move to PlebusKit (`GameKeyNames`)
  with Linux tests; `GameKeysModifier` goes.

## Try on the Mac
Click the map, a panel button, open and close research, then press 1, 1, R, Space, Esc: no
beep, every key works. Typing a save name in the pause menu still types (no shortcuts).
⌘Q, ⌘S etc. still work.
