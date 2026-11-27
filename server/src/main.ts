import { readFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import { extname, join, normalize, relative, resolve, sep } from 'node:path';
import { WebSocket, WebSocketServer } from 'ws';
import type { ServerMessage } from '../../shared/src/index.ts';
import { GameServer, parseClientMessage } from './game-server.ts';
import { SaveStore, newSaveId } from './saves.ts';

const PORT = Number(process.env.PORT ?? 8080);
const HOST = process.env.HOST ?? '127.0.0.1';
const DATA_DIR = resolve(process.env.DATA_DIR ?? 'data');
const CLIENT_DIR = resolve(process.env.CLIENT_DIR ?? 'client/dist');
const TICK_MS = 200;
const SAVE_EVERY_MS = 10_000;
/** The running game, saved regularly so it survives a server restart. */
const CURRENT = 'current';
/** Where the running game goes when another game replaces it. */
const AUTOSAVE = 'autosave';

const saves = new SaveStore(join(DATA_DIR, 'saves'));
const running = new SaveStore(DATA_DIR);

let game: GameServer | undefined;
const current = running.read(CURRENT);
if (current) {
  game = GameServer.fromSave(current, current.gameId);
  console.log(`Continuing "${current.name}" (seed ${current.world.settings.seed}, ${current.world.players.length} players)`);
} else {
  console.log('No running game; waiting for a new or loaded game');
}

function saveRunning(): void {
  if (game) running.write(CURRENT, game.toSave('Current game'));
}

const CONTENT_TYPES: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.webp': 'image/webp',
  '.ico': 'image/x-icon',
};

