// Robustness (#102): the offline banner's countdown and memory warnings in nerd mode.
import { describe, expect, it } from 'vitest';
import { Harness, midGame } from './helpers.ts';

describe('offline countdown (#102)', () => {
  it('counts down to the next try, then says reconnecting; online clears it', () => {
    const h = new Harness().playAs(midGame(), 'bot');
    h.online(false);
    expect(h.view().offlineText).toBe('Connection lost, reconnecting…');
    expect(h.ev({ e: 'reconnect', inMs: 4_200 }).viewChanged).toBe(true);
    expect(h.view().offlineText).toBe('Connection lost, reconnecting in 5 s…');
    h.now += 300;
    expect(h.ev({ e: 'tick' }).viewChanged).toBe(true);
    expect(h.view().offlineText).toBe('Connection lost, reconnecting in 4 s…');
    // The same second: no redraw.
    h.now += 200;
    expect(h.ev({ e: 'tick' }).viewChanged).toBe(false);
    h.now += 4_000;
    h.ev({ e: 'tick' });
    expect(h.view().offlineText).toBe('Connection lost, reconnecting…');
    h.online(true);
    expect(h.view().offline).toBe(false);
    h.online(false);
    expect(h.view().offlineText).toBe('Connection lost, reconnecting…');
  });
});

describe('memory warnings (#102)', () => {
  it('are counted in the nerd panel’s client section', () => {
    const h = new Harness({ nerd: true }).playAs(midGame(), 'bot');
    const client = () => h.view().game!.nerd!.sections.find((s) => s.title === 'Client')!.rows.map((r) => [r.label, r.value, r.tone]);
    expect(client().find(([label]) => label === 'Memory warnings')).toBeUndefined();
    expect(h.ev({ e: 'memoryWarning' }).viewChanged).toBe(true);
    h.ev({ e: 'memoryWarning' });
    expect(client().find(([label]) => label === 'Memory warnings')).toEqual(['Memory warnings', '2', 'warn']);
  });
});
