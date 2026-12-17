# 24 · App Store and TestFlight: texts, privacy, screenshot plan (#101) — Schreib-Session

Everything here is text and configuration — no Mac needed to write it.

## Deliverables (`apple/store/`)
- `metadata/de-CH/` and `metadata/en-US/` (fastlane `deliver` layout, plain text files, even
  if fastlane is not used): `name.txt` (Plebus), `subtitle.txt` (≤ 30 chars),
  `description.txt` (≤ 4000; what the game is: build a small economy on a shared island,
  multiplayer in real time, research, trade, the village; based on the browser game),
  `keywords.txt` (≤ 100 chars, comma separated), `promotional_text.txt`,
  `release_notes.txt` (from `CHANGELOG.md` / the changelog fragments), `support_url.txt`
  (https://plebus.milan-kostic.ch), `privacy_url.txt` (see below).
- `privacy.md`: the App Store "App Privacy" answers — no tracking; data collected: the player
  name (chosen, linked to the game, not to the person) and game actions sent to the server;
  no analytics, no crash reporting besides Apple's. Must match `PrivacyInfo.xcprivacy`.
- `apple/store/privacy-policy.md` → also served by the game server? **No server change** —
  write the text; Milan decides where to host it (note in STATUS.md as a question).
- `review-notes.txt`: how App Review can try the game (dev or prod server? a demo game that
  always runs — question for Milan in STATUS.md), that it needs the network.
- `screenshots.md`: the plan for App Store screenshots (6.9″ iPhone 17 Pro Max 1320 × 2868,
  later 13″ iPad): which screen, which game state, caption text per screenshot (de/en), and
  how `apple/scripts/shots.sh` produces them (extend the script with a `--store` mode that
  launches with a launch argument selecting a prepared dev game and hides the nerd/debug UI).
- `ExportOptions.plist`, `README.md` TestFlight section: check they match (team from
  `Local.xcconfig`, `app-store-connect`, upload).
- Version/build numbers: `MARKETING_VERSION` and the shown label come from
  `apple/scripts/version.ts` (xcodegen `preGenCommand`, writes `Config/Version.xcconfig`, the
  rule of `ci/version.ts`). Still to do: `CURRENT_PROJECT_VERSION` = a number that grows (e.g.
  the GitLab pipeline id, or `git rev-list --count HEAD`), written by the same script.
- Age rating answers (`age-rating.md`): no violence beyond hunting animals shown, no chat,
  no purchases → 4+.

## Questions to write into STATUS.md for Milan
Where the privacy policy lives; which server App Review uses; whether the app needs a demo
account/game; App Store name availability ("Plebus").