const http = createServer(async (req, res) => {
  if (req.method !== 'GET' && req.method !== 'HEAD') {
    res.writeHead(405).end();
    return;
  }
  let urlPath: string;
  try {
    urlPath = decodeURIComponent(new URL(req.url ?? '/', 'http://localhost').pathname);
  } catch {
    res.writeHead(400).end();
    return;
  }
  // For the container healthcheck and monitoring; no login, no game data.
  if (urlPath === '/api/health') {
    res.writeHead(200, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' });
    res.end(req.method === 'HEAD' ? undefined : JSON.stringify({ ok: true, game: game !== undefined }));
    return;
  }
  // A folder (the encyclopedia at /manual/) serves its index.html.
  let file = normalize(join(CLIENT_DIR, urlPath.endsWith('/') ? `${urlPath}index.html` : urlPath));
  if (!file.startsWith(CLIENT_DIR + sep)) {
    res.writeHead(404).end();
    return;
  }
  let body: Buffer;
  try {
    body = await readFile(file);
  } catch (err) {
    // /manual without the slash: relative links in the pages need it.
    if ((err as NodeJS.ErrnoException).code === 'EISDIR') {
      res.writeHead(301, { Location: `/${relative(CLIENT_DIR, file).split(sep).join('/')}/` }).end();
      return;
    }
    file = join(CLIENT_DIR, 'index.html');
    body = await readFile(file).catch(() => Buffer.from('Client not built. Run: npm run build'));
  }
  // index.html must always be fresh so a reload picks up a new build; built assets have hashed names.
  const cache = extname(file) === '.html' ? 'no-cache' : 'public, max-age=31536000, immutable';
  res.writeHead(200, { 'Content-Type': CONTENT_TYPES[extname(file)] ?? 'application/octet-stream', 'Cache-Control': cache });
  res.end(req.method === 'HEAD' ? undefined : body);
});

const wss = new WebSocketServer({ noServer: true, maxPayload: 4096 });
/** The player each connection plays as in the running game, if any. */
const playerOf = new Map<WebSocket, string | undefined>();

const send = (ws: WebSocket, msg: ServerMessage) => ws.readyState === WebSocket.OPEN && ws.send(JSON.stringify(msg));

function broadcast(msg: ServerMessage): void {
  const data = JSON.stringify(msg);
  for (const ws of wss.clients) if (ws.readyState === WebSocket.OPEN) ws.send(data);
}

function autosave(): void {
  if (game && game.world.players.length > 0) saves.write(AUTOSAVE, game.toSave('Autosave'));
}

/** Puts another game in place of the running one; the running one is autosaved first. */
function replaceGame(next: GameServer, reason: string): void {
  autosave();
  game = next;
  for (const ws of playerOf.keys()) playerOf.set(ws, undefined);
  console.log(reason);
  saveRunning();
  broadcast(game.mapMessage());
  broadcast(game.stateMessage());
}

http.on('upgrade', (req, socket, head) => {
  if (new URL(req.url ?? '/', 'http://localhost').pathname !== '/ws') {
    socket.destroy();
    return;
  }
  wss.handleUpgrade(req, socket, head, (ws) => wss.emit('connection', ws));
});

wss.on('connection', (ws: WebSocket) => {
  playerOf.set(ws, undefined);
  ws.on('close', () => playerOf.delete(ws));
  if (game) {
    send(ws, game.mapMessage());
    send(ws, game.stateMessage());
  } else {
    send(ws, { t: 'noGame' });
  }

  ws.on('message', (raw) => {
    const msg = parseClientMessage(raw.toString());
    if (!msg) {
      send(ws, { t: 'error', message: 'Malformed message' });
      return;
    }
    const error = (message: string) => send(ws, { t: 'error', message });

    switch (msg.t) {
      case 'listSaves':
        send(ws, { t: 'saves', saves: saves.list() });
        return;
      case 'closeGame':
        if (!game) return;
        // Unload the game: the simulation stops and it is only kept as the autosave.
        autosave();
        game = undefined;
        running.delete(CURRENT);
        for (const client of playerOf.keys()) playerOf.set(client, undefined);
        console.log('Game ended; kept as autosave');
        broadcast({ t: 'noGame' });
        return;
      case 'newGame':
        replaceGame(GameServer.create(msg.settings), `New game: ${JSON.stringify(msg.settings)}`);
        return;
      case 'loadGame': {
        const data = saves.read(msg.id);
        if (!data) return error('This save no longer exists');
        replaceGame(GameServer.fromSave(data), `Loaded "${data.name}"`);
        return;
      }
    }

    if (!game) return error('No game is running');

    switch (msg.t) {
      case 'saveGame':
        saves.write(newSaveId(msg.name), game.toSave(msg.name));
        send(ws, { t: 'saved', name: msg.name });
        return;
      case 'join': {
        if (playerOf.get(ws)) return error('You are already in the game');
        const joined = game.join(msg.name, msg.color);
        if ('error' in joined) return error(joined.error);
        playerOf.set(ws, joined.playerId);
        send(ws, { t: 'welcome', ...joined });
        broadcast(game.stateMessage());
        return;
      }
      case 'resume': {
        const playerId = game.resume(msg.token);
        playerOf.set(ws, playerId);
        send(ws, playerId ? { t: 'welcome', token: msg.token, playerId } : { t: 'forgotten' });
        return;
      }
    }

    const playerId = playerOf.get(ws);
    if (!playerId) return error('Join the game first');
    const result = game.handle(playerId, msg);
    if (!result.ok) return error(result.error);
    broadcast(game.stateMessage());
  });
});

let last = performance.now();
setInterval(() => {
  const now = performance.now();
  if (game) {
    game.tick(Math.min(now - last, 1000));
    broadcast(game.stateMessage());
  }
  last = now;
}, TICK_MS);
setInterval(saveRunning, SAVE_EVERY_MS);

for (const signal of ['SIGINT', 'SIGTERM'] as const) {
  process.on(signal, () => {
    saveRunning();
    console.log('Saved the running game, bye');
    process.exit(0);
  });
}

http.listen(PORT, HOST, () => console.log(`Plebus server on http://${HOST}:${PORT}`));
