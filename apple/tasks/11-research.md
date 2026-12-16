# 11 · Research book (#87)

## Goal
The library's research book as in the browser: stock, header with library level and upgrade,
tiers, groups of techs with their state, details of the chosen tech, Research button.

## Browser reference
`client/src/library.ts` (`renderResearch`, `techState`, `techCard`, `detailHtml`,
`describeTech`, `goodsFrom`, `costText`, `missingText`, `techIcon`, `initResearch` — clicks on
cards select, the Research button sends `research`, the library upgrade sends `upgrade` for the
library), `client/src/tech-groups.ts`, `client/src/main.ts` (`openBook('research')`,
`closeBook`, `renderBook`, icons for library/harbor/caravan per level), `client/index.html`
`#research`, `style.css` `.book*` (the book has its own paper-like look: keep the colours of
`.book`, `.book-frame`, `.book-head`, `.book-tiers` — read them from the CSS).

## Core
`ResearchView { stock: Chip[], head: { title, level, text: Rich, upgrade: Button | null },
tiers: { label, active }[], groups: { name, techs: { id, name, icon, state: 'done' |
'available' | 'locked' | 'missing', stateText, selected, action }[] }[], detail: { title,
icon, text: Rich[], cost: Rich, missing: string?, research: Button | null }, close: Button }`.
The selected tech is core state (default: first available, like the browser).

## Swift (`apple/Plebus/UI/Overlays/ResearchBookView.swift`)
Full-screen cover with the book styling; portrait: tiers as a horizontal chip row, groups as a
list, the detail as a bottom sheet that appears when a tech is tapped; landscape: list left,
detail right (like the browser's two columns). Close button "Back to the game".

## Done when (Mac)
For a player with a library the book shows the same states and costs as the browser;
researching sends `research`; locked techs explain why.
