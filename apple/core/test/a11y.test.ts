// Accessibility (#100): icon and number labels get words. That every button in every fixture
// can be spoken is checked in fixtures.test.ts, where the views are made.
import { describe, expect, it } from 'vitest';
import { spoken } from '../src/a11y.ts';
import { buttons, Harness, midGame } from './helpers.ts';

describe('VoiceOver labels (#100)', () => {
  it('market steps, sell order, the bell with its count, speed options, the map', () => {
    const world = midGame(120);
    world.winner = null;
    const me = world.players.find((p) => p.id === 'bot')!;
    me.news = [
      { id: 1, time: world.time, kind: 'milestone', text: 'a' },
      { id: 2, time: world.time, kind: 'milestone', text: 'b' },
      { id: 3, time: world.time, kind: 'milestone', text: 'c' },
    ];
    const h = new Harness().playAs(world, 'bot');
    const top = h.view().game!.topBar;
    expect(top.news.a11y).toBe('News, 3 unread');
    expect(top.stats.a11y).toBeUndefined();
    expect(top.speed.options.map((o) => o.a11y)).toContain('Speed 2 times');
    expect(h.view().game!.mapLabel).toMatch(/^Map, \d+ buildings$/);
    const wc = world.buildings.find((b) => b.type === 'woodcutter')!;
    h.ev({ e: 'tapCell', x: wc.x, y: wc.y });
    expect(h.view().game!.mapLabel).toMatch(new RegExp(`^Map, \\d+ buildings, your Woodcutter level ${wc.level} selected$`));
    const post = world.buildings.find((b) => b.owner === 'bot' && (b.type === 'caravan' || b.type === 'harbor'))!;
    h.ev({ e: 'tapCell', x: post.x, y: post.y });
    h.tap('panel.market');
    const all = buttons(h.view().market);
    const trade = all.filter((b) => b.id.startsWith('market.trade:'));
    expect(trade.length).toBeGreaterThan(0);
    for (const b of trade) expect(b.a11y).toMatch(/^(Buy|Sell) (1|10) [A-Z]/);
    expect(all.find((b) => b.id === 'market.trade:wood:10')?.a11y).toBe('Buy 10 Wood');
    for (const b of all.filter((x) => x.id.startsWith('market.up:'))) expect(b.a11y).toMatch(/^Sell .+ earlier$/);
  }, 60_000);

  it('spoken() names goods, buildings and residents', () => {
    expect(spoken([{ text: 'Upgrade ' }, { good: 'wood' }, { text: '12 ' }, { people: true }, { dot: '#fff' }, { key: 'U' }])).toBe('Upgrade Wood 12 residents');
  });
});
