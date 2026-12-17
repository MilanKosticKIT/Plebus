import { describe, expect, it } from 'vitest';
import { buildingCell } from '../../../client/src/atlas.ts';
import { checkPlacement, type Building, type Producer, type World } from '../../../shared/src/index.ts';
import { GAME_ID, Harness, INIT, mapMessage, midGame, stateMessage, withHuman } from './helpers.ts';

/** A free spot for a woodcutter in the bot's territory (like freeSpot() in tests/ui.mjs). */
function freeSpot(h: Harness, type: 'woodcutter' | 'house' = 'woodcutter'): { x: number; y: number } {
  const { world } = h.core;
  for (let y = 0; y < world.height - 1; y++) {
    for (let x = 0; x < world.width - 1; x++) {
      if (checkPlacement(world, type, x, y).ok && h.core.canPlace(type, x, y).ok) return { x, y };
    }
  }
  throw new Error('no free spot');
}

const own = (world: World, type: Building['type']) => world.buildings.find((b) => b.owner === 'bot' && b.type === type)!;

describe('main menu → login → game', () => {
  it('asks for the running games once online and lists them', () => {
    const h = new Harness();
    const out = h.online();
    expect(out.send).toContainEqual({ t: 'listGames' });
    const world = midGame();
    h.msg({ t: 'games', games: [{ id: GAME_ID, settings: world.settings, players: [{ name: 'Bot', color: '#f5a524' }], time: 3_900_000 }] });
    const menu = h.view().mainMenu!;
    expect(menu.continue).toBeNull();
    expect(menu.games).toHaveLength(1);
    expect(menu.games[0]!.title).toBe('1 player');
    expect(menu.games[0]!.date).toBe('played 1 h 5 min');
    expect(menu.version).toBe('Version 1.8.1');
  });

  it('watches a game, logs in with name and colour, and enters it on welcome', () => {
    const h = new Harness();
    const world = withHuman(midGame());
    h.online();
    h.tap(`game.open:${GAME_ID}`);
    expect(h.last.send).toEqual([{ t: 'watch', id: GAME_ID }]);
    h.msg(mapMessage(world));
    expect(h.last.terrainChanged).toBe(true);
    expect(h.view().screen).toBe('login');
    h.msg(stateMessage(world, 'bot'));
    const login = h.view().login!;
    // Bot and Milan took orange and blue: the first free colour is chosen.
    expect(login.colors.filter((c) => !c.enabled).map((c) => c.color)).toEqual(['#3e8ef7', '#f5a524']);
    expect(login.colors.find((c) => c.selected)!.color).toBe('#e5484d');
    h.tap('login.join');
    expect(h.last.send).toEqual([]);
    h.ev({ e: 'input', field: 'name', value: 'iphone-app' });
    h.tap('login.color:#a855f7');
    h.tap('login.join');
    expect(h.last.send).toEqual([{ t: 'join', name: 'iphone-app', color: '#a855f7' }]);
    h.msg({ t: 'welcome', token: 'tok-9', playerId: 'p2' });
    expect(h.view().screen).toBe('game');
    expect(h.last.store).toContainEqual({ set: 'current', value: { token: 'tok-9', gameId: GAME_ID } });
  });

  it('shows the server error on the login screen', () => {
    const h = new Harness();
    const world = midGame();
    h.online();
    h.tap(`game.open:${GAME_ID}`);
    h.msg(mapMessage(world));
    h.msg({ t: 'error', message: 'That name is taken' });
    expect(h.view().login!.error).toBe('That name is taken');
    expect(h.view().toasts).toHaveLength(0);
  });

  it('resumes the stored session after a reconnect', () => {
    const h = new Harness({ current: { token: 'tok-1', gameId: GAME_ID }, known: [{ token: 'tok-1', name: 'Bot', gameId: GAME_ID }] });
    // A new connection, no game looked at yet: resume the session.
    expect(h.online().send).toContainEqual({ t: 'resume', token: 'tok-1' });
    const world = midGame();
    h.msg(mapMessage(world));
    expect(h.last.send).toContainEqual({ t: 'resume', token: 'tok-1' });
    h.msg(stateMessage(world, 'bot'));
    h.msg({ t: 'welcome', token: 'tok-1', playerId: 'bot' });
    expect(h.view().screen).toBe('game');
    // Connection lost and back: the game is watched again, the map triggers resume.
    h.online(false);
    expect(h.view().offline).toBe(true);
    expect(h.online().send).toEqual([{ t: 'watch', id: GAME_ID }]);
    expect(h.msg(mapMessage(world)).send).toEqual([{ t: 'resume', token: 'tok-1' }]);
  });

  it('forgets an unknown session and goes to the login', () => {
    const h = new Harness({ current: { token: 'old', gameId: GAME_ID }, known: [{ token: 'old', name: 'Bot', gameId: GAME_ID }] });
    h.online();
    h.msg(mapMessage(midGame()));
    h.msg({ t: 'forgotten' });
    expect(h.view().screen).toBe('login');
    expect(h.last.store).toContainEqual({ set: 'current', value: null });
    expect(h.last.store).toContainEqual({ set: 'known', value: [] });
  });

  it('goes back to the main menu and shows a toast when the game was ended by someone else', () => {
    const h = new Harness().playAs(midGame(), 'bot');
    h.msg({ t: 'noGame', reason: 'closed' });
    const view = h.view();
    expect(view.screen).toBe('main');
    expect(view.toasts.map((t) => t.text)).toEqual(['The game was ended. It is kept as “Autosave” in Load game.']);
    h.now += 3_001;
    h.ev({ e: 'tick' });
    expect(h.view().toasts).toEqual([]);
  });
});

