import { mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import { extname, join, normalize, resolve, sep } from 'node:path';
import { WebSocket, WebSocketServer } from 'ws';
import type { ServerMessage } from '../../shared/src/index.ts';
import { GameServer, parseClientMessage, type SaveData } from './game-server.ts';

const PORT = Number(process.env.PORT ?? 8080);
const HOST = process.env.HOST ?? '127.0.0.1';
const DATA_DIR = resolve(process.env.DATA_DIR ?? 'data');
const CLIENT_DIR = resolve(process.env.CLIENT_DIR ?? 'client/dist');
const SAVE_FILE = join(DATA_DIR, 'world.json');
const TICK_MS = 200;
const SAVE_EVERY_MS = 10_000;

function load(): GameServer {
  try {
    const data = JSON.parse(readFileSync(SAVE_FILE, 'utf8')) as SaveData;
    console.log(`Loaded world (seed ${data.world.seed}, ${data.world.players.length} players) from ${SAVE_FILE}`);
    return GameServer.fromSave(data);
  } catch (e) {
    if ((e as NodeJS.ErrnoException).code !== 'ENOENT') throw e;
    const seed = Number(process.env.SEED ?? Math.floor(Math.random() * 1_000_000));
    console.log(`No save found, starting a new world with seed ${seed}`);
    return GameServer.fresh(seed);
  }
}

function save(game: GameServer): void {
  mkdirSync(DATA_DIR, { recursive: true });
  const tmp = `${SAVE_FILE}.tmp`;
  writeFileSync(tmp, JSON.stringify(game.toSave()));
  renameSync(tmp, SAVE_FILE);
}

const CONTENT_TYPES: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.ico': 'image/x-icon',
};

const game = load();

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
  let file = normalize(join(CLIENT_DIR, urlPath === '/' ? 'index.html' : urlPath));
  if (!file.startsWith(CLIENT_DIR + sep)) {
    res.writeHead(404).end();
    return;
  }
  let body: Buffer;
  try {
    body = await readFile(file);
  } catch {
    file = join(CLIENT_DIR, 'index.html');
    body = await readFile(file).catch(() => Buffer.from('Client not built. Run: npm run build'));
  }
  res.writeHead(200, { 'Content-Type': CONTENT_TYPES[extname(file)] ?? 'application/octet-stream' });
  res.end(req.method === 'HEAD' ? undefined : body);
});

const wss = new WebSocketServer({ noServer: true, maxPayload: 4096 });
const send = (ws: WebSocket, msg: ServerMessage) => ws.readyState === WebSocket.OPEN && ws.send(JSON.stringify(msg));

function broadcastState(): void {
  const data = JSON.stringify(game.stateMessage());
  for (const ws of wss.clients) if (ws.readyState === WebSocket.OPEN) ws.send(data);
}

http.on('upgrade', (req, socket, head) => {
  if (new URL(req.url ?? '/', 'http://localhost').pathname !== '/ws') {
    socket.destroy();
    return;
  }
  wss.handleUpgrade(req, socket, head, (ws) => wss.emit('connection', ws));
});

wss.on('connection', (ws: WebSocket) => {
  let playerId: string | undefined;
  send(ws, game.mapMessage());
  send(ws, game.stateMessage());

  ws.on('message', (raw) => {
    const msg = parseClientMessage(raw.toString());
    if (!msg) {
      send(ws, { t: 'error', message: 'Malformed message' });
      return;
    }
    if (msg.t === 'join' && !playerId) {
      const joined = game.join(msg.name, msg.color);
      if ('error' in joined) {
        send(ws, { t: 'error', message: joined.error });
        return;
      }
      playerId = joined.playerId;
      send(ws, { t: 'welcome', ...joined });
      broadcastState();
      return;
    }
    if (msg.t === 'resume' && !playerId) {
      playerId = game.resume(msg.token);
      send(ws, playerId ? { t: 'welcome', token: msg.token, playerId } : { t: 'forgotten' });
      return;
    }
    if (!playerId) {
      send(ws, { t: 'error', message: 'Join the game first' });
      return;
    }
    const result = game.handle(playerId, msg);
    if (result.ok) broadcastState();
    else send(ws, { t: 'error', message: result.error });
  });
});

let last = performance.now();
setInterval(() => {
  const now = performance.now();
  game.tick(Math.min(now - last, 1000));
  last = now;
  broadcastState();
}, TICK_MS);
setInterval(() => save(game), SAVE_EVERY_MS);

for (const signal of ['SIGINT', 'SIGTERM'] as const) {
  process.on(signal, () => {
    save(game);
    console.log(`Saved world to ${SAVE_FILE}, bye`);
    process.exit(0);
  });
}

http.listen(PORT, HOST, () => console.log(`Plebus server on http://${HOST}:${PORT}`));
