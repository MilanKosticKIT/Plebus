# 30 · Bug: research detail, square corners above the round Research button (ticket: open, label bug)

Found by Milan on the iPhone 17 Pro Max (2026-12-17), research book → Sawmill: the card with the
cost and "Finished at once" ends with square lower corners right on top of the round
"Research" button. It looks like a strange cut-off section.

## Cause (likely)
`Plebus/UI/Overlays/ResearchBook.swift` detail view: the `CoreButtonView` for
`detail.research` is the last row of the same `Section` as cost and note, with
`.listRowBackground(Color.clear)` and no insets. The section's rounded corners belong to its
last row, which is now the clear button row, so the cost card above keeps square corners and
touches the button. The same pattern is used for `upgrade` (line ~102).

## Fix ideas
- Put the button in its own `Section` (clear background), or below the list
  (`safeAreaInset(edge: .bottom)`), with spacing above it.
- Same for the library upgrade button.

## Done when
The cost card has four round corners, the button stands apart from it, in the research and the
library upgrade view. STATUS.md.