describe('placing and building', () => {
  it('suggests the main base to a new player and builds it with Build', () => {
    const h = new Harness().playAs(withHuman(midGame()), 'p2');
    const view = h.view();
    expect(view.game!.placingPill!.type).toBe('warehouse');
    expect(h.last.camera?.centerOn).toBeDefined();
    const confirm = view.game!.confirm!;
    expect(confirm.ok).toBe(true);
    expect(confirm.text).toMatch(/^Main base here\? Free · \d+ wood · \d+ mountain · \d+ water cells in its area$/);
    const { pending } = h.core;
    h.tap('confirm.build');
    expect(h.last.send).toEqual([{ t: 'build', type: 'warehouse', x: pending!.x, y: pending!.y }]);
    expect(h.last.haptic).toBe('light');
  });

  it('places a woodcutter with two taps on the same cell', () => {
    const h = new Harness().playAs(midGame(), 'bot');
    h.tap('build.tab:raw');
    const menu = h.view().game!.buildMenu!;
    expect(menu.title).toBe('Raw materials');
    expect(menu.cards.map((c) => c.type)).toEqual(['woodcutter', 'quarry', 'mine', 'sheepfarm']);
    h.tap('build.pick:woodcutter');
    expect(h.view().game!.buildMenu).toBeNull();
    expect(h.view().game!.placingPill!.what).toEqual([{ text: 'Placing ' }, { text: 'Woodcutter', bold: true }]);
    const spot = freeSpot(h);
    h.ev({ e: 'tapCell', ...spot });
    expect(h.last.send).toEqual([]);
    const confirm = h.view().game!.confirm!;
    expect(confirm.text.startsWith('Woodcutter here? ')).toBe(true);
    expect(h.core.scene.view().placing!.ghost).toMatchObject({ ...spot, ok: true, art: { ...buildingCell('woodcutter', 1) } });
    h.ev({ e: 'tapCell', ...spot });
    expect(h.last.send).toEqual([{ t: 'build', type: 'woodcutter', ...spot }]);
  });

  it('refuses a spot on water with the reason', () => {
    const h = new Harness().playAs(midGame(), 'bot');
    h.tap('build.tab:raw');
    h.tap('build.pick:woodcutter');
    const { world } = h.core;
    const water = world.tiles.findIndex((t) => t === 'ocean');
    const at = { x: water % world.width, y: Math.floor(water / world.width) };
    h.ev({ e: 'tapCell', ...at });
    h.ev({ e: 'tapCell', ...at });
    expect(h.last.send).toEqual([]);
    expect(h.last.haptic).toBe('error');
    expect(h.view().toasts.at(-1)!.kind).toBe('error');
    expect(h.view().game!.confirm!.ok).toBe(false);
  });

  it('a tap on the map while the menu is open only closes the menu; ✕ stops placing', () => {
    const h = new Harness().playAs(midGame(), 'bot');
    const b = own(h.core.world, 'woodcutter');
    h.tap('build.tab:food');
    h.ev({ e: 'tapCell', x: b.x, y: b.y });
    expect(h.view().game!.buildMenu).toBeNull();
    expect(h.view().game!.panel).toBeNull();
    h.tap('build.tab:raw');
    h.tap('build.pick:quarry');
    h.tap('placing.stop');
    expect(h.view().game!.placingPill).toBeNull();
  });

  it('remembers the folded build bar', () => {
    const h = new Harness().playAs(midGame(), 'bot');
    h.tap('build.toggle');
    expect(h.last.store).toContainEqual({ set: 'buildBarOpen', value: false });
    expect(h.view().game!.buildBar.open).toBe(false);
  });

  it('sets and remembers the frame rate of the map (app only, default 60)', () => {
    const h = new Harness().playAs(midGame(), 'bot');
    expect(h.view().fps).toBe(60);
    h.tap('top.menu');
    h.tap('menu.settings');
    expect(h.view().settings!.fps.options.map((o) => [o.label, o.selected])).toEqual([['30 fps', false], ['60 fps', true], ['120 fps', false]]);
    h.tap('menu.fps:120');
    expect(h.last.store).toContainEqual({ set: 'fps', value: 120 });
    expect(h.view().fps).toBe(120);
    expect(new Harness({ fps: 30 }).view().fps).toBe(30);
    expect(new Harness({ fps: 45 }).view().fps).toBe(60);
  });
});

