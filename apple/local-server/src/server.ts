// The game server inside the iPhone app (#108): the real lobby and game server from server/src,
// without sockets or files. Swift feeds it messages and ticks and drains what it sends back plus
// the save files to write.
import type { ServerMessage } from '../../../shared/src/index.ts';
import { parseClientMessage, SAVE_ID_PATTERN, saveInfo, setIdSource, type SaveData } from '../../../server/src/game-server.ts';
import { Lobby, type Client } from '../../../server/src/lobby.ts';
import type { SaveStorage } from '../../../server/src/save-storage.ts';
import type { SaveInfo } from '../../../shared/src/index.ts';

/** The server's two folders: saved games and the games that were running. */
export type StoreDir = 'saves' | 'running';

/** A file for Swift to write (`json` is the file's content) or delete, in Documents/<dir>/<id>.json. */
export type StoreOp = { dir: StoreDir; save: string; json: string } | { dir: StoreDir; delete: string };

export interface SaveFile {
  id: string;
  json: string;
}

export interface InitData {
  saves: SaveFile[];
  running: SaveFile[];
  /** Random per launch, so ids never repeat across launches. */
  uuidSeed: number;
}

export interface Drained {
  out: { clientId: number; raw: string }[];
  store: StoreOp[];
  log: string[];
}

/** Same as the server: running games are saved every 10 s, so a killed app loses at most that. */
export const SAVE_EVERY_MS = 10_000;

/** Saves kept as JSON text, so a saved game never shares objects with a running one. */
class MemoryStorage implements SaveStorage {
  private readonly files = new Map<string, string>();
  private readonly dir: StoreDir;
  private readonly emit: (op: StoreOp) => void;

  constructor(dir: StoreDir, files: SaveFile[], emit: (op: StoreOp) => void) {
    this.dir = dir;
    this.emit = emit;
    for (const f of files) if (SAVE_ID_PATTERN.test(f.id)) this.files.set(f.id, f.json);
  }

  list(): SaveInfo[] {
    const infos: SaveInfo[] = [];
    for (const id of this.files.keys()) {
      const data = this.read(id);
      if (data) infos.push(saveInfo(id, data));
    }
    return infos.sort((a, b) => b.savedAt.localeCompare(a.savedAt));
  }

  read(id: string): SaveData | undefined {
    const json = this.files.get(id);
    if (json === undefined) return undefined;
    try {
      const data = JSON.parse(json) as SaveData;
      return data.version === 2 ? data : undefined;
    } catch {
      return undefined;
    }
  }

  write(id: string, data: SaveData): void {
    if (!SAVE_ID_PATTERN.test(id)) throw new Error(`Invalid save id: ${id}`);
    const json = JSON.stringify(data);
    this.files.set(id, json);
    this.emit({ dir: this.dir, save: id, json });
  }

  delete(id: string): void {
    if (!SAVE_ID_PATTERN.test(id)) throw new Error(`Invalid save id: ${id}`);
    this.files.delete(id);
    this.emit({ dir: this.dir, delete: id });
  }
}

/** UUID v4-shaped ids from a seeded generator (JavaScriptCore has no Web Crypto). */
export function seededIds(seed: number): () => string {
  // xorshift128 seeded through splitmix32.
  let s = seed >>> 0;
  const split = () => {
    s = (s + 0x9e3779b9) >>> 0;
    let z = s;
    z = Math.imul(z ^ (z >>> 16), 0x85ebca6b) >>> 0;
    z = Math.imul(z ^ (z >>> 13), 0xc2b2ae35) >>> 0;
    return (z ^ (z >>> 16)) >>> 0;
  };
  let [a, b, c, d] = [split(), split(), split(), split() || 1];
  const next = () => {
    const t = a ^ (a << 11);
    [a, b, c] = [b, c, d];
    d = (d ^ (d >>> 19) ^ t ^ (t >>> 8)) >>> 0;
    return d;
  };
  const hex = (n: number) => n.toString(16).padStart(8, '0');
  return () => {
    const h = hex(next()) + hex(next()) + hex(next()) + hex(next());
    const variant = ((parseInt(h[16]!, 16) & 0x3) | 0x8).toString(16);
    return `${h.slice(0, 8)}-${h.slice(8, 12)}-4${h.slice(13, 16)}-${variant}${h.slice(17, 20)}-${h.slice(20, 32)}`;
  };
}

export class LocalServer {
  readonly lobby: Lobby;
  private readonly clients = new Map<number, Client>();
  private nextClient = 1;
  private sinceSave = 0;
  private drained: Drained = { out: [], store: [], log: [] };

  constructor(init: InitData) {
    setIdSource(seededIds(init.uuidSeed));
    const emit = (op: StoreOp) => this.drained.store.push(op);
    this.lobby = new Lobby(new MemoryStorage('running', init.running, emit), new MemoryStorage('saves', init.saves, emit), (line) =>
      this.drained.log.push(line),
    );
    this.lobby.restore();
  }

  connect(): number {
    const id = this.nextClient++;
    const client: Client = {
      send: (msg: ServerMessage) => {
        if (this.clients.has(id)) this.drained.out.push({ clientId: id, raw: JSON.stringify(msg) });
      },
    };
    this.clients.set(id, client);
    this.lobby.connect(client);
    return id;
  }

  message(clientId: number, raw: string): void {
    const client = this.clients.get(clientId);
    if (!client) return;
    const msg = parseClientMessage(raw);
    if (msg) this.lobby.handle(client, msg);
    else client.send({ t: 'error', message: 'Malformed message' });
  }

  disconnect(clientId: number): void {
    const client = this.clients.get(clientId);
    if (!client) return;
    this.lobby.disconnect(client);
    this.clients.delete(clientId);
  }

  /** Advances every game by `dtMs` (capped at 1 s like the server) and saves them every 10 s. */
  tick(dtMs: number, nowMs: number): void {
    this.lobby.tick(Math.min(Math.max(dtMs, 0), 1000), nowMs);
    this.sinceSave += dtMs;
    if (this.sinceSave >= SAVE_EVERY_MS) this.saveAll();
  }

  /** Writes every running game now (the app goes to the background). */
  saveAll(): void {
    this.sinceSave = 0;
    this.lobby.saveAll();
  }

  drain(): Drained {
    const d = this.drained;
    this.drained = { out: [], store: [], log: [] };
    return d;
  }
}
