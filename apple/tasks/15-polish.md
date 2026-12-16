# 15 · App icon, launch screen, haptics, art fallbacks and art requests (#91)

## Goal
The app looks finished: icon, launch screen, crisp good icons, haptics, and every new graphic
has a fallback and an art request.

## Deliverables
- **Good icons**: the five vector icons of `client/src/atlas.ts` `resourceIcons` (wood, stone,
  fish, bread, money) and the people icon (`PEOPLE_ICON`) as SVG files in
  `Assets.xcassets/good-wood.imageset/good-wood.svg` etc. with `Contents.json`
  (`"properties": { "preserves-vector-representation": true }`, single universal SVG entry).
  The painted goods (boards, iron, nails, paper, tiles, glass, windows, cider, furniture,
  books, wool, cloth) are cut from their atlases at runtime (`ArtCatalog`, cells from
  `art()`), inset 8 px like `atlasSvg`. `GoodIcons.swift` returns a `UIImage` per resource,
  cached, sized for text (16 pt) and for cards (32 pt).
- **App icon**: `AppIcon.appiconset/icon-1024.png` (1024 × 1024, no transparency). Until a
  painted icon exists (art request below), use the browser's favicon motif: green rounded
  square `#38a169` with the white roof/house path of the favicon in `client/index.html`.
  Write it as `apple/art/icon.svg` and a small Node script `apple/scripts/icon.ts` that
  rasterises it to PNG with plain pixel math (no new dependency; the motif is a rounded square
  and one polygon). If that is too fiddly, commit only the SVG and note the Mac command for
  tonight in README: `qlmanage -t -s 1024 -o . apple/art/icon.svg` or `sips`. `ART-FALLBACK`.
- **Launch screen**: `UILaunchScreen` with background colour `LaunchBackground` (#0b1220) and
  no image (fast, matches the game).
- **Haptics**: `light` on build/upgrade sent, `success` on research done (core can detect a new
  tech in `research`), trade, victory; `warning` on a refused action toast; `error` on
  connection lost. All decided by the core's `haptic` output.
- **Art requests**: `art/areas/apple-app.md` in the format of the other files in
  `art/areas/` (title, cell size, code reference, prompt, requirements table with status):
  app icon 1024 × 1024 (status planned, fallback: favicon motif), optional painted launch
  image (planned), anything else the app draws itself (badge, status signs, trophy) with its
  fallback. Add the new file to `art/README.md`'s list if there is one.
- Accessibility basics: buttons have labels (the browser's `aria-label`s), Dynamic Type for
  menus (the HUD may stay fixed-size), VoiceOver reads chips as "Wood 12 of 60".

## Done when (Mac)
Icon on the home screen, no white flash at launch, icons crisp at 3×, haptics felt on the
device.