describe('panel actions', () => {
  it('selects a building with a tap and sends upgrade, toggle and two-tap demolish', () => {
    const h = new Harness().playAs(midGame(), 'bot');
    const b = own(h.core.world, 'woodcutter') as Producer;
    h.ev({ e: 'tapCell', x: b.x + 1, y: b.y + 1 });
    const panel = h.view().game!.panel!;
    expect(panel.title).toMatch(/^Woodcutter · Level \d\/5$/);
    expect(panel.owner).toEqual({ name: 'Bot', color: '#f5a524', you: true, label: 'Bot (you)' });
    expect(panel.actions.map((a) => a.id)).toEqual(['panel.upgrade', 'panel.toggle', 'panel.fullCut', 'panel.plant', 'panel.demolish']);
    expect(h.core.scene.view().selection).toEqual({ x0: b.x, y0: b.y, x1: b.x + 1, y1: b.y + 1 });
    h.tap('panel.toggle');
    expect(h.last.send).toEqual([{ t: 'toggle', id: b.id }]);
    h.tap('panel.demolish');
    expect(h.last.send).toEqual([]);
    expect(h.view().game!.panel!.actions.at(-1)!.label).toEqual([{ text: 'Tap again to demolish' }]);
    h.now += 1_000;
    h.tap('panel.demolish');
    expect(h.last.send).toEqual([{ t: 'demolish', id: b.id }]);
  });

  it('demolish disarms after 3 s', () => {
    const h = new Harness().playAs(midGame(), 'bot');
    const b = own(h.core.world, 'quarry');
    h.ev({ e: 'tapCell', x: b.x, y: b.y });
    h.tap('panel.demolish');
    h.now += 3_000;
    h.ev({ e: 'tick' });
    expect(h.last.viewChanged).toBe(true);
    expect(h.view().game!.panel!.actions.at(-1)!.label).toEqual([{ text: 'Demolish' }]);
    h.tap('panel.demolish');
    expect(h.last.send).toEqual([]);
  });

  it('plant mode: the area turns yellow and the next tap plants', () => {
    const h = new Harness().playAs(midGame(), 'bot');
    const b = own(h.core.world, 'woodcutter');
    h.ev({ e: 'tapCell', x: b.x, y: b.y });
    expect(h.core.scene.view().area!.plant).toBe(false);
    h.tap('panel.plant');
    expect(h.view().toasts.at(-1)!.text).toBe('Pick a free cell in the woodcutter’s reach to plant trees');
    const area = h.core.scene.view().area!;
    expect(area.plant).toBe(true);
    if (area.cells.length) {
      const cell = area.cells[0]!;
      h.ev({ e: 'tapCell', x: cell % h.core.world.width, y: Math.floor(cell / h.core.world.width) });
      expect(h.last.send).toEqual([{ t: 'reforest', id: b.id, x: cell % h.core.world.width, y: Math.floor(cell / h.core.world.width) }]);
    }
  });

  it('opens the encyclopedia page of the building with ?', () => {
    const h = new Harness().playAs(midGame(), 'bot');
    const b = own(h.core.world, 'house');
    h.ev({ e: 'tapCell', x: b.x, y: b.y });
    h.tap('panel.help');
    const view = h.view();
    expect(view.overlay).toBe('help');
    expect(view.help).toMatchObject({ url: `${INIT.manualBase}building-house.html`, open: true });
    h.tap('help.close');
    expect(h.view().overlay).toBeNull();
    // The page is kept for the next opening without a page.
    h.tap('top.menu');
    h.tap('menu.help');
    expect(h.view().help!.url).toBe(`${INIT.manualBase}building-house.html`);
  });

  it('foreign buildings show rows without actions', () => {
    const h = new Harness().playAs(withHuman(midGame()), 'p2');
    h.tap('placing.stop');
    const b = own(h.core.world, 'house');
    h.ev({ e: 'tapCell', x: b.x, y: b.y });
    const panel = h.view().game!.panel!;
    expect(panel.owner.you).toBe(false);
    expect(panel.actions).toEqual([]);
    expect(panel.rows.length).toBeGreaterThan(2);
  });
});

