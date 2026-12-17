// More core tests (#104): scene deltas over a played game, a newer server's messages, and the
// 2.0 features (quests #25, NPC village #24, computer opponent #19) beyond view.test.ts/flow.test.ts.
import { describe, expect, it } from 'vitest';
import { BUILDING_NAMES, VILLAGE_ID, type Quest } from '../../../shared/src/index.ts';
import { placeVillage, VILLAGE_COLOR } from '../../../shared/src/village.ts';
import { describeGame } from '../src/appview.ts';
import { plain } from '../src/rich.ts';
import type { SceneView } from '../src/view.ts';
import { Harness, midGame, playScene, stateMessage } from './helpers.ts';

describe('scene deltas (#104)', () => {
  it('scene(known) merged over the last scene equals a full scene after every state', () => {
    const steps = playScene(120);
    steps.forEach((s, i) => expect(s.merged, `step ${i}`).toEqual(s.full));
    // The game moved on: the territory grew, the forest changed.
    const changes = (part: keyof SceneView['versions']) => steps.filter((s, i) => i > 0 && s.delta.versions[part] !== steps[i - 1]!.delta.versions[part]).length;
    expect(changes('territories')).toBeGreaterThan(0);
    expect(changes('forest')).toBeGreaterThan(0);
    // Deltas leave the heavy parts out most of the time; when one is out, it is null (not missing).
    expect(steps.slice(1).filter((s) => s.delta.wilds === null).length).toBeGreaterThan(steps.length / 2);
  }, 60_000);
});

describe('a newer server (#104)', () => {
  it('unknown message types and fields do not throw', () => {
    const world = midGame();
    const h = new Harness().playAs(world, 'bot');
    const before = JSON.stringify(h.view().game!.topBar);
    expect(() => h.core.server(JSON.stringify({ t: 'somethingNew', x: 1, y: [2] }), h.now)).not.toThrow();
    expect(() => h.core.server(JSON.stringify({ t: 'chat', from: 'p9', text: 'hi' }), h.now)).not.toThrow();
    const state = stateMessage(world, 'bot') as unknown as Record<string, unknown>;
    const players = world.players.map((p) => ({ ...p, mood: 'happy', flags: { x: true } }));
    const buildings = world.buildings.map((b) => ({ ...b, glow: 3, decor: ['flag'] }));
    expect(() => h.core.server(JSON.stringify({ ...state, players, buildings, weather: 'rain', season: 2 }), h.now)).not.toThrow();
    expect(JSON.stringify(h.view().game!.topBar)).toBe(before);
    expect(() => h.core.server(JSON.stringify({ t: 'games', games: [], extra: 1 }), h.now)).not.toThrow();
    expect(() => h.core.server(JSON.stringify({ t: 'toast', text: 'hello', kind: 'sparkle' }), h.now)).not.toThrow();
    expect(() => h.view()).not.toThrow();
    expect(() => h.core.scene.view()).not.toThrow();
  });

  it('a news item of a kind it does not know shows up without breaking the list', () => {
    const world = midGame();
    const me = world.players.find((p) => p.id === 'bot')!;
    const h = new Harness().playAs(world, 'bot');
    (me.news as unknown[]) = [{ id: 1, time: world.time, kind: 'festival', text: 'A festival' }];
    expect(() => h.msg(stateMessage(world, 'bot'))).not.toThrow();
    h.tap('top.news');
    const news = h.view().news!;
    expect(news.items.map((n) => n.text)).toEqual(['A festival']);
    expect(news.items[0]!.icon).toBeTruthy();
  });
});

