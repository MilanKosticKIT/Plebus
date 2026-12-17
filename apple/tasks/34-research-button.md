# 34 · Research book button in the top bar (#110) — Schreib-Session

Milan (2026-12-17): a button for the research book as soon as it is available, so nobody has to
press `R` (there is no key on the iPhone) or look for the library on the map.

**Browser first.** #110 is built in the browser on develop. This task ports it once that is in
`app/iphone` (check `git log origin/app/iphone -- client/src/ui.ts client/index.html` for #110).
If it is not there yet, skip this task and take the next one.

## Expected behaviour (final details from the browser's implementation)
- The button appears once the player has a library (before that the book cannot open: "Build
  a library first"). Book symbol + "Research", narrow screens only the symbol; key hint `R`.
- Possibly a dot when a research is affordable, and the same for the market (`M`) — whatever
  the browser does.

## Core
`TopBarView` gets `research: Button | null` (and `market` if the browser has it), ported from
`renderTopBar`; tests and fixtures.

## Swift
A round glass button in the top bar next to statistics (SF Symbol `book.closed`, ART-FALLBACK
if the browser uses a painted icon: take the same atlas cell via `ArtStore`); in landscape the
same row; on iPad/Mac with its label. Hidden when `research` is null.

## Try on the Mac
New dev game: no button; build a library → the button appears; tap → the research book opens.
