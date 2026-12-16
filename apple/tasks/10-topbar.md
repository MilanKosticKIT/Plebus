# 10 · Top bar, speed and pause, connection, toasts, zoom buttons (#86)

## Goal
The HUD around the map: who I am, my goods and people, the other players, game speed and
pause, statistics and menu buttons, the pause banner, "Connection lost" and toasts.

## Browser reference
- `client/src/ui.ts`: `renderTopBar` (me button, money chip with gold goal, good groups
  `GOOD_GROUPS` that open/close on tap (`bindGoodGroups`, `openGroups`), chips with
  `amount / capacity` and `full` state, people with goal, other players with residents),
  `visibleGoods`, `toast` (3 s; `error` red, `info` neutral).
- `client/src/main.ts`: speed handler (`setSpeed`), `togglePause` (only the host may: player 1
  or the next one online), `renderPause` (banner text "Paused by …" and Resume for the host),
  `centerOnMine`, zoom buttons (`ZOOM_STEP`), `Connection` online/offline → `#offline`,
  stats button, menu button, player buttons → statistics of that player.
- `client/index.html` `#top`, `#paused`, `#zoom`, `#offline`, `#toasts`;
  `style.css` phone rules (`#top` wraps to two rows on phones; `--top-h`).

## Core
`TopBarView { me: Button (name + dot), money: Chip, groups: { id, name, open, full, head:
Chip, chips: Chip[], toggle: Button }[], people: Chip, players: Button[], speed: { pause:
Button (shows play icon when paused), options: { label, active, action }[], canPause: bool },
stats: Button, menu: Button }`, `Chip { icon: Part, amount: string, cap: string?, full: bool,
title: string }`. `pauseBanner`, `offline`, `toasts`, `zoom.home` (the camera output does the
centring; `+`/`−` are local camera actions in Swift).

## Swift
- `TopBarView`: glass bar at the top inside the safe area (under the Dynamic Island in
  portrait). Portrait: row 1 = me, money, people, speed control, stats, menu; row 2 =
  horizontally scrolling goods groups and other players. Landscape: one row, goods scroll.
  Chips: icon 16 pt, bold amount, muted `/ cap`; full chips amber/bad as in CSS (`.res.full`).
  A group head shows its first good's icon + count + first word of the group name and toggles.
- Speed: segmented `⏸/▶ 1× 2× 5×`; disabled pause when `canPause` is false.
- `PauseBanner`: glass capsule under the top bar.
- `ZoomButtons`: vertical glass stack at the right edge above the build bar: `+`, `−`, target
  (SF Symbols `plus`, `minus`, `scope`); `+`/`−` zoom the camera by `ZOOM_STEP` around the
  screen centre (local), target sends the core's `zoom.home` action.
- `OfflineBanner`: like `.offline` (top centre, bad colour) — "Connection lost, reconnecting…".
- `ToastsView`: stack above the build bar, newest at the bottom, each glass with bad/neutral
  tint, fade out at `until`.

## Done when (Mac)
Numbers match the browser for the same player; groups open/close; speed and pause send their
messages (pause only as host); turning on flight mode shows the offline banner and the app
reconnects when back.