describe('village quests (#25)', () => {
  const quests = (t: number): Quest[] => [
    { id: 7, kind: 'deliver', state: 'offered', resource: 'boards', amount: 20, delivered: 0, until: t + 4 * 60_000, durationMs: 15 * 60_000, money: 300, reputation: 10 },
    { id: 8, kind: 'emergency', state: 'active', resource: 'fish', amount: 30, delivered: 12, until: t + 9 * 60_000, durationMs: 10 * 60_000, money: 200, reputation: 25 },
    { id: 9, kind: 'emergency', state: 'offered', resource: 'bread', amount: 10, delivered: 0, until: t + 2 * 60_000, durationMs: 5 * 60_000, money: 150, reputation: 20 },
  ];

  it('accept, decline and deliver send their messages; progress and emergency text', () => {
    const world = midGame();
    const me = world.players.find((p) => p.id === 'bot')!;
    me.quests = quests(world.time);
    me.stock.fish = 5;
    const h = new Harness().playAs(world, 'bot');
    h.tap('top.news');
    const [offer, active, emergency] = h.view().news!.quests;
    expect(offer!.progress).toBeNull();
    expect(plain(offer!.text)).toMatch(/^20 .*within 15 min$/);
    expect(offer!.buttons.map((b) => [b.id, plain(b.label)])).toEqual([
      ['news.quest:questAccept:7', 'Accept'],
      ['news.quest:questDecline:7', 'No'],
    ]);
    expect(active!.progress).toBeCloseTo(12 / 30);
    expect(plain(active!.small)).toBe('+200 [money] · +25 reputation · 9 min left · 5 in store');
    expect(active!.buttons.map((b) => [b.id, b.enabled])).toEqual([['news.quest:questDeliver:8', true]]);
    expect(plain(emergency!.text)).toMatch(/^Emergency: 10 .*Bread within 5 min$/);
    expect(emergency!.icon).not.toBe(offer!.icon);
    expect(h.tap('news.quest:questDecline:7').send).toEqual([{ t: 'questDecline', id: 7 }]);
    expect(h.tap('news.quest:questDeliver:8').send).toEqual([{ t: 'questDeliver', id: 8 }]);
    expect(h.tap('news.quest:questAccept:9').send).toEqual([{ t: 'questAccept', id: 9 }]);
  });

  it('Deliver is off with nothing in store', () => {
    const world = midGame();
    const me = world.players.find((p) => p.id === 'bot')!;
    me.quests = quests(world.time);
    me.stock.fish = 0;
    const h = new Harness().playAs(world, 'bot');
    h.tap('top.news');
    expect(h.view().news!.quests[1]!.buttons[0]!.enabled).toBe(false);
  });
});

describe('NPC village (#24)', () => {
  it('village buildings: its colour, no bars, and the village tip', () => {
    const world = midGame();
    placeVillage(world);
    expect(world.village).toBeTruthy();
    const h = new Harness().playAs(world, 'bot');
    const village = h.core.scene.view().buildings.filter((b) => world.buildings.find((x) => x.id === b.id)!.owner === VILLAGE_ID);
    expect(village.length).toBeGreaterThan(0);
    for (const b of village) {
      expect(b.color).toBe(VILLAGE_COLOR);
      expect(b.bar).toBeNull();
      expect(b.status).toBeNull();
    }
    const house = world.buildings.find((b) => b.owner === VILLAGE_ID)!;
    h.ev({ e: 'pressCell', x: house.x, y: house.y });
    expect(h.view().game!.tip?.text).toBe(`${BUILDING_NAMES[house.type]} · village of ${world.village!.name}`);
  });

  it('"Upgrade free" only while the master builder is ready', () => {
    const world = midGame();
    const me = world.players.find((p) => p.id === 'bot')!;
    const h = new Harness().playAs(world, 'bot');
    const wc = world.buildings.find((b) => b.owner === 'bot' && b.type === 'woodcutter')!;
    h.ev({ e: 'tapCell', x: wc.x, y: wc.y });
    expect(h.view().game!.panel!.actions.map((a) => a.id)).not.toContain('panel.upgradeFree');
    // Tapping it anyway (a stale button) sends nothing free.
    expect(h.tap('panel.upgradeFree').send.filter((m) => 'free' in m)).toEqual([]);
    me.masterBuilder = 'ready';
    h.msg(stateMessage(world, 'bot'));
    h.ev({ e: 'tapCell', x: wc.x, y: wc.y });
    expect(h.view().game!.panel!.actions.map((a) => a.id)).toContain('panel.upgradeFree');
    expect(h.tap('panel.upgradeFree').send).toContainEqual({ t: 'upgrade', id: wc.id, free: true });
  });
});

describe('computer opponent (#19)', () => {
  it('the game description names it; the nerd section shows its plan', () => {
    const world = midGame();
    expect(plain(describeGame({ ...world.settings, bot: 'hard' }, []))).toMatch(/ · hard computer opponent$/);
    expect(plain(describeGame({ ...world.settings, bot: undefined }, []))).not.toMatch(/computer/);
    world.players[0]!.bot = 'hard';
    world.players[0]!.botPlan = 'saves up for a sawmill';
    const h = new Harness({ nerd: true }).playAs(world, 'bot');
    const nerd = h.view().game!.nerd!;
    const section = nerd.sections.find((s) => s.title === 'Computer opponent')!;
    expect(section.rows.map((r) => [r.label, r.value])).toEqual([['Bot', 'saves up for a sawmill']]);
    world.players[0]!.botPlan = undefined;
    h.msg(stateMessage(world, 'bot'));
    expect(h.view().game!.nerd!.sections.find((s) => s.title === 'Computer opponent')!.rows[0]!.value).toBe('thinking');
  });
});