describe('speed, pause, stats, menu', () => {
  it('only the host pauses; others get a toast', () => {
    const h = new Harness().playAs(midGame(), 'bot');
    h.tap('top.pause');
    expect(h.last.send).toEqual([{ t: 'pauseGame', paused: true }]);
    h.tap('top.speed:5');
    expect(h.last.send).toEqual([{ t: 'setSpeed', speed: 5 }]);
    const g = new Harness().playAs(withHuman(midGame()), 'p2');
    // The host is the bot (stateMessage(world, 'bot')).
    g.tap('top.pause');
    expect(g.last.send).toEqual([]);
    expect(g.view().toasts.at(-1)!.text).toBe('Only Bot can pause the game');
    expect(g.view().game!.topBar.speed.canPause).toBe(false);
  });

  it('shows the pause banner with Resume for the host', () => {
    const world = midGame();
    world.pausedBy = 'bot';
    const h = new Harness().playAs(world, 'bot');
    const banner = h.view().game!.pauseBanner!;
    expect(banner.text[0]).toEqual({ text: 'Paused by you ' });
    expect(banner.resume!.id).toBe('pause.resume');
    expect(h.core.scene.view().pace).toBe(0);
  });

  it('reserves send setReserve on commit only', () => {
    const h = new Harness().playAs(midGame(), 'bot');
    h.tap('top.stats');
    expect(h.view().overlay).toBe('stats');
    h.ev({ e: 'input', field: 'reserve', key: 'wood', value: '2' });
    expect(h.last.send).toEqual([]);
    h.ev({ e: 'input', field: 'reserve', key: 'wood', value: '25', commit: true });
    expect(h.last.send).toEqual([{ t: 'setReserve', resource: 'wood', amount: 25 }]);
    h.ev({ e: 'input', field: 'reserve', key: 'stone', value: '99999', commit: true });
    expect(h.last.send).toEqual([{ t: 'setReserve', resource: 'stone', amount: 10_000 }]);
  });

  it('saves with the default name and leaves with Main menu', () => {
    const h = new Harness().playAs(midGame(), 'bot');
    h.tap('top.menu');
    const menu = h.view().menu!;
    expect(menu.saveName.startsWith('Coast ')).toBe(true);
    h.tap('menu.save');
    expect(h.last.send).toEqual([{ t: 'saveGame', name: menu.saveName }]);
    h.msg({ t: 'saved', name: menu.saveName });
    expect(h.view().toasts.at(-1)!.text).toBe(`Saved “${menu.saveName}”`);
    h.tap('menu.nerd');
    expect(h.last.store).toContainEqual({ set: 'nerd', value: true });
    h.tap('menu.main');
    expect(h.last.send).toEqual([{ t: 'leaveGame' }]);
  });

  it('end game for everyone sends closeGame without the "ended" toast', () => {
    const h = new Harness().playAs(midGame(), 'bot');
    h.tap('top.menu');
    h.tap('menu.end');
    expect(h.last.send).toEqual([{ t: 'closeGame' }]);
    h.msg({ t: 'noGame', reason: 'closed' });
    expect(h.view().toasts).toEqual([]);
  });

  it('load list: loading, then the saves; back to the menu', () => {
    const h = new Harness().playAs(midGame(), 'bot');
    h.tap('top.menu');
    h.tap('menu.load');
    expect(h.last.send).toEqual([{ t: 'listSaves' }]);
    expect(h.view().load).toMatchObject({ loading: true, empty: 'Loading…' });
    h.msg({ t: 'saves', saves: [] });
    expect(h.view().load!.empty).toBe('No saved games yet. Save one from the menu while playing.');
    h.tap('load.back');
    expect(h.view().screen).toBe('game');
    expect(h.view().overlay).toBe('menu');
  });

  it('shows the victory once per game', () => {
    const world = midGame();
    const h = new Harness().playAs(world, 'bot');
    world.winner = { playerId: 'bot', name: 'Bot', color: '#f5a524', goal: 'gold', time: 3_000_000 };
    h.msg(stateMessage(world, 'bot'));
    expect(h.view().victory).toMatchObject({ title: 'You win!', text: 'Reached 5,000 gold after 50 min of play. The game goes on.' });
    expect(h.last.haptic).toBe('success');
    h.tap('victory.close');
    h.msg(stateMessage(world, 'bot'));
    expect(h.view().victory).toBeNull();
  });
});

