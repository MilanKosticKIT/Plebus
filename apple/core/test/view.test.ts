// The core's view models against the browser itself: the browser's ui.ts, library.ts and
// market.ts render into a fake DOM, their HTML is turned into text, and compared with the
// core's rich text for the same world. Icons become [wood], countdowns {s}.
import { beforeAll, describe, expect, it, vi } from 'vitest';
import { BUILDING_TYPES, RESOURCES, buildLock, costFor, economy, population, storageCapacity, type BuildingType, type Player, type World } from '../../../shared/src/index.ts';
import { plain } from '../src/rich.ts';
import type { Rich } from '../src/view.ts';
import { Harness, midGame } from './helpers.ts';

interface FakeEl {
  dataset: Record<string, string>;
  innerHTML: string;
  hidden: boolean;
  textContent: string;
  [k: string]: unknown;
}

const elements = new Map<string, FakeEl>();
function el(): FakeEl {
  return {
    dataset: {},
    innerHTML: '',
    hidden: false,
    textContent: '',
    classList: { toggle() {}, add() {}, remove() {}, contains: () => false },
    querySelector: () => el(),
    querySelectorAll: () => [],
    setAttribute() {},
    getAttribute: () => null,
    addEventListener() {},
    append() {},
    style: { setProperty() {} },
  };
}
const byId = (id: string) => elements.get(id) ?? elements.set(id, el()).get(id)!;

type Browser = {
  ui: typeof import('../../../client/src/ui.ts');
  library: typeof import('../../../client/src/library.ts');
  art: typeof import('../../../client/src/art.ts');
};
let browser: Browser;

beforeAll(async () => {
  vi.stubGlobal('matchMedia', () => ({ matches: true, addEventListener() {} }));
  vi.stubGlobal('navigator', { maxTouchPoints: 5 });
  vi.stubGlobal('document', { documentElement: el(), getElementById: byId, querySelectorAll: () => [], createElement: el });
  vi.stubGlobal('localStorage', { getItem: () => null, setItem() {} });
  browser = {
    ui: await import('../../../client/src/ui.ts'),
    library: await import('../../../client/src/library.ts'),
    art: await import('../../../client/src/art.ts'),
  };
});

/** Browser HTML as text: icons as [name], countdowns as {s}, tags gone, entities decoded. */
function htmlText(html: string): string {
  let s = html;
  for (const r of RESOURCES) s = s.split(browser.art.RESOURCE_ICONS[r]).join(`[${r}]`);
  s = s.split(browser.art.PEOPLE_ICON).join('[people]');
  s = s.replace(/<span data-k="[^"]*"><\/span>/g, '{s}');
  s = s.replace(/<img [^>]*>/g, '');
  // Keyboard hints are hidden on touch (html.touch .key-hint in style.css).
  s = s.replace(/<span class="cost key-hint">[^<]*<\/span>/g, '');
  s = s.replace(/<[^>]+>/g, ' ');
  s = s.replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, "'");
  return squash(s);
}
/** Whitespace does not count: the browser's HTML has it between tags, the core between parts. */
const squash = (s: string) => s.replace(/\s+/g, '');
const text = (r: Rich) => squash(plain(r));

let world: World;
let h: Harness;
let me: Player;

// The bot plays 120 game minutes first: a few seconds here, up to ~15 s on a busy CI runner.
beforeAll(() => {
  world = midGame(120);
  h = new Harness().playAs(world, 'bot');
  me = h.core.me()!;
}, 60_000);

describe('panel = ui.ts renderPanel', () => {
  it('rows and buttons of every own building type match the browser', () => {
    const types = [...new Set(world.buildings.filter((b) => b.owner === 'bot').map((b) => b.type))];
    expect(types.length).toBeGreaterThan(15);
    for (const type of types) {
      // A producer that runs and one that waits, where the world has them.
      for (const b of world.buildings.filter((x) => x.type === type).slice(0, 3)) {
        h.ev({ e: 'tapCell', x: b.x, y: b.y });
        const panel = h.view().game!.panel!;
        browser.ui.renderPanel(h.core.world, h.core.selected(), me, me, storageCapacity(h.core.world, me.id), false);
        const html = byId('panel').innerHTML;
        const dl = html.slice(html.indexOf('<dl>'), html.indexOf('</dl>'));
        const dts = [...dl.matchAll(/<dt>(.*?)<\/dt><dd>(.*?)<\/dd>/gs)].map((m) => [m[1]!, htmlText(m[2]!)]);
        expect(panel.rows.map((r) => [r.label, text(r.value)]), `${type} #${b.id}`).toEqual(dts);
        const buttons = [...html.matchAll(/<button class="action[^"]*" data-action="(\w+)"([^>]*)>(.*?)<\/button>/gs)].map((m) => [
          `panel.${m[1]}`,
          htmlText(m[3]!).replace(/^Click/, 'Tap'),
          !/disabled/.test(m[2]!),
        ]);
        expect(panel.actions.map((a) => [a.id, text(a.label), a.enabled]), `${type} #${b.id} buttons`).toEqual(buttons);
        expect(htmlText(html.slice(0, html.indexOf('<button')))).toBe(squash(panel.title));
      }
    }
  });
});

