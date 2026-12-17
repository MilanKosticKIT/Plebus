# 27 · More core tests: 2.0 features and scene deltas (#104) — Schreib-Session

Fully testable without a Mac; the more the core is proven, the less the Prüf-Session has to
find by hand.

## Tests to add (`apple/core/test/`)
- **News (#22)**: unread count ("9+"), order newest first, quests on top, switches for
  warnings/trader/milestones hide and show, `newsRead` sent on opening, toasts for news that
  arrive after joining (not for old ones), warnings red. Compare with the browser's
  `client/src/news.ts` output for the same world (like `view.test.ts` does for the panel).
- **Village quests (#25)**: accept / decline / deliver buttons send the right messages; progress
  bar values; emergency quests.
- **NPC village (#24)**: village buildings in the scene (colour, no bars), tip text, the village
  trader section in the market (prices, reputation, master builder), "Upgrade free" in the
  panel sends `upgrade` with `free: true` only when allowed.
- **Computer opponent (#19)**: new-game setting, game description, nerd section.
- **Scene deltas**: property-style test — play a bot game for N minutes, after every state
  apply `scene(known)` deltas to a copy and compare with a full `scene()`; must be equal at
  every step (this guards `SceneView.merged(over:)` in Swift too: write the sequence as a
  fixture and replay it in a PlebusKit test).
- **Keyboard/hover** (after #98): covered there.
- **Robustness**: `server()` with unknown message types and unknown fields (a newer server)
  must not throw.

## Done when
`npm test` green, new fixtures decode in `swift test`, STATUS.md lists what the tests found
(bugs fixed in the core count as part of this task).
