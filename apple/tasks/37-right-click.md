# 37 · Right click stops placing — Schreib-Session (Milan, 2026-12-17; GitLab ticket still to create)

Milan: "When pressing right click in building mode, e.g. the woodcutter, I want to stop the
building mode."

## Cause
The app sends a right click as `cancel` — the Esc cascade, which closes the open build menu
first. Picking with 1, 1 leaves the build menu open, so the first right click only closes the
menu and placing goes on. The browser's right click (`main.ts` `onCancel`) is different:
plant mode → placing → selection, no menus.

## Fix
- Core event `rightClick` = the browser's `onCancel` (plant mode off, else placing off and the
  build menu closed with it, else deselect). Tests.
- `MapScene.handleSecondaryClick` sends `rightClick`.

## Try on the Mac
Press 1, 1 (woodcutter ghost follows the mouse) → right click on the map: the ghost is gone,
nothing is built. Right click with a building selected: deselected.
