# 23 · Accessibility: VoiceOver, Dynamic Type, Reduce Motion (#100) — Schreib-Session

## Core
- Every `Button` view model gets an `a11y` label when its visible label is only an icon or a
  number (speed `2×` → "Speed 2 times", bell → "News, 3 unread", zoom buttons, ✕ buttons, good
  chips → "Wood 12 of 60, full"). Port the browser's `aria-label`/`title` texts first
  (`client/index.html`, `ui.ts`), invent only where the browser has none.
- `Rich` gets a plain-text rendering helper on the Swift side; the core may add
  `{ text, a11y }` for parts whose spoken form differs (icons: "wood").
- Tests: every button in every fixture has a non-empty label or `a11y`.

## Swift
- `.accessibilityLabel` / `.accessibilityValue` from the view models on all buttons, chips,
  rows; the map: an `accessibilityElement` describing what is selected and a rotor-free
  summary ("Map, 131 buildings, your woodcutter level 2 selected").
- Group panel rows (`.accessibilityElement(children: .combine)`), headings
  (`.accessibilityAddTraits(.isHeader)`) on sheet titles.
- Dynamic Type: menus, sheets, panel and news use text styles (`.body`, `.headline`,
  `.caption`) and grow; the HUD (top bar, build bar) stays fixed but caps at
  `.dynamicTypeSize(...DynamicTypeSize.xxxLarge)`.
- Reduce Motion (`@Environment(\.accessibilityReduceMotion)`): no animated camera moves
  (`centerOn` jumps), no ship fade/approach animation (place it), toasts without slide.
- Increase Contrast: muted text uses the bright text colour.
- Hit targets ≥ 44 × 44 pt everywhere (check the small badge and segmented controls).

## Try on the Mac
VoiceOver in the simulator (Accessibility Inspector): main menu, join, build a woodcutter only
with VoiceOver; Dynamic Type at the largest size in menus and panel; Reduce Motion on.
