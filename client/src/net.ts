import type { ClientMessage, ServerMessage } from '../../shared/src/index.ts';

/** WebSocket to the game server that reconnects on its own. */
export class Connection {
  private ws: WebSocket | undefined;
  private readonly onMessage: (msg: ServerMessage) => void;
  private readonly onStatus: (online: boolean) => void;
  /** Size of every message in characters (nerd mode), and every lost connection. */
  onRaw: (bytes: number) => void = () => {};
  onLost: () => void = () => {};

  constructor(onMessage: (msg: ServerMessage) => void, onStatus: (online: boolean) => void) {
    this.onMessage = onMessage;
    this.onStatus = onStatus;
  }

  connect(): void {
    const ws = new WebSocket(`${location.protocol === 'https:' ? 'wss' : 'ws'}://${location.host}/ws`);
    this.ws = ws;
    ws.onopen = () => this.onStatus(true);
    ws.onmessage = (e) => {
      this.onRaw((e.data as string).length);
      this.onMessage(JSON.parse(e.data as string) as ServerMessage);
    };
    ws.onclose = () => {
      this.onLost();
      this.onStatus(false);
      setTimeout(() => this.connect(), 1000);
    };
  }

  send(msg: ClientMessage): void {
    if (this.ws?.readyState === WebSocket.OPEN) this.ws.send(JSON.stringify(msg));
  }
}

const TAB_KEY = 'plebus.token';
/** The game of this tab's session (sessions from before several games have none). */
const TAB_GAME_KEY = 'plebus.game';
const KNOWN_KEY = 'plebus.known';

export interface KnownSession {
  token: string;
  name: string;
  gameId?: string;
}

function tryStorage<T>(fn: () => T, fallback: T): T {
  try {
    return fn();
  } catch {
    return fallback;
  }
}

/**
 * The session of this tab lives in sessionStorage, so several windows of the
 * same browser can play as different players. localStorage remembers all
 * players of this browser for the "Continue as" buttons.
 */
export const sessions = {
  current: (): string | null => tryStorage(() => sessionStorage.getItem(TAB_KEY), null),
  currentGame: (): string | null => tryStorage(() => sessionStorage.getItem(TAB_GAME_KEY), null),
  /** A session for the game: this tab's own if it belongs there, else another one of this browser. */
  forGame(gameId: string): string | undefined {
    const tab = sessions.current();
    if (tab && sessions.currentGame() === gameId) return tab;
    return sessions.known().find((s) => s.gameId === gameId)?.token;
  },
  known: (): KnownSession[] => tryStorage(() => JSON.parse(localStorage.getItem(KNOWN_KEY) ?? '[]') as KnownSession[], []),
  remember(token: string, name: string, gameId: string | undefined): void {
    tryStorage(() => {
      sessionStorage.setItem(TAB_KEY, token);
      if (gameId) sessionStorage.setItem(TAB_GAME_KEY, gameId);
      const others = sessions.known().filter((s) => s.token !== token);
      localStorage.setItem(KNOWN_KEY, JSON.stringify([...others, { token, name, gameId }]));
    }, undefined);
  },
  forget(token: string): void {
    tryStorage(() => {
      if (sessionStorage.getItem(TAB_KEY) === token) {
        sessionStorage.removeItem(TAB_KEY);
        sessionStorage.removeItem(TAB_GAME_KEY);
      }
      localStorage.setItem(KNOWN_KEY, JSON.stringify(sessions.known().filter((s) => s.token !== token)));
    }, undefined);
  },
};