describe('top bar = ui.ts renderTopBar', () => {
  it('money, goods, people and players', () => {
    const top = h.view().game!.topBar;
    browser.ui.renderTopBar(me, h.core.world.players, storageCapacity(h.core.world, me.id), (id) => population(h.core.world, id), h.core.world.settings, new Set(RESOURCES.filter((r) => top.groups.some((g) => g.chips.some((c) => 'good' in c.icon && c.icon.good === r)))));
    const html = byId('resources').innerHTML;
    const chipText = (c: { icon: object; amount: string; cap: string | null }) => squash(`${'good' in c.icon ? `[${(c.icon as { good: string }).good}]` : '[people]'}${c.amount}${c.cap ?? ''}`);
    const expected = [top.money, ...top.groups.flatMap((g) => [g.head, ...g.chips]), top.people].map(chipText).join('');
    expect(htmlText(html)).toBe(expected);
  });
});

describe('build menu = ui.ts updateBuildBar', () => {
  it('locks and costs per card', () => {
    for (const tab of h.view().game!.buildBar.tabs) {
      h.tap(`build.tab:${tab.id}`);
      const menu = h.view().game!.buildMenu!;
      for (const card of menu.cards) {
        const lock = buildLock(h.core.world, me, card.type as BuildingType);
        expect(card.locked).toBe(lock !== undefined);
        if (lock) expect(text(card.needs)).toBe(squash(`🔒 ${lock}`));
        expect(text(card.cost)).toBe(htmlText(browser.ui.costHtml(costFor(card.type, 1), me.stock)));
      }
      h.tap(`build.tab:${tab.id}`);
    }
  });
});

