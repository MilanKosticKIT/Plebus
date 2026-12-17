# CLAUDE.md — apple/ (native iPhone app)

You work on the native Plebus app for iPhone. Read `apple/PLAN.md` first, then the task file
you are on in `apple/tasks/`. The repository's root `CLAUDE.md` describes the game and its
browser client; this file overrides it where they differ.

## Where you work
Find your role in `apple/AUFTRAG.md` first:
- **Schreib-Session** (cloud, no Xcode): branch **`app/cloud`** only. Before each block of
  work merge the latest `app/iphone` into it (`git fetch origin && git merge origin/app/iphone`).
  Push `app/cloud`. The NUC session merges it into `app/iphone`.
- **Prüf-Session** (Milan's MacBook): branch **`app/iphone`**, follow `apple/AUFTRAG-MAC.md`.
  You cannot push yourself; ask Milan to `git push`.
- Never push to `main` or `develop`, never open a merge/pull request.
- You may not have access to GitLab, the homelab or k3s. That is expected. Do not try to reach
  `git.milan-kostic.ch` (except the Prüf-Session's git remote), the report page or the test page.
- You may reach `https://plebus.milan-kostic.ch` (prod) to look at real messages
  (`wss://…/ws`, send `{"t":"listGames"}` or `{"t":"watch","id":…}` only — **never** `join`,
  `build`, `newGame` or anything that changes a game; other people play there). Test on dev.

## How to report progress (git only)
- Tickets live in GitLab (#77–#93), which you probably cannot reach. Instead keep
  **`apple/STATUS.md`** up to date: tick what is done, write what is open, list anything you
  could not verify (e.g. "Swift not compiled") and questions for Milan.
- One commit per finished piece, message in **German**, ending with the ticket:
  `Kern: Gebäude-Panel als View-Modell (#85)`. Code, comments and README in **English**.
- At the end of a work session: STATUS.md updated, everything committed and pushed.

## Rules for the code
- **No game logic in Swift.** If the browser computes it (`client/src/*.ts`), the core
  computes it (`apple/core/src`), and Swift only shows the result or forwards the event.
  When in doubt, put it in the core: it is the part that can be tested without a Mac.
- **The browser is the specification.** Port behaviour 1:1 from the file and function named in
  the task: same texts (English), same numbers, same order of buttons, same conditions.
  When the browser does something odd, port it anyway and note it in STATUS.md.
- `apple/core` imports from `shared/src` and from Pixi-free `client/src` modules only. Never
  `pixi.js`, never the DOM (`document`, `window`, `localStorage`, `setTimeout`,
  `performance`). Time comes in as `now`.
- The contract is `apple/core/src/view.ts` ↔ `apple/PlebusKit/Sources/PlebusKit/View/`.
  Change both together, regenerate fixtures (`npx vitest run apple/core`), keep
  `swift test` green.
- Regenerate the bundle after every core change: `npm run build:core` (commit
  `apple/Plebus/Resources/plebus-core.js`).
- Swift: language mode 5, iOS 26 APIs (Liquid Glass), `@Observable` + `@MainActor` for UI state, SwiftUI
  first, UIKit only where SwiftUI cannot (WKWebView, haptics generator is fine). No
  third-party packages. Keep app-target code simple — it is compiled for the first time on
  the Mac, so every clever construct is a risk.
- Every new graphic or UI element has a drawn fallback (SF Symbol, SwiftUI shape, SpriteKit
  shape) marked with a comment `// ART-FALLBACK: …`, and an entry in `art/areas/apple-app.md`
  (file, size, motif, fallback) so ChatGPT can paint it later (see `art/README.md` or the
  existing files in `art/areas/`).
- Do not change the server or `shared/src` behaviour. Small moves of pure code out of
  Pixi files (see PLAN §2) are fine; run `npm test` and `npm run typecheck` after them.

## Checks before each commit
```sh
npm ci                      # once
npm test                    # includes apple/core tests
npm run typecheck
npm run build:core          # bundle up to date (a test checks it)
cd apple/PlebusKit && swift build && swift test   # if a Swift toolchain is available
```
If no Swift toolchain is available, try installing one (`swiftly`, or the swift.org tarball
for your Linux); if that is not possible, say so in STATUS.md and be extra careful.
