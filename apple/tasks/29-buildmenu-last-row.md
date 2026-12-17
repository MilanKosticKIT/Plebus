# 29 · Bug: the build menu cuts off its last row (ticket: open, label bug)

Found by Milan on the iPhone 17 Pro Max (2026-12-16, 22:38), portrait, category Workshops:
the third row (Joinery, Bookbindery, Weaving mill) is cut at the bottom; "Research
Bookbinding in the library" runs out of the card, and the card does not scroll further.

## Cause (likely)
`Plebus/UI/Game/BuildMenuSheet.swift` uses a `LazyVGrid` inside `FitOrScroll`
(`Plebus/UI/Game/FitOrScroll.swift`). `FitOrScroll` measures the content height with
`onGeometryChange` and makes the scroll view exactly that high (`min(content, maxHeight)`,
`.scrollBounceBehavior(.basedOnSize)`). A lazy grid does not lay out rows that are not yet on
screen, so the measured height is too small: the frame is short and the scroll view thinks
everything fits. Cards of different height (two or three lines of lock text) make it worse.

## Fix ideas
- A plain `Grid` / `VStack` of `HStack`s instead of `LazyVGrid` (at most a dozen cards).
- Or measure the scroll view's content size (`onScrollGeometryChange` → `contentSize`).
- Check the panel too: it uses `FitOrScroll` as well.

## Done when
Every category (portrait and landscape) shows its last row in full, or scrolls to it. STATUS.md.
