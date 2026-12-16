# 20 · The app on the iPad (ticket: open)

Goal: Plebus runs as a real iPad app (not the scaled-up iPhone app), from the same code.

## Swift
- `project.yml`: `TARGETED_DEVICE_FAMILY: "1,2"` (today "1", iPhone only).
- Layout by size class, not by device: on regular width the panel and the build bar sit at the
  side instead of sheets from below; market, research, statistics and news as a sidebar or
  popover instead of a full sheet.
- Any window size (Stage Manager, Split View): drop `UIRequiresFullScreen` (open question in
  STATUS.md) and check that map and top bar survive narrow windows.
- Keyboard and trackpad as in 19 (same shortcuts, hover tooltip, right click = cancel).
- Apple Pencil: a tap is enough, nothing of its own.

## Core
No change expected; the view models are the same on every device.

## Done when
On the iPad Pro 13″ and the iPad mini simulators, portrait and landscape, a game is well
playable, the app works in Split View, and STATUS.md is updated.
