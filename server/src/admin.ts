// The admin API (#50): JSON over HTTP under /api/admin/, for the admin page (/admin/) and later
// the MCP server (#48). There is no password: it answers only requests from the LAN or VPN.
// Requests through the Cloudflare tunnel (the work IP) always carry Cloudflare's headers and are
// refused; Cloudflare sets them itself, so a client cannot leave them out.
import type { IncomingMessage, ServerResponse } from 'node:http';
import { SAVE_ID_PATTERN } from './game-server.ts';
import type { Lobby } from './lobby.ts';

const CLOUDFLARE_HEADERS = ['cf-ray', 'cf-connecting-ip', 'cf-ipcountry', 'cdn-loop'];
const MAX_BODY = 4096;

/** Whether the request may use the admin view: not through Cloudflare, and not switched off. */
export function adminAllowed(req: IncomingMessage, env: NodeJS.ProcessEnv = process.env): boolean {
  if (env.PLEBUS_ADMIN === 'off') return false;
  return !CLOUDFLARE_HEADERS.some((h) => req.headers[h] !== undefined);
}

function send(res: ServerResponse, status: number, body: unknown): void {
  res.writeHead(status, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' });
  res.end(JSON.stringify(body));
}

async function readJson(req: IncomingMessage): Promise<Record<string, unknown> | undefined> {
  let raw = '';
  for await (const chunk of req) {
    raw += chunk;
    if (raw.length > MAX_BODY) return undefined;
  }
  if (!raw) return {};
  try {
    const value = JSON.parse(raw) as unknown;
    return typeof value === 'object' && value !== null && !Array.isArray(value) ? (value as Record<string, unknown>) : undefined;
  } catch {
    return undefined;
  }
}

const result = (res: ServerResponse, error: string | undefined) => (error ? send(res, 400, { error }) : send(res, 200, { ok: true }));

/**
 * Answers /api/admin/… requests; `path` is the part after /api/admin. Writes need the header
 * `X-Plebus-Admin: 1`, so a page on another site cannot send them from a browser in the LAN.
 */
export async function handleAdmin(req: IncomingMessage, res: ServerResponse, path: string, lobby: Lobby): Promise<void> {
  if (!adminAllowed(req)) return send(res, 403, { error: 'The admin view is only open in the LAN or VPN' });
  const method = req.method ?? 'GET';
  if (method !== 'GET' && req.headers['x-plebus-admin'] !== '1') return send(res, 403, { error: 'Missing X-Plebus-Admin header' });

  if (method === 'GET' && path === '/games') return send(res, 200, { games: lobby.adminList() });
  if (method === 'GET' && path === '/saves') return send(res, 200, { saves: lobby.adminSaves() });

  const body = method === 'POST' ? await readJson(req) : {};
  if (!body) return send(res, 400, { error: 'Send a JSON object' });

  const game = path.match(/^\/games\/([A-Za-z0-9-]{1,80})\/(pause|resume|speed|kick|end|save)$/);
  if (game && method === 'POST') {
    const [, id, action] = game as unknown as [string, string, string];
    switch (action) {
      case 'pause':
        return result(res, lobby.adminPause(id, true));
      case 'resume':
        return result(res, lobby.adminPause(id, false));
      case 'speed':
        return result(res, lobby.adminSpeed(id, Number(body.speed)));
      case 'kick':
        return typeof body.player === 'string' ? result(res, lobby.adminKick(id, body.player)) : send(res, 400, { error: 'Name the player' });
      case 'end':
        return result(res, lobby.adminEnd(id));
      case 'save': {
        const name = typeof body.name === 'string' ? body.name.trim() : '';
        if (!name || name.length > 40 || /\p{Cc}/u.test(name)) return send(res, 400, { error: 'Give a name of 1 to 40 characters' });
        return result(res, lobby.adminSave(id, name));
      }
    }
  }

  const save = path.match(/^\/saves\/([^/]+)(\/load)?$/);
  if (save && SAVE_ID_PATTERN.test(save[1]!)) {
    if (method === 'POST' && save[2]) {
      const loaded = lobby.adminLoad(save[1]!);
      return 'error' in loaded ? send(res, 400, loaded) : send(res, 200, loaded);
    }
    if (method === 'DELETE' && !save[2]) return result(res, lobby.adminDeleteSave(save[1]!));
  }
  send(res, 404, { error: 'Unknown admin request' });
}
