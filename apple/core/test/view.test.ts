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
