/**
 * How long a browser waits before it tries to reconnect (#51): 1 s, 2 s, 4 s … at most 30 s,
 * each ± 20 % so many tabs do not knock at the same moment. Every failed try counts; a
 * successful connection starts again at 1 s. When the server said it restarts (close code
 * 1012), the first try waits a few seconds, as a new server takes that long to start.
 */
export const RECONNECT_MIN_MS = 1_000;
export const RECONNECT_MAX_MS = 30_000;
export const RESTART_WAIT_MS = 3_000;
const JITTER = 0.2;

export function reconnectDelay(attempt: number, restart = false, random: () => number = Math.random): number {
  const base = restart && attempt === 0 ? RESTART_WAIT_MS : Math.min(RECONNECT_MAX_MS, RECONNECT_MIN_MS * 2 ** attempt);
  return Math.round(Math.min(RECONNECT_MAX_MS, base * (1 - JITTER + 2 * JITTER * random())));
}