describe('new game', () => {
  it('changes settings, redraws the preview and starts', () => {
    const h = new Harness();
    h.online();
    h.tap('main.new');
    let view = h.view().newGame!;
    expect(view.groups.map((g) => g.key)).toEqual(['start', 'mapType', 'mapSize', 'peopleGoal', 'goldGoal', 'bot']);
    expect(view.preview.tiles).toHaveLength(view.preview.width * view.preview.height);
    h.tap('newgame.set:mapSize:medium');
    h.ev({ e: 'input', field: 'seed', value: '12a34' });
    view = h.view().newGame!;
    expect(view.seed).toBe('1234');
    expect(view.sizeText).toBe('Medium: 192 × 120 cells · 2.3× the area of Small');
    expect(view.groups[2]!.options.find((o) => o.selected)!.label).toBe('Medium');
    h.tap('newgame.start');
    expect(h.last.send).toEqual([{ t: 'newGame', settings: expect.objectContaining({ seed: 1234, mapSize: 'medium' }) }]);
  });

  it('a computer opponent (#19): None sends no bot, the others their level', () => {
    const h = new Harness();
    h.online();
    h.tap('main.new');
    expect(h.view().newGame!.groups[5]!.options.find((o) => o.selected)!.label).toBe('None');
    h.tap('newgame.set:bot:hard');
    expect(h.view().newGame!.groups[5]!.options.find((o) => o.selected)!.label).toBe('Hard');
    h.tap('newgame.start');
    expect(h.last.send).toEqual([{ t: 'newGame', settings: expect.objectContaining({ bot: 'hard' }) }]);
    h.tap('newgame.set:bot:none');
    h.tap('newgame.start');
    expect((h.last.send[0] as { settings: { bot?: string } }).settings.bot).toBeUndefined();
  });
});

