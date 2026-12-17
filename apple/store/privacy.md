# App Privacy answers (App Store Connect) — #101

Must match `apple/Plebus/Resources/PrivacyInfo.xcprivacy`.

## Tracking
**No.** The app does not track: no advertising, no data brokers, no third-party SDKs, no IDFA.

## Data collected
"Collected" means it leaves the device and the game server keeps it.

| Data type (Apple's category) | What exactly | Linked to the user? | Tracking? | Purpose |
|---|---|---|---|---|
| User Content → **Gameplay Content** | the game actions sent to the server (build, upgrade, trade, research, …) and the game state they make, saved with the game | No | No | App Functionality |
| User Content → **Other User Content** | the player name typed when joining a game (any name, not a real name), shown to the other players of that game | No | No | App Functionality |

Not collected: contact info, location, identifiers (no account, no device id — the session token
is random, made by the server for one game, stored only on the device), usage data, diagnostics
(no analytics, no crash reporting; Apple's own crash reports only if the user agrees to share them
with developers), purchases (there are none), health, financial data, contacts, browsing.

"Linked to the user": **No** — there is no account; a name and a random token belong to one game,
not to a person, and the server cannot tell who is behind them.

## Required reason APIs (in PrivacyInfo.xcprivacy)
- `NSPrivacyAccessedAPICategoryUserDefaults`, reason `CA92.1` (the app's own settings: sessions,
  nerd mode, frame rate, build bar, server choice, last camera).

## Network
The app talks only to the game server (`plebus.milan-kostic.ch`, `plebus-dev.milan-kostic.ch`)
over WebSocket (TLS) and opens the encyclopedia from the same host. No other host.
