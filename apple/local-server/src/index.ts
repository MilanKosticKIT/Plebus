// Bundle entry of plebus-server.js (#108): globalThis.PlebusLocalServer for a second JSContext.
// Every function takes and returns plain strings and numbers, as JavaScriptCore passes them.
import { LocalServer, type InitData } from './server.ts';

let server: LocalServer | undefined;
const live = (): LocalServer => {
  if (!server) throw new Error('PlebusLocalServer.create was not called');
  return server;
};

(globalThis as Record<string, unknown>).PlebusLocalServer = {
  create(initJSON: string): void {
    server = new LocalServer(JSON.parse(initJSON) as InitData);
  },
  connect: (): number => live().connect(),
  message: (clientId: number, raw: string): void => live().message(clientId, raw),
  disconnect: (clientId: number): void => live().disconnect(clientId),
  tick: (dtMs: number, nowMs: number): void => live().tick(dtMs, nowMs),
  saveAll: (): void => live().saveAll(),
  drain: (): string => JSON.stringify(live().drain()),
};
