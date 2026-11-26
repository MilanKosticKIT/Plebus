# Plebus

A small real-time economy builder on a shared island. A web remake of the
school game; the original Java design is still in `Entwurf/`, `Spiel/` and
`Dokumentation/`.

## Play

```bash
npm install
npm run up      # builds the client, starts the server container on http://127.0.0.1:8080
npm run down    # stops it; the world is kept in the Docker volume "plebus-data"
```

Each player opens http://127.0.0.1:8080 in their own browser window, picks a
name and a colour (up to 4 players). A tab remembers its player across reloads;
the login screen offers "Continue as …" for players known to this browser.

To start a new island: `docker compose down -v && docker compose up -d`.

### Controls

| Input | Action |
| --- | --- |
| `1`–`6` or build bar | Choose a building; click on the map to place (stays active) |
| Right click / `Esc` | Cancel placing / deselect |
| Click a building | Show its details |
| `U` / `P` / `Del` | Upgrade / pause or resume / demolish (press twice) the selected building |
| Drag, mouse wheel | Pan, zoom |

## Rules

- Buildings cover 2×2 grassland cells. Mountains and ocean cannot be built on.
- A **quarry** must share an edge with mountains, a **fishery** with the ocean.
- Woodcutter, quarry, fishery and farm make 1 unit every 10 s at level 1, 1 s faster per level (level 10: 1 s).
- Storage is 30 per resource plus 10 per warehouse level; money is unlimited. A producer waits when storage is full.
- Every 60 s each resident of a house eats 1 fish or bread and pays 1 money, or 1.5 if the house got both kinds.
  A fed house gains a resident (up to 10 per level). If there is not enough food, nothing is eaten, paid or gained.
- Players share the map but do not interact yet. There is no win condition yet.

Balance values are in `shared/src/config.ts` (from `Entwurf/Gebaeude_Tabellen.xlsx`).

## Develop

```bash
npm run dev:server   # game server on 127.0.0.1:8080 (restarts on change), saves to ./data
npm run dev:client   # Vite on http://127.0.0.1:5173 with hot reload, proxies /ws to the server
npm test             # rules and server tests (Vitest)
npm run typecheck
```

- `shared/` – game rules, map generator and protocol (TypeScript, used by server and client)
- `server/` – Node WebSocket server; owns the world, runs the simulation 5× per second, autosaves every 10 s
- `client/` – PixiJS map and HTML/CSS interface
