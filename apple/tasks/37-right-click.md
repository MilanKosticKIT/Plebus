# 37 · Right click stops placing — Schreib-Session (Milan, 2026-12-17; GitLab ticket still to create)

Milan: "When pressing right click in building mode, e.g. the woodcutter, I want to stop the
building mode."

## Cause
Not the build menu: 1, 1 closes it (keys.test.ts). The app sends a right click from a
`UITapGestureRecognizer` with `buttonMaskRequired = .secondary`, which apparently never fires on
Mac Catalyst. Also the app sent it as `cancel` (the Esc cascade), while the browser's right click
(`main.ts` `onCancel`) is: plant mode → placing → selection, menus untouched.

## Fix
- Core event `rightClick` = the browser's `onCancel` (plant mode off, else placing off, else
  deselect; an open build menu stays open, like in the browser). Tests.
- `MapScene`: on Mac Catalyst the right click comes from a `UIContextMenuInteraction` that
  shows no menu (the system's right-click hook); iPad keeps the secondary-button tap. Both send
  `rightClick`.

## Try on the Mac
Press 1, 1 (woodcutter ghost follows the mouse) → right click on the map: the ghost is gone,
nothing is built. Right click with a building selected: deselected.
