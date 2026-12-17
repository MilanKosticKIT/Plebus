# 31 · Offline play: the game server inside the app (#108) — Schreib-Session

Decision Milan (2026-12-17): the app can be played without network and without the server —
single player against the computer opponent (#19), saves on the device. Milestone: iPhone app,
before the App Store release (App Review can play at once). Order: after #104.

## Idea
The server is TypeScript like the core. Run **the real lobby and game server** (`server/src/lobby.ts`,
`server/src/game-server.ts`, `shared/src`) inside the app's JavaScriptCore, next to the core.
The app talks to it with **the same JSON messages** as over the WebSocket. The core does not
know the difference; Swift only swaps the transport. No second implementation of the rules.

## Server refactor (small, no behaviour change, server tests stay green)
- `server/src/saves.ts`: extract an interface
  ```ts
  export interface SaveStorage { list(): SaveInfo[]; read(id: string): SaveData | undefined; write(id: string, data: SaveData): void; delete(id: string): void }
  ```
  `SaveStore` (Node `fs`) implements it; `Lobby` takes `SaveStorage`. `newSaveId` stays.
- `server/src/game-server.ts`: `randomUUID` from `node:crypto` → an injectable id function
  (default: `node:crypto`'s, so the Node server is unchanged); same for any other Node import
  found on the way. Lobby/game-server must not import `node:*` directly afterwards — move the
  Node defaults to `server/src/main.ts` or a `server/src/node-deps.ts`.
- `Date.now()` in `lobby.tick(dt, now = Date.now())` is fine in JavaScriptCore.
- Run `npm test` (server tests) and `npm run typecheck`; the GitLab pipeline's `ui-test` and
  `smoke.sh` must stay green (the NUC session runs them when merging).

## Local server bundle (`apple/core` or `apple/local-server/`)
- `apple/local-server/src/index.ts` → bundled like the core (Vite library mode) into
  `apple/Plebus/Resources/plebus-server.js`, defining `globalThis.PlebusLocalServer`:
  ```ts
  create(initJSON): void            // { saves: SaveData[] stored by Swift, uuidSeed? }
  connect(): number                 // a client id (the app is one client)
  message(clientId, raw): void      // a ClientMessage as JSON, like ws 'message'
  tick(dtMs, nowMs): void           // Swift calls every 200 ms (server TICK_MS)
  drain(): string                   // JSON: { out: { clientId, raw }[], store: StoreOp[] }
  disconnect(clientId): void
  ```
  The `Client.send` of the lobby pushes into an outbox that `drain()` empties; saves go out as
  `store` ops (`{ save: id, data }`, `{ delete: id }`) that Swift writes to
  `Documents/saves/<id>.json`; on `create` Swift passes all of them back in.
  `running/` games (autosave of the running game) the same way under `Documents/running/`.
- Tests in Node (`apple/local-server/test/`): create → newGame → join → build → ticks →
  state messages arrive; save/load round trip through the store ops; the bot plays (#19);
  the bundle contains no `node:` imports; bundle up to date (like the core's bundle test).

## PlebusKit
- `LocalServerTransport: WebSocketTransport` — `connect` calls `connect()`, `send` →
  `message`, a timer (injectable scheduler) calls `tick(200)` and delivers `drain().out` as
  `onText`. Uses a `LocalServerBridge` protocol (JS side), fake in tests.
- `ServerChoice` gets `.offline` (next to prod/dev); `GameDriver` picks the transport.
- Tests on Linux with a fake bridge: messages in/out, ticking, store ops reach the
  `KeyValueStore`/file store.

## Core
- Main menu: a button **"Play offline"** (when online, the server's games are listed as
  before; offline shows only the local games and saves). Texts from the core like everything.
- When the server is unreachable for more than 10 s at start, offer "Play offline" in the
  offline banner.
- New game offline: the computer opponent setting defaults to Medium (a single player alone
  has no opponent otherwise); no "End game for everyone" wording issues — keep the server's
  texts, the core shows what the server sends.
- Encyclopedia offline: bundle `manual/` pages? Out of scope — show "Needs a connection" when
  offline (from the core).

## Swift (app target)
- `Bridge/JSLocalServer.swift`: a **second** `JSContext` (keep core and server apart) with
  `plebus-server.js`; implements `LocalServerBridge`.
- `AppModel`: server choice `offline`; switching sets up the local transport; saves in
  `FileManager.default.urls(for: .documentDirectory, …)` + `saves/`, `running/`.
- The tick runs only while the app is active (background = game pauses, like the server's
  "waiting for people" when nobody is online).

## Try on the Mac (write into STATUS.md for the Prüf-Session)
Airplane mode on the iPhone (or Mac Wi-Fi off for the simulator): start the app → "Play
offline" → new game with the computer opponent → build, the opponent builds too → save →
quit the app → load the save. Then back online: prod/dev games are listed again.