describe('research book = library.ts renderResearch', () => {
  it('every tech card state and the selected detail', () => {
    h.tap('top.menu');
    h.tap('menu.close');
    const library = h.core.world.buildings.find((b) => b.owner === me.id && b.type === 'library')!;
    h.ev({ e: 'tapCell', x: library.x, y: library.y });
    h.tap('panel.research');
    const book = h.view().research!;
    expect(h.view().overlay).toBe('research');
    const icons = { building: Object.fromEntries(BUILDING_TYPES.map((t) => [t, ''])) as Record<BuildingType, string>, library: [], harbor: [], caravan: [] };
    browser.library.renderResearch(h.core.world, me, library, icons);
    const list = byId('book-list').innerHTML;
    const cards = [...list.matchAll(/<button type="button" class="tech (\w+)[^"]*" data-tech="(\w+)">(.*?)<\/button>/gs)].map((m) => [m[2], m[1], htmlText(m[3]!)]);
    const mine = book.groups.flatMap((g) => g.techs.map((t) => [t.id, t.state, squash(`${t.name}${t.stateText}`)]));
    expect(mine).toEqual(cards);
    const detail = htmlText(byId('book-detail').innerHTML);
    const d = book.detail;
    expect(detail).toBe(
      squash(
        `${d.kicker}${d.title}${d.text}${d.facts.map((f) => plain(f.value) + f.label).join('')}${plain(d.requires)}${plain(d.cost)}${d.note?.text ?? ''}${plain(d.research.label)}`,
      ),
    );
    const head = htmlText(byId('book-head').innerHTML);
    const next = book.head.next;
    const nextText = !next ? '' : 'highest' in next ? next.title : `${next.title}${plain(next.cost)}${next.text}${next.missing ?? ''}${plain(next.upgrade.label)}`;
    expect(head).toBe(squash(`${book.head.title}${book.head.text}${nextText}`));
    h.tap('research.close');
  });
});

describe('statistics = ui.ts renderStats', () => {
  it('table rows and status', () => {
    h.tap('top.stats');
    const stats = h.view().stats!;
    browser.ui.renderStats(h.core.world.players, me, me.id, (id) => economy(h.core.world, id));
    const body = byId('stats-body').innerHTML;
    const rows = [...body.matchAll(/<tr>(.*?)<\/tr>/gs)].slice(1).map((m) => htmlText(m[1]!));
    expect(stats.rows.map((r) => squash(`[${r.resource}]${r.name}${r.stock}${r.cap ?? ''}${r.made}${r.used}${r.net}`))).toEqual(rows);
    const status = htmlText(body.slice(0, body.indexOf('<table')));
    expect(status).toBe(squash(`[people]${stats.residents}residents${stats.status.map((s) => s.text).join('')}`));
    h.tap('stats.close');
  });
});

describe('market = market.ts renderMarket', () => {
  it('title, status, rows, log', async () => {
    const market = await import('../../../client/src/market.ts');
    const post = h.core.world.buildings.find((b) => b.owner === me.id && (b.type === 'caravan' || b.type === 'harbor'))!;
    h.ev({ e: 'tapCell', x: post.x, y: post.y });
    h.tap('panel.market');
    const view = h.view().market!;
    // The browser builds the rows into #market-goods' children; the fake DOM has no children, so
    // compare what does not need them: title, status and log.
    market.renderMarket(h.core.world, me, storageCapacity(h.core.world, me.id));
    expect(htmlText(byId('market-title').innerHTML)).toBe(squash(view.title));
    expect(htmlText(byId('market-status').innerHTML)).toBe(text(view.status));
    const log = htmlText(byId('market-log').innerHTML);
    const mine = view.totals ? `${plain(view.totals)}${view.log.map((l) => `${l.ago}${plain(l.text)}${plain(l.money)}`).join('')}` : view.logEmpty;
    expect(log).toBe(squash(mine));
    expect(view.goods.length).toBe(RESOURCES.filter((r) => r !== 'money' && ['wood', 'stone', 'fish', 'bread', 'boards', 'iron', 'nails', 'paper', 'tiles', 'glass', 'windows'].includes(r)).length);
    h.tap('market.close');
  });
});

// --- 2.0: the NPC village (#24), the news center (#22) and the village's quests (#25) -----------

describe('village market = village-market.ts renderVillageMarket', () => {
  it('title, status with reputation, and the rows, docked and away', async () => {
    const vm = await import('../../../client/src/village-market.ts');
    const world = h.core.world;
    world.village = { name: 'Lindenau', x: 10, y: 10 };
    me.reputation = 40;
    me.masterBuilder = 'ready';
    const post = world.buildings.find((b) => b.owner === me.id && (b.type === 'caravan' || b.type === 'harbor'))!;
    for (const trader of [
      { docked: true, timerMs: 42_000, stock: { fish: 15, bread: 3 }, budget: 120 },
      { docked: false, timerMs: 61_000, stock: {}, budget: 0 },
    ]) {
      me.villageTrader = trader;
      h.ev({ e: 'tapCell', x: post.x, y: post.y });
      h.tap('panel.market');
      const view = h.view().market!.village!;
      vm.renderVillageMarket(world, me, storageCapacity(world, me.id));
      expect(htmlText(byId('village-title').innerHTML)).toBe(squash(view.title));
      // The browser writes the seconds once; the core's countdown ticks ({s}).
      const status = htmlText(byId('village-status').innerHTML).replace(/(leavesin|Arrivesin)\d+s/, '$1{s}s');
      expect(status).toBe(text(view.status) + text(view.reputation));
      const rows = byId('village-goods')
        .innerHTML.split('<div class="trade-row">')
        .slice(1)
        .map((r) => [htmlText(r), [...r.matchAll(/data-vtrade="([^"]+)"([^>]*)>/g)].map((m) => [`market.village:${m[1]}`, !/disabled/.test(m[2]!)])]);
      expect(view.goods.map((g) => [squash(`[${g.resource}]${g.name}${g.have}${g.note}${plain(g.price)}${g.buttons.map((b) => plain(b.label)).join('')}`), g.buttons.map((b) => [b.id, b.enabled])])).toEqual(rows);
      h.tap('market.close');
    }
  });

  it('offers "Upgrade free" in the panel while the master builder is ready', () => {
    me.masterBuilder = 'ready';
    // One that can still be upgraded and has no lock.
    const b = h.core.world.buildings.find((x) => {
      if (x.owner !== me.id) return false;
      h.ev({ e: 'tapCell', x: x.x, y: x.y });
      return h.view().game!.panel!.actions.some((a) => a.id === 'panel.upgradeFree');
    })!;
    expect(b).toBeDefined();
    h.ev({ e: 'tapCell', x: b.x, y: b.y });
    const panel = h.view().game!.panel!;
    browser.ui.renderPanel(h.core.world, h.core.selected(), me, me, storageCapacity(h.core.world, me.id), false);
    const html = byId('panel').innerHTML;
    const buttons = [...html.matchAll(/<button class="action[^"]*" data-action="(\w+)"([^>]*)>(.*?)<\/button>/gs)].map((m) => [`panel.${m[1]}`, htmlText(m[3]!)]);
    expect(buttons.find(([id]) => id === 'panel.upgradeFree')).toBeDefined();
    expect(panel.actions.map((a) => [a.id, text(a.label)])).toEqual(buttons);
    h.last = h.tap('panel.upgradeFree');
    expect(h.last.send).toContainEqual({ t: 'upgrade', id: b.id, free: true });
    me.masterBuilder = undefined;
  });
});

describe('news center = news.ts renderNews, renderQuests, renderBell', () => {
  it('list, quests, kinds and the bell match the browser; opening marks read', async () => {
    const news = await import('../../../client/src/news.ts');
    const t = h.core.world.time;
    me.news = [
      { id: 1, time: t - 30 * 60_000, kind: 'milestone', text: '100 residents' },
      { id: 2, time: t - 5 * 60_000, kind: 'warning', text: 'Houses go hungry', at: { x: 4, y: 5 } },
      { id: 3, time: t - 60_000, kind: 'quest', text: 'The village asks for boards', expiresAt: t + 4 * 60_000 },
      { id: 4, time: t, kind: 'trader', text: 'The trader is here' },
    ];
    me.newsRead = 1;
    me.newsMuted = ['trader'];
    me.quests = [
      { id: 7, kind: 'deliver', state: 'offered', resource: 'boards', amount: 20, delivered: 0, until: t + 4 * 60_000, durationMs: 15 * 60_000, money: 300, reputation: 10, newsId: 3 },
      { id: 8, kind: 'emergency', state: 'active', resource: 'fish', amount: 30, delivered: 12, until: t + 9 * 60_000, durationMs: 10 * 60_000, money: 200, reputation: 25 },
    ];
    // The bell before opening.
    news.renderBell(me);
    expect(h.view().game!.topBar.newsCount).toBe(byId('news-count').textContent);
    h.last = h.tap('top.news');
    expect(h.last.send).toContainEqual({ t: 'newsRead', upTo: 4 });
    const view = h.view();
    expect(view.overlay).toBe('news');
    const nv = view.news!;
    news.renderNews(me, t, 1);
    const items = byId('news-list')
      .innerHTML.split('<li class="news-item')
      .slice(1)
      .map((li) => [htmlText(li.slice(li.indexOf('>') + 1)), /unread/.test(li.slice(0, li.indexOf('>')))]);
    expect(nv.items.map((n) => [squash(`${n.icon}${n.text}${n.small}${n.show ? plain(n.show.label) : ''}`), n.unread])).toEqual(items);
    const quests = byId('quests')
      .innerHTML.split('<div class="quest')
      .slice(1)
      .map((q) => htmlText(q.slice(q.indexOf('>') + 1)));
    expect(nv.quests.map((q) => squash(`${q.icon}${plain(q.text)}${plain(q.small)}${q.buttons.map((b) => plain(b.label)).join('')}`))).toEqual(quests);
    const kinds = [...byId('news-kinds').innerHTML.matchAll(/data-news-kind="(\w+)" (checked)? ?\/>(.*?)<\/label>/gs)].map((m) => [m[1], m[2] === 'checked', htmlText(m[3]!)]);
    expect(nv.kinds.map((k) => [k.kind, k.on, text(k.label)])).toEqual(kinds);
    // Buttons send what the browser sends.
    expect(h.tap('news.quest:questAccept:7').send).toEqual([{ t: 'questAccept', id: 7 }]);
    expect(h.tap('news.mute:trader').send).toEqual([{ t: 'newsMute', kind: 'trader', muted: false }]);
    expect(h.tap('news.mute:warning').send).toEqual([{ t: 'newsMute', kind: 'warning', muted: true }]);
    h.tap('news.close');
    expect(h.view().overlay).not.toBe('news');
    expect(h.view().news).toBeNull();
  });
});