describe('news center (#22)', () => {
  it('toasts only news that came after joining, warnings as errors; Show centres and selects', () => {
    const world = midGame();
    const me = world.players.find((p) => p.id === 'bot')!;
    me.news = [{ id: 1, time: world.time, kind: 'milestone', text: '100 residents' }];
    const h = new Harness().playAs(world, 'bot');
    expect(h.view().toasts).toEqual([]);
    expect(h.view().game!.topBar.newsCount).toBe('1');
    const house = world.buildings.find((b) => b.owner === 'bot' && b.type === 'house')!;
    me.news.push({ id: 2, time: world.time, kind: 'warning', text: 'Houses go hungry', at: { x: house.x, y: house.y } });
    h.msg(stateMessage(world, 'bot'));
    expect(h.view().toasts.map((t) => [t.text, t.kind])).toEqual([['⚠️ Houses go hungry', 'error']]);
    h.tap('top.news');
    expect(h.last.send).toEqual([{ t: 'newsRead', upTo: 2 }]);
    expect(h.view().news!.items.map((n) => n.unread)).toEqual([true, true]);
    h.tap(h.view().news!.items[0]!.show!.id);
    expect(h.view().news).toBeNull();
    expect(h.core.selected()?.id).toBe(house.id);
  });

  it('the back gesture closes the news first', () => {
    const h = new Harness().playAs(midGame(), 'bot');
    h.tap('top.news');
    expect(h.view().overlay).toBe('news');
    h.ev({ e: 'cancel' });
    expect(h.view().news).toBeNull();
  });
});

describe('App Store screenshots (#101)', () => {
  it('InitData.openGame opens that game once the list shows it, once', () => {
    const world = midGame();
    const h = new Harness({ openGame: GAME_ID });
    h.online();
    h.msg({ t: 'games', games: [{ id: 'other', settings: world.settings, players: [], time: 0 }] });
    expect(h.view().screen).toBe('main');
    h.msg({ t: 'games', games: [{ id: GAME_ID, settings: world.settings, players: [], time: world.time }] });
    expect(h.last.send).toContainEqual({ t: 'watch', id: GAME_ID });
    h.tap('login.back');
    h.msg({ t: 'games', games: [{ id: GAME_ID, settings: world.settings, players: [], time: world.time }] });
    expect(h.last.send).not.toContainEqual({ t: 'watch', id: GAME_ID });
  });
});

describe('map renderer (#99)', () => {
  it('the 3D prototype is a nerd-mode setting, stored, and shown only with nerd mode on', () => {
    const h = new Harness().playAs(midGame(), 'bot');
    h.tap('top.menu');
    h.tap('menu.settings');
    expect(h.view().settings!.renderer).toBeNull();
    h.tap('menu.nerd');
    const group = h.view().settings!.renderer!;
    expect(group.options.map((o) => [o.label, o.selected])).toEqual([
      ['2D', true],
      ['3D (prototype)', false],
    ]);
    h.tap('menu.renderer:3d');
    expect(h.last.store).toContainEqual({ set: 'renderer', value: '3d' });
    expect(h.view().renderer).toBe('3d');
    // Nerd mode off: back to 2D on screen, the choice stays.
    h.tap('menu.nerd');
    expect(h.view().renderer).toBe('2d');
    expect(h.view().settings!.renderer).toBeNull();
    // A new start with the stored choice and nerd mode on.
    const again = new Harness({ renderer: '3d', nerd: true }).playAs(midGame(), 'bot');
    expect(again.view().renderer).toBe('3d');
    expect(new Harness({ renderer: 'vr', nerd: true }).view().renderer).toBe('2d');
  });
});
