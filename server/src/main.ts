import { readFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import { extname, join, normalize, relative, resolve, sep } from 'node:path';
import { WebSocket, WebSocketServer } from 'ws';
import type { ServerMessage } from '../../shared/src/index.ts';
import { parseClientMessage } from './game-server.ts';
import { adminAllowed, handleAdmin } from './admin.ts';
import { ManualTests, checksFrom, handleManualTests } from './manual-tests.ts';
import { Reports, handleReports } from './reports.ts';
import { Lobby, type Client } from './lobby.ts';
import { SaveStore } from './saves.ts';
import { parseRange } from './range.ts';

const PORT = Number(process.env.PORT ?? 8080);
const HOST = process.env.HOST ?? '127.0.0.1';
const DATA_DIR = resolve(process.env.DATA_DIR ?? 'data');
const CLIENT_DIR = resolve(process.env.CLIENT_DIR ?? 'client/dist');
const TICK_MS = 200;
const SAVE_EVERY_MS = 10_000;

const lobby = new Lobby(new SaveStore(join(DATA_DIR, 'running')), new SaveStore(join(DATA_DIR, 'saves')));
// data/current.json held the one running game of older versions.
lobby.restore(new SaveStore(DATA_DIR));
if (lobby.games.size === 0) console.log('No running game; waiting for a new or loaded game');
// The test page on dev (#73): ticks in DATA_DIR, comments on the tickets once a test is through.
const manualTests = new ManualTests(DATA_DIR, checksFrom(CLIENT_DIR));
setInterval(() => void manualTests.report(), 60_000).unref();
// Merge reports on dev (#74), in DATA_DIR/reports.
const reports = new Reports(DATA_DIR);
const devBuild = () => checksFrom(CLIENT_DIR)()?.dev === true;

const CONTENT_TYPES: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.webp': 'image/webp',
  '.mp3': 'audio/mpeg',
  '.ico': 'image/x-icon',
};

const http = createServer(async (req, res) => {
  let urlPath: string;
  try {
    urlPath = decodeURIComponent(new URL(req.url ?? '/', 'http://localhost').pathname);
  } catch {
    res.writeHead(400).end();
    return;
  }
  // The admin API (#50): only from the LAN or VPN, never through Cloudflare.
  if (urlPath.startsWith('/api/admin/')) {
    await handleAdmin(req, res, urlPath.slice('/api/admin'.length), lobby);
    return;
  }
  if (urlPath === '/api/reports' || urlPath.startsWith('/api/reports/')) {
    await handleReports(req, res, urlPath.slice('/api/reports'.length), reports, devBuild);
    return;
  }
  if (urlPath === '/api/tests' || urlPath.startsWith('/api/tests/')) {
    await handleManualTests(req, res, urlPath.slice('/api/tests'.length), manualTests);
    return;
  }
  if (req.method !== 'GET' && req.method !== 'HEAD') {
    res.writeHead(405).end();
    return;
  }
  // The admin page itself is not shown through Cloudflare either.
  if ((urlPath === '/admin' || urlPath.startsWith('/admin/') || urlPath === '/tests' || urlPath.startsWith('/tests/') || urlPath === '/develop' || urlPath.startsWith('/develop/')) && !adminAllowed(req)) {
    res.writeHead(403, { 'Content-Type': 'text/plain; charset=utf-8' }).end('The admin view, the test page and the reports are only open in the LAN or VPN.');
    return;
  }
  // For the container healthcheck and monitoring; no login, no game data.
  if (urlPath === '/api/health') {
    res.writeHead(200, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' });
    res.end(req.method === 'HEAD' ? undefined : JSON.stringify({ ok: true, game: lobby.games.size > 0, games: lobby.games.size }));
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
  const type = CONTENT_TYPES[extname(file)] ?? 'application/octet-stream';
  // Music (#37): Safari only plays audio when it can ask for byte ranges.
  if (type.startsWith('audio/')) {
    const range = parseRange(req.headers.range, body.length);
    if (range === 'invalid') {
      res.writeHead(416, { 'Content-Range': `bytes */${body.length}` }).end();
      return;
    }
    if (range) {
      res.writeHead(206, {
        'Content-Type': type,
        'Cache-Control': cache,
        'Accept-Ranges': 'bytes',
        'Content-Range': `bytes ${range.start}-${range.end}/${body.length}`,
        'Content-Length': range.end - range.start + 1,
      });
      res.end(req.method === 'HEAD' ? undefined : body.subarray(range.start, range.end + 1));
      return;
    }
  }
  res.writeHead(200, { 'Content-Type': type, 'Cache-Control': cache, ...(type.startsWith('audio/') ? { 'Accept-Ranges': 'bytes' } : {}) });
  res.end(req.method === 'HEAD' ? undefined : body);
});

const wss = new WebSocketServer({ noServer: true, maxPayload: 4096 });

http.on('upgrade', (req, socket, head) => {
  if (new URL(req.url ?? '/', 'http://localhost').pathname !== '/ws') {
    socket.destroy();
    return;
  }
  wss.handleUpgrade(req, socket, head, (ws) => wss.emit('connection', ws));
});

wss.on('connection', (ws: WebSocket) => {
  const client: Client = {
    send: (msg: ServerMessage) => ws.readyState === WebSocket.OPEN && ws.send(JSON.stringify(msg)),
  };
  lobby.connect(client);
  ws.on('close', () => lobby.disconnect(client));
  ws.on('message', (raw) => {
    const msg = parseClientMessage(raw.toString());
    if (msg) lobby.handle(client, msg);
    else client.send({ t: 'error', message: 'Malformed message' });
  });
});

let last = performance.now();
setInterval(() => {
  const now = performance.now();
  lobby.tick(Math.min(now - last, 1000));
  last = now;
}, TICK_MS);
setInterval(() => lobby.saveAll(), SAVE_EVERY_MS);

/** WebSocket close code "Service Restart": browsers wait a moment before they reconnect (#51). */
const SERVICE_RESTART = 1012;

for (const signal of ['SIGINT', 'SIGTERM'] as const) {
  process.on(signal, () => {
    lobby.saveAll();
    // Tell every browser the server restarts, so it waits instead of knocking every second.
    for (const ws of wss.clients) ws.close(SERVICE_RESTART, 'Service restart');
    http.close();
    console.log('Saved the running games, bye');
    // A moment for the close frames to go out.
    setTimeout(() => process.exit(0), 300).unref();
  });
}

http.listen(PORT, HOST, () => console.log(`Plebus server on http://${HOST}:${PORT}`));
