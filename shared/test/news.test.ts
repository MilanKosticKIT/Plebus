import { describe, expect, it } from 'vitest';
import {
  NEWS_LIMIT,
  WARNING_DELAY_MS,
  addPlayer,
  collectNews,
  deleteNews,
  muteNews,
  newsTopic,
  receiveNews,
  postNews,
  readNews,
  type Building,
  type House,
  type Player,
  type Producer,
  type Terrain,
  type World,
} from '../src/index.ts';

function world(goals: { peopleGoal?: number; goldGoal?: number } = {}): World {
  const rows = Array.from({ length: 12 }, () => '.'.repeat(16));
  return {
    settings: { seed: 0, mapType: 'land', mapSize: 'small', start: 'much', peopleGoal: goals.peopleGoal ?? 0, goldGoal: goals.goldGoal ?? 0 },
    speed: 1,
    width: 16,
    height: 12,
    tiles: rows.flatMap((r) => [...r].map(() => 'grass' as Terrain)),
    time: 0,
    nextId: 1,
    players: [],
    buildings: [],
    winner: null,
    forest: {},
  };
}

function setup(goals?: { peopleGoal?: number; goldGoal?: number }) {
  const w = world(goals);
  const ann = addPlayer(w, 'ann', 'Ann', '#e5484d');
  collectNews(w); // the first look remembers, tells nothing
  const step = (ms: number) => {
    w.time += ms;
    collectNews(w);
  };
  const texts = (p: Player = ann) => (p.news ?? []).map((n) => n.text);
  return { w, ann, step, texts };
}

const place = (w: World, b: Partial<Building> & Pick<Building, 'type'>, owner = 'ann') => {
  const building = { id: w.nextId++, owner, level: 1, x: 2, y: 2, ...b } as Building;
  w.buildings.push(building);
  return building;
};

