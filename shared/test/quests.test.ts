import { describe, expect, it } from 'vitest';
import {
  DELIVER_MS,
  LATE_REPUTATION,
  MAX_ACTIVE_QUESTS,
  NEWS_OFFER_MS,
  QUEST_FIRST_MS,
  QUEST_INTERVAL_FULL_MS,
  QUEST_INTERVAL_MS,
  REPUTATION_MAX,
  acceptQuest,
  addPlayer,
  createWorld,
  declineQuest,
  deliverQuest,
  makeQuest,
  placeVillage,
  questInterval,
  runQuests,
  type Player,
  type World,
} from '../src/index.ts';

function setup() {
  const world: World = createWorld({ seed: 4, mapType: 'land', mapSize: 'small', start: 'much', peopleGoal: 0, goldGoal: 0 });
  placeVillage(world);
  const ann = addPlayer(world, 'ann', 'Ann', '#e5484d');
  ann.home = { x: 10, y: 10 };
  const at = (ms: number) => {
    world.time += ms;
    runQuests(world);
  };
  at(0); // the first look after settling starts the clock
  return { world, ann, at };
}

/** Runs until the next offer comes. */
function offer(world: World, ann: Player, at: (ms: number) => void) {
  at(QUEST_FIRST_MS);
  const q = ann.quests!.find((q) => q.state === 'offered')!;
  expect(q).toBeDefined();
  return q;
}

describe('quests of the village (#25)', () => {
  it('offers a quest a while after settling, in the news center, and lets it lapse', () => {
    const { world, ann, at } = setup();
    at(QUEST_FIRST_MS - 1);
    expect(ann.quests).toEqual([]);
    const q = offer(world, ann, at);
    expect(ann.news!.at(-1)).toMatchObject({ kind: 'quest', id: q.newsId, expiresAt: world.time + NEWS_OFFER_MS });
    at(NEWS_OFFER_MS);
    expect(ann.quests).toEqual([]);
    expect(ann.reputation ?? 0).toBe(0); // an offer that lapses costs nothing
  });

  it('is delivered from the store, also in parts, and pays money and reputation', () => {
    const { world, ann, at } = setup();
    const q = offer(world, ann, at);
    expect(acceptQuest(world, 'ann', q.id)).toEqual({ ok: true });
    expect(q).toMatchObject({ state: 'active', until: world.time + q.durationMs });
    expect(ann.news!.some((n) => n.id === q.newsId)).toBe(false);
    ann.stock[q.resource] = q.amount - 3;
    const money = ann.stock.money;
    expect(deliverQuest(world, 'ann', q.id)).toEqual({ ok: true });
    expect(q.delivered).toBe(q.amount - 3);
    expect(deliverQuest(world, 'ann', q.id)).toMatchObject({ ok: false });
    ann.stock[q.resource] = 10;
    expect(deliverQuest(world, 'ann', q.id)).toEqual({ ok: true });
    expect(ann.stock[q.resource]).toBe(7);
    expect(ann.stock.money).toBe(money + q.money);
    expect(ann.reputation).toBe(q.reputation);
    expect(ann.quests).toEqual([]);
    expect(ann.news!.at(-1)!.text).toContain('thanks you');
  });

  it('costs only reputation when it comes too late', () => {
    const { world, ann, at } = setup();
    ann.reputation = 20;
    const q = offer(world, ann, at);
    acceptQuest(world, 'ann', q.id);
    at(q.durationMs);
    expect(ann.quests!.some((x) => x.id === q.id)).toBe(false);
    expect(ann.reputation).toBe(20 - LATE_REPUTATION);
    expect(ann.news!.at(-1)!.text).toContain('Too late');
  });

  it('can be turned down, and holds at most two at once', () => {
    const { world, ann, at } = setup();
    const first = offer(world, ann, at);
    expect(declineQuest(world, 'ann', first.id)).toEqual({ ok: true });
    for (let i = 0; i < MAX_ACTIVE_QUESTS; i++) {
      at(QUEST_INTERVAL_MS);
      const q = ann.quests!.find((x) => x.state === 'offered')!;
      expect(acceptQuest(world, 'ann', q.id)).toEqual({ ok: true });
      // Keep them from falling due.
      q.until += 10 * DELIVER_MS;
    }
    at(QUEST_INTERVAL_MS);
    expect(ann.quests!.filter((q) => q.state === 'offered')).toEqual([]);
  });

  it('comes more often and pays more with reputation', () => {
    const { world, ann } = setup();
    expect(questInterval(ann)).toBe(QUEST_INTERVAL_MS);
    const plain = makeQuest(world, ann, 1);
    ann.reputation = REPUTATION_MAX;
    expect(questInterval(ann)).toBe(QUEST_INTERVAL_FULL_MS);
    const rich = makeQuest(world, ann, 1);
    expect(rich.money).toBeGreaterThan(plain.money);
    expect(rich.reputation).toBeGreaterThan(plain.reputation);
  });

  it('asks for goods that match the player’s progress', () => {
    const { world, ann } = setup();
    const early = new Set<string>();
    const late = new Set<string>();
    for (let t = 0; t < 40; t++) {
      world.time = t * 61_000;
      ann.libraryLevel = 0;
      const a = makeQuest(world, ann, t);
      if (a.kind === 'deliver') early.add(a.resource);
      ann.libraryLevel = 5;
      const b = makeQuest(world, ann, t);
      if (b.kind === 'deliver') late.add(b.resource);
    }
    expect([...early].every((r) => ['wood', 'stone', 'fish', 'bread'].includes(r))).toBe(true);
    expect([...late].some((r) => ['glass', 'windows', 'tiles'].includes(r))).toBe(true);
  });
});
