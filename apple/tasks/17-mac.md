# 17 · Mac as build machine: SSH for Claude, Xcode, GitLab runner (#93)

Done by **Milan with the local Claude session**, not by the cloud session. Milan's MacBook
Pro M1 Pro, 16 GB.

## Tonight (first session together)
1. macOS up to date; Xcode 26 from the App Store; first launch installs components; iOS 26
   simulator runtime (Xcode → Settings → Components); `sudo xcodebuild -license accept`.
2. Homebrew; `brew install xcodegen node git` (Node only for `npm run build:core` and the core
   tests; the bundle is committed, so Node is optional for building the app).
3. Apple ID in Xcode → Settings → Accounts; personal team is enough for running on Milan's
   iPhone (apps expire after 7 days); for TestFlight the paid Apple Developer Program
   (99 USD/year).
4. iPhone: Settings → Privacy & Security → Developer Mode on; connect by cable once, trust.
5. Clone `misc/plebus` (or pull), `git switch app/iphone`, `cd apple && cp
   Config/Local.xcconfig.example Config/Local.xcconfig` (team id), `xcodegen`, open, Run on the
   simulator, then on the iPhone.
6. Fix compile errors together; commit to `app/iphone`.

## So that Claude can build without Milan at the keyboard
- System Settings → General → Sharing → **Remote Login** on, only for Milan's user.
- From the NUC: an SSH key for Claude (`~/.ssh/id_ed25519_mac` on the NUC, public key in the
  Mac's `~/.ssh/authorized_keys`), host alias `mac` in `~/.ssh/config` with the Mac's LAN/VPN
  address. The Mac must be awake (Energy: prevent sleep when on power, or `caffeinate` while
  working).
- Claude then runs `ssh mac 'cd ~/Projects/plebus && git pull && apple/scripts/test.sh'` and
  copies screenshots back with `scp`.
- Keychain: `security unlock-keychain` is needed for signing over SSH (simulator builds need
  no signing).

## Later: GitLab runner (optional, when the Mac is often on)
- `brew install gitlab-runner`; register a **shell** executor with tag `macos`, for project
  `misc/plebus`, run as Milan's user (`gitlab-runner install && gitlab-runner start`).
- CI job `ios` (only for changes under `apple/**`, `shared/**`, `client/src/assets/**`):
  `apple/scripts/test.sh`; `allow_failure: true` while the Mac may be off; artifacts
  `ui-shots/app/`.
- A laptop is not a server: if builds should run reliably, a used Mac mini M1/M2 later.

## Not possible / not recommended
A macOS VM on Proxmox (Apple's licence allows macOS only on Apple hardware, no Metal GPU in the
VM, Intel-only macOS ends with macOS 26).
