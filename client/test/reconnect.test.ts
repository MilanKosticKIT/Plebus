import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { RECONNECT_MAX_MS, RESTART_WAIT_MS, reconnectDelay } from '../src/backoff.ts';
import { Connection } from '../src/net.ts';

describe('reconnect delay (#51)', () => {
  it('doubles from 1 s up to 30 s', () => {
    const middle = () => 0.5;
    expect([0, 1, 2, 3, 4, 5, 6, 10].map((n) => reconnectDelay(n, false, middle))).toEqual([
      1000, 2000, 4000, 8000, 16000, 30000, 30000, 30000,
    ]);
  });

  it('spreads each try by ± 20 %, never beyond 30 s', () => {
    expect(reconnectDelay(0, false, () => 0)).toBe(800);
    expect(reconnectDelay(0, false, () => 1)).toBe(1200);
    expect(reconnectDelay(20, false, () => 1)).toBe(RECONNECT_MAX_MS);
  });

  it('waits a few seconds first when the server said it restarts', () => {
    expect(reconnectDelay(0, true, () => 0.5)).toBe(RESTART_WAIT_MS);
    expect(reconnectDelay(1, true, () => 0.5)).toBe(2000);
  });
});

/** A WebSocket that never connects: every try fails at once. */
class FailingSocket {
  static made = 0;
  static last: FailingSocket | undefined;
  onopen: (() => void) | null = null;
  onmessage: ((e: { data: string }) => void) | null = null;
  onclose: ((e: { code: number }) => void) | null = null;
  constructor() {
    FailingSocket.made++;
    FailingSocket.last = this;
  }
}

describe('Connection', () => {
  // A fresh page per test, so connections of earlier tests do not listen.
  let doc: EventTarget & { hidden: boolean };
  beforeEach(() => {
    vi.useFakeTimers();
    FailingSocket.made = 0;
    doc = Object.assign(new EventTarget(), { hidden: false });
    vi.stubGlobal('WebSocket', FailingSocket);
    vi.stubGlobal('location', { protocol: 'https:', host: 'plebus.test' });
    vi.stubGlobal('document', doc);
    vi.spyOn(Math, 'random').mockReturnValue(0.5);
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  const fail = (code = 1006) => FailingSocket.last!.onclose!({ code });

  it('backs off instead of trying every second while the server is away', () => {
    const conn = new Connection(() => {}, () => {});
    conn.connect();
    fail();
    // A minute without a server: 1 + 2 + 4 + 8 + 16 s, then every 30 s, not 60 tries.
    let failed = 1;
    for (let s = 0; s < 60; s++) {
      vi.advanceTimersByTime(1000);
      if (FailingSocket.made > failed) {
        failed = FailingSocket.made;
        fail();
      }
    }
    expect(FailingSocket.made).toBeLessThanOrEqual(8);
    expect(FailingSocket.made).toBeGreaterThanOrEqual(6);
  });

  it('starts at 1 s again after a successful connection', () => {
    const conn = new Connection(() => {}, () => {});
    conn.connect();
    fail();
    vi.advanceTimersByTime(1000);
    fail();
    vi.advanceTimersByTime(2000);
    FailingSocket.last!.onopen!();
    fail();
    const before = FailingSocket.made;
    vi.advanceTimersByTime(1000);
    expect(FailingSocket.made).toBe(before + 1);
  });

  it('does not try in a background tab, and tries at once when it comes back', () => {
    const conn = new Connection(() => {}, () => {});
    conn.connect();
    doc.hidden = true;
    fail();
    vi.advanceTimersByTime(10 * 60_000);
    expect(FailingSocket.made).toBe(1);
    doc.hidden = false;
    doc.dispatchEvent(new Event('visibilitychange'));
    expect(FailingSocket.made).toBe(2);
  });

  it('waits longer when the server announced a restart', () => {
    const conn = new Connection(() => {}, () => {});
    conn.connect();
    fail(1012);
    vi.advanceTimersByTime(RESTART_WAIT_MS - 1);
    expect(FailingSocket.made).toBe(1);
    vi.advanceTimersByTime(1);
    expect(FailingSocket.made).toBe(2);
  });
});
