# iPhone app

Pictures only the native iPhone app needs (`apple/`, branch `app/iphone`). The app uses the
game's painted atlases from `client/src/assets/` for everything on the map and in the menus;
this file lists what the app draws itself meanwhile. Every row has a drawn fallback in code,
marked `// ART-FALLBACK:`. Apple's own SF Symbols are fine as controls (Liquid Glass look) and
need no painting; they are listed so nobody paints them twice.

## Prompt

```
Area: the iPhone app of the game. App icon: a small medieval settlement seen slightly from
above, a gabled house with a red-tiled roof in front of green meadow and a strip of forest,
warm evening light, painted like the game's buildings. Reads at 60 px on a home screen: one
strong silhouette, no small details at the edge, no text, fills the whole square (iOS rounds
the corners itself), no transparency.
```

## Requirements

| File | Size | Motif | Used in | Fallback today | Status |
|---|---|---|---|---|---|
| `apple/Plebus/Resources/Assets.xcassets/AppIcon.appiconset/icon-1024.png` | 1024 × 1024, no alpha | app icon, see prompt | home screen | favicon motif (green square, light roof triangle), `apple/art/icon.svg` → `apple/scripts/icon.ts` | planned |
| `launch-image.png` (optional) | 1290 × 2796 | quiet dark meadow at dusk, nothing in the middle | launch screen | plain `LaunchBackground` #0b1220 | planned |
| `trophy.png` | 256 × 256, transparent | golden trophy cup with two handles on a dark-gold base | victory sheet (`VictorySheet.swift`) | the browser's SVG trophy drawn in a SwiftUI `Canvas` | missing |
| `goods-basics.webp` | see [goods](goods.md) | wood, stone, fish, bread, money | text icons | the browser's vector SVGs as asset-catalog images (`good-*.imageset`) | missing (same row as in goods.md) |
| `offline-manual.png` (optional) | 256 × 256, transparent | a closed book with a small crossed-out wifi wave on its cover | encyclopedia sheet when the page cannot load (#108, `EncyclopediaSheet.swift`) | SF Symbol `wifi.slash` in `ContentUnavailableView` | planned |
| (none, SF Symbols) | — | speaker on/off next to "Sound: on/off" | pause menu (#37, `PauseMenuSheet.swift`) | SF Symbols `speaker.wave.2` / `speaker.slash` | exists (symbol is the final look) |
| (none, SF Symbols) | — | gear for "Settings", speaker for sound, gauge for nerd mode | pause menu, settings sheet (Auftrag 35, `SettingsSheet.swift`) | SF Symbols `gearshape`, `speaker.wave.2`/`speaker.slash`, `gauge.with.dots.needle.33percent` | exists (symbols are the final look) |

Controls drawn as SF Symbols (no painting wanted): zoom `plus`/`minus`/`scope`, statistics
`chart.bar.fill`, news `bell.fill` (the browser's 🔔, red capsule for the count), menu `line.3.horizontal`, stop placing `xmark`, pause/play, build bar
`hammer.fill`/`chevron.down`, random seed `die.face.4`. Before the atlases have loaded:
`house.fill` (building icons), `person.2.fill` (residents), `circle.fill` (goods). On the map,
the browser's own drawn forest shapes stand in if `medieval-forest-regrowth.webp` cannot be
read (`ForestNodes.swift`). The news center and village market show the emoji of
`client/src/ui-icons.ts` until the painted interface icons of [ui.md](ui.md) exist.

3D models for the RealityKit prototype (#99) are listed in `art/areas/apple-3d.md`.
