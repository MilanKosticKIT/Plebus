# 28 · Bug: the resource bar slides over and under the other controls (ticket: open, label bug)

Found by Milan on the iPhone 17 Pro Max (2026-12-17), landscape, game "Iphone First".

## What one sees
- The scrolling row of goods chips (money, fish, bread, wood, stone, residents) is drawn over
  the own-player button: "Iphone First" and the money "3359.7" lie on top of each other.
- At the other end the chips slide under or over the speed control, the bell, statistics and
  menu. Both directions: chips cover controls, and controls cover chips.

## Cause (likely)
`Plebus/UI/Game/TopBar.swift`, landscape branch: one `GlassGroup` (`GlassEffectContainer`)
holds the me button, the `ScrollView` with goods and players, the speed control and the round
buttons. The container renders the glass of every child itself, also of the chips inside the
`ScrollView`, so their glass is not clipped by the scroll view and morphs into its neighbours.
The me button has no width of its own in landscape and is squeezed.

## Fix ideas
- Like portrait: the `ScrollView` outside the shared container, with its own `GlassGroup`
  inside it; me button, speed and round buttons in their own containers.
- Give the me button a fixed or minimum width (portrait uses `maxWidth: 150`) and
  `layoutPriority`, so the scroll view takes the rest.
- Check `.scrollClipDisabled(false)` / `.clipShape` on the scroll view.
- Portrait: check the same while scrolling the goods row and the players row.

## Done when
On the iPhone in landscape and portrait, scrolling the goods row never covers the name,
speed, bell, statistics or menu, nor slides under them; the name stays readable. STATUS.md.
