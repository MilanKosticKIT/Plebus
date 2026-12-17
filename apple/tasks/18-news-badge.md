# 18 · News count readable on the bell (#94) — Prüf-Session

Needs a look at the device, so the Mac session does it.

Bug found by Milan on the iPhone 17 Pro Max (2026-12-16): the red count of unread news on the
bell in the top bar (#22) lies **behind** the bell. One sees that there is news, not how much.

## Cause (likely)
`Plebus/UI/Game/TopBar.swift` `newsButton`: the count is an `.overlay` on the glass circle
button. The buttons sit in a `GlassGroup` (`GlassEffectContainer`), and the container draws the
Liquid Glass of its children over their overlays, so over the count too.

## Swift
- Draw the count outside the glass: e.g. as an overlay on the whole `GlassGroup` anchored to the
  bell, or as its own `.glassEffect(.regular.tint(.plebusBad))` capsule, or check whether
  `zIndex` / `compositingGroup` lift it above the glass.
- Red capsule, white bold digits, top right of the bell, `allowsHitTesting(false)`.
- No core change: `TopBarView.news` and `newsCount` ("3", "9+") stay as they are.

## Done when
On the iPhone (portrait and landscape), in a dev game with unread news, the count is fully
readable, covers neither the statistics nor the menu button, and disappears once the news are
opened. STATUS.md updated.
