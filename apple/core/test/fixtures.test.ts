// Writes the contract fixtures: one JSON file per view type and scenario into
// apple/PlebusKit/Tests/PlebusKitTests/Fixtures/. The Swift tests decode every one of them.
// Deterministic: fixed seed, fixed clock, UTC.
process.env.TZ = 'UTC';
import { mkdirSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { spoken } from '../src/a11y.ts';
import { artCatalog } from '../src/art.ts';
import type { SceneView, TerrainView } from '../src/view.ts';
import { buttons, GAME_ID, Harness, mapMessage, midGame, playScene, stateMessage, withHuman } from './helpers.ts';

const DIR = fileURLToPath(new URL('../../PlebusKit/Tests/PlebusKitTests/Fixtures/', import.meta.url));

const written = new Set<string>();
const views: [string, unknown][] = [];
function write(name: string, value: unknown): void {
  writeFileSync(`${DIR}${name}.json`, `${JSON.stringify(value, null, 2)}\n`);
  written.add(`${name}.json`);
  if (name.startsWith('appview-')) views.push([name, JSON.parse(JSON.stringify(value))]);
}

describe('fixtures for PlebusKit', () => {
  it('writes every view type', () => {
    mkdirSync(DIR, { recursive: true });
    for (const f of readdirSync(DIR)) if (f.endsWith('.json')) rmSync(`${DIR}${f}`);
    const world = midGame(120);
    // The bot may have won by now; the victory comes at the end on purpose.
    world.winner = null;
    const bot = world.players[0]!;

    // Before the game.
    const m = new Harness();
    write('output-connection', m.online());
    m.msg({ t: 'games', games: [{ id: GAME_ID, settings: world.settings, players: [{ name: bot.name, color: bot.color }], time: world.time, paused: true }] });
    write('appview-main', m.view());
    m.tap('main.new');
    write('appview-newgame', m.view());
    m.tap('newgame.back');
    m.tap('main.load');
    m.msg({ t: 'saves', saves: [{ id: 's1', name: 'Coast 12/16/26, 6:00 PM', savedAt: '2026-12-16T18:00:00.000Z', settings: world.settings, players: [{ name: 'Bot', color: '#f5a524' }], time: 600_000 }] });
    write('appview-load', m.view());

    // A session of an older game (no gameId) is offered as "Continue as"; none for this game.
    const l = new Harness({ known: [{ token: 'tok-old', name: 'Bot' }] });
    l.online();
    l.msg(mapMessage(world));
    l.msg(stateMessage(withHuman(midGame(120)), 'bot'));
    l.tap('game.open:g1');
    write('appview-login', l.view());

    // In the game.
    const h = new Harness().playAs(world, 'bot');
    write('terrain-small', JSON.parse(JSON.stringify({ key: h.core.terrainKey, width: world.width, height: world.height, tiles: h.core.scene.tilesText(), seed: world.settings.seed } satisfies TerrainView)));
    write('art', artCatalog());
    write('appview-game', h.view());
    const wc = world.buildings.find((b) => b.type === 'woodcutter')!;
    h.ev({ e: 'tapCell', x: wc.x, y: wc.y });
    write('appview-game-woodcutter-selected', h.view());
    write('scene-midgame', h.core.scene.view());
    const house = world.buildings.find((b) => b.type === 'house')!;
    h.ev({ e: 'tapCell', x: house.x, y: house.y });
    h.tap('panel.demolish');
    write('appview-game-house-demolish', h.view());
    h.ev({ e: 'cancel' });
    h.tap('build.tab:workshops');
    write('appview-game-buildmenu', h.view());
    h.tap('build.pick:sawmill');
    h.tap('build.pick:woodcutter');
    const spot = (() => {
      for (let y = 0; y < world.height - 1; y++) for (let x = 0; x < world.width - 1; x++) if (h.core.canPlace('woodcutter', x, y).ok) return { x, y };
      return { x: 0, y: 0 };
    })();
    h.ev({ e: 'tapCell', ...spot });
    write('appview-game-placing', h.view());
    // Swift passes the versions it has: the heavy parts stay out.
    write('scene-placing', h.core.scene.view(h.core.scene.view().versions));
    write('output-build', h.ev({ e: 'tapCell', ...spot }));
    h.ev({ e: 'pressCell', x: wc.x, y: wc.y });
    h.ev({ e: 'nerdClient', fps: 119.6, frameMs: 11, nodes: 5123, jsMs: 0.8 });
    h.tap('top.menu');
    h.tap('menu.nerd');
    h.tap('menu.close');
    write('appview-game-nerd-tip', h.view());
    h.ev({ e: 'pressEnd' });
    h.tap('top.menu');
    write('appview-menu', h.view());
    // A hardware keyboard: key hints on, the keyboard controls list (#98).
    h.ev({ e: 'keyboard', present: true });
    write('appview-menu-keyboard', h.view());
    h.ev({ e: 'keyboard', present: false });
    // The settings (Auftrag 35), from the pause menu, back to it.
    h.tap('menu.settings');
    h.tap('settings.uiScale:1.5');
    write('appview-settings', h.view());
    h.tap('settings.uiScale:1');
    h.tap('settings.close');
    h.tap('menu.close');
    h.tap('top.stats');
    write('appview-stats', h.view());
    h.tap('stats.close');
    const library = world.buildings.find((b) => b.type === 'library')!;
    h.ev({ e: 'tapCell', x: library.x, y: library.y });
    h.tap('panel.research');
    write('appview-research', h.view());
    h.tap('research.close');
    // 2.0: the NPC village's trader (#24), the news center (#22) and a quest (#25).
    const me = h.core.me()!;
    h.core.world.village = { name: 'Lindenau', x: 10, y: 10 };
    me.reputation = 40;
    me.masterBuilder = 'ready';
    me.villageTrader = { docked: true, timerMs: 42_000, stock: { fish: 15, bread: 3 }, budget: 120 };
    const post = world.buildings.find((b) => b.type === 'caravan' || b.type === 'harbor')!;
    h.ev({ e: 'tapCell', x: post.x, y: post.y });
    h.tap('panel.market');
    write('appview-market', h.view());
    h.tap('market.close');
    const t = h.core.world.time;
    me.news = [
      { id: 1, time: t - 5 * 60_000, kind: 'warning', text: 'Houses go hungry', at: { x: post.x, y: post.y } },
      { id: 2, time: t, kind: 'trader', text: 'The trader is here' },
    ];
    me.newsRead = 1;
    me.quests = [
      { id: 7, kind: 'deliver', state: 'offered', resource: 'boards', amount: 20, delivered: 0, until: t + 4 * 60_000, durationMs: 15 * 60_000, money: 300, reputation: 10 },
      { id: 8, kind: 'emergency', state: 'active', resource: 'fish', amount: 30, delivered: 12, until: t + 9 * 60_000, durationMs: 10 * 60_000, money: 200, reputation: 25 },
    ];
    h.tap('top.news');
    write('appview-news', h.view());
    h.tap('news.close');
    me.masterBuilder = undefined;
    h.tap('panel.help');
    write('appview-help', h.view());
    h.tap('help.close');
    world.pausedBy = 'bot';
    world.winner = { playerId: 'bot', name: 'Bot', color: '#f5a524', goal: 'people', time: 7_000_000 };
    h.msg(stateMessage(world, 'bot'));
    write('appview-victory-paused', h.view());
    write('output-store', h.tap('build.toggle'));
    h.online(false);
    write('appview-offline', h.view());

    // Scene deltas (#104): 25 states with a warehouse among them, for SceneView.merged(over:).
    // Kept small: buildings are sent whole every time (not merged), and of the wild plants and
    // patch ground (hundreds of KB) the first three each are enough to tell versions apart.
    const strip = (s: SceneView): SceneView => ({ ...s, buildings: [], wilds: s.wilds && s.wilds.slice(0, 3), ground: s.ground && s.ground.slice(0, 3) });
    const steps = playScene(25);
    expect(steps.some((s, i) => i > 0 && s.delta.territories !== null)).toBe(true);
    writeFileSync(`${DIR}scenes-deltas.json`, `${JSON.stringify({ deltas: steps.map((s) => strip(s.delta)), expected: strip(steps.at(-1)!.full) })}\n`);
    written.add('scenes-deltas.json');

    expect(written.size).toBeGreaterThanOrEqual(20);

    // VoiceOver (#100): every button in every view says something in words.
    let count = 0;
    for (const [name, view] of views) {
      for (const b of buttons(view)) {
        count++;
        expect(b.a11y ?? spoken(b.label), `${name}: ${b.id}`).toMatch(/\p{L}{2}/u);
      }
    }
    expect(count).toBeGreaterThan(200);
  }, 60_000);
});