describe('news center (#22)', () => {
  it('warns about hungry houses after a minute, once, and again after they ate', () => {
    const { w, step, texts } = setup();
    const house = place(w, { type: 'house', residents: 4, lastMeal: 'hungry' } as Partial<House> & { type: 'house' }) as House;
    step(1); // the delay counts from the first look that sees it
    step(WARNING_DELAY_MS.hungry - 1);
    expect(texts()).toEqual([]);
    step(1);
    expect(texts()).toEqual(['A house is hungry: no fish or bread, so no money from it']);
    expect(w.players[0]!.news![0]).toMatchObject({ kind: 'warning', at: { x: 3, y: 3 } });
    step(60_000);
    expect(texts()).toHaveLength(1);
    house.lastMeal = 'one-kind';
    step(1000);
    house.lastMeal = 'hungry';
    step(1);
    step(WARNING_DELAY_MS.hungry);
    expect(texts()).toHaveLength(2);
  });

  it('warns at once about empty ore veins and unpaid upkeep; a short dip of a workshop stays quiet', () => {
    const { w, ann, step, texts } = setup();
    ann.stock.wood = 0;
    place(w, { type: 'mine', noOre: true, progressMs: 0, paused: false } as Partial<Producer> & { type: 'mine' });
    const sawmill = place(w, { type: 'sawmill', x: 6, starved: true, progressMs: 0, paused: false, unpaid: true } as Partial<Producer> & { type: 'sawmill' }) as Producer;
    step(1);
    expect(texts()).toEqual(['Upkeep not paid: your producers stand still until there is money again', 'Iron mine: its ore veins are empty']);
    sawmill.unpaid = false;
    step(60_000);
    sawmill.starved = false;
    step(1);
    sawmill.starved = true;
    step(1);
    step(WARNING_DELAY_MS.starved - 1);
    expect(texts()).toHaveLength(2);
    step(1);
    expect(texts().at(-1)).toBe('Sawmill waits for wood');
  });

  it("tells one's own milestones and the rivals', but not what was reached before the first look", () => {
    const w = world();
    const ann = addPlayer(w, 'ann', 'Ann', '#e5484d');
    const bob = addPlayer(w, 'bob', 'Bob', '#3e8ef7');
    ann.libraryLevel = 1;
    collectNews(w);
    expect(ann.news ?? []).toEqual([]);
    ann.libraryLevel = 2;
    ann.research.push('sawmill');
    place(w, { type: 'house', residents: 50, level: 3, lastMeal: 'both-kinds' } as Partial<House> & { type: 'house' }, 'bob');
    w.time += 1000;
    collectNews(w);
    expect(ann.news!.map((n) => n.text)).toEqual(['Your library reached level 2', 'Research finished: Sawmill', 'Bob has 50 residents', 'Bob has citizens']);
    expect(bob.news!.map((n) => n.text)).toEqual(["Ann's library reached level 2", '50 residents live in your town', 'Your first citizens moved in (house level 3)']);
    collectNews(w);
    expect(ann.news).toHaveLength(4);
  });

  it('says when someone is close to a victory goal', () => {
    const { w, ann, step, texts } = setup({ goldGoal: 5000 });
    ann.stock.money = 3800;
    step(1);
    expect(texts()).toEqual(['The gold goal is in sight: 3800 of 5000']);
  });

  it('follows the trader to and from the trade post', () => {
    const { w, ann, step, texts } = setup();
    place(w, { type: 'harbor', x: 8 });
    ann.traders.harbor = { docked: false, at: 'harbor', timerMs: 1000, stock: {}, budget: 0 };
    step(1);
    ann.traders.harbor.docked = true;
    ann.traders.harbor.timerMs = 90_000;
    step(1);
    ann.traders.harbor.docked = false;
    step(1);
    expect(texts()).toEqual(['The trader arrived at your harbor market: 90 s to trade', 'The trader left your harbor market']);
  });

  it('leaves out switched-off kinds; offers and quests cannot be switched off', () => {
    const { w, ann, step, texts } = setup();
    expect(muteNews(w, 'ann', 'milestone', true)).toEqual({ ok: true });
    expect(muteNews(w, 'ann', 'offer', true)).toEqual({ ok: false, error: 'Offers and quests always come' });
    ann.libraryLevel = 1;
    step(1);
    expect(texts()).toEqual([]);
    expect(muteNews(w, 'ann', 'milestone', false)).toEqual({ ok: true });
    expect(ann.newsOff).toEqual([]);
  });

  it('keeps the latest messages, drops lapsed offers and remembers what was read', () => {
    const { w, ann, step } = setup();
    for (let i = 0; i < NEWS_LIMIT + 5; i++) postNews(w, ann, 'trader', `n${i}`);
    expect(ann.news).toHaveLength(NEWS_LIMIT);
    expect(ann.news![0]!.text).toBe('n5');
    postNews(w, ann, 'offer', 'Bob offers wood', undefined, w.time + 1000);
    step(999);
    expect(ann.news!.at(-1)!.text).toBe('Bob offers wood');
    step(1);
    expect(ann.news!.at(-1)!.text).toBe('n54');
    expect(readNews(w, 'ann', 30)).toEqual({ ok: true });
    readNews(w, 'ann', 10);
    expect(ann.newsRead).toBe(30);
  });

  it('gives every message its topic, also old ones without (#109)', () => {
    const { w, ann, step } = setup({ goldGoal: 5000 });
    place(w, { type: 'mine', noOre: true, progressMs: 0, paused: false } as Partial<Producer> & { type: 'mine' });
    ann.stock.money = 3800;
    ann.libraryLevel = 1;
    step(1);
    expect(ann.news!.map((n) => n.topic)).toEqual(['noOre', 'milestoneOwn', 'goal']);
    for (const n of ann.news!) expect(newsTopic({ kind: n.kind, text: n.text })).toBe(n.topic);
    expect(newsTopic({ kind: 'warning', text: 'A house is hungry: no fish or bread, so no money from it' })).toBe('hungry');
    expect(newsTopic({ kind: 'milestone', text: 'Bob has citizens' })).toBe('milestoneRival');
    expect(newsTopic({ kind: 'trader', text: 'The trader of Elmwick is at your trade post for 60 s: the village needs fish' })).toBe('traderVillage');
  });

  it('receives a topic switched on again from now on only, never from before (#109)', () => {
    const { w, ann, step, texts } = setup();
    expect(receiveNews(w, 'ann', 'milestoneOwn', false)).toEqual({ ok: true });
    expect(receiveNews(w, 'ann', 'village', false)).toEqual({ ok: false, error: 'Offers and quests always come' });
    place(w, { type: 'mine', noOre: true, progressMs: 0, paused: false } as Partial<Producer> & { type: 'mine' });
    ann.libraryLevel = 1;
    step(1);
    expect(texts()).toEqual(['Iron mine: its ore veins are empty']);
    expect(receiveNews(w, 'ann', 'milestoneOwn', true)).toEqual({ ok: true });
    step(1);
    expect(texts()).toHaveLength(1); // level 1 came while it was off
    ann.libraryLevel = 2;
    step(1);
    expect(texts().at(-1)).toBe('Your library reached level 2');
  });

  it('turns switched-off kinds of older saves into topics', () => {
    const { w, ann } = setup();
    ann.newsMuted = ['trader'];
    expect(receiveNews(w, 'ann', 'traderOwn', true)).toEqual({ ok: true });
    expect(ann.newsMuted).toBeUndefined();
    expect(ann.newsOff).toEqual(['traderVillage']);
  });

  it('deletes messages for good (#109)', () => {
    const { w, ann } = setup();
    for (let i = 0; i < 4; i++) postNews(w, ann, 'trader', `n${i}`);
    const [a, b, c] = ann.news!.map((n) => n.id);
    expect(deleteNews(w, 'ann', [a!, c!, 999])).toEqual({ ok: true });
    expect(ann.news!.map((n) => n.id)).toEqual([b, ann.news!.at(-1)!.id]);
    expect(ann.news!.map((n) => n.text)).toEqual(['n1', 'n3']);
  });

  it('tells computer opponents nothing', () => {
    const { w } = setup();
    const bot = addPlayer(w, 'bot', 'Count Ulrich (bot, easy)', '#a855f7');
    bot.bot = 'easy';
    bot.libraryLevel = 2;
    collectNews(w);
    expect(bot.news).toBeUndefined();
  });
});
