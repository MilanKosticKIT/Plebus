// Hardware keyboard, mouse hover and pointer clicks (#98): the browser's keydown handler
// (main.ts), buildKey (ui.ts) and onHover, ported into the core.
import { beforeEach, describe, expect, it } from 'vitest';
import type { World } from '../../../shared/src/index.ts';
import { plain } from '../src/rich.ts';
import { Harness, midGame, stateMessage } from './helpers.ts';

let world: World;
let h: Harness;
const key = (k: string) => h.ev({ e: 'key', key: k });

function freeSpot(type: 'woodcutter' | 'house'): { x: number; y: number } {
  for (let y = 0; y < world.height - 1; y++) for (let x = 0; x < world.width - 1; x++) if (h.core.canPlace(type, x, y).ok) return { x, y };
  throw new Error('no free spot');
}

beforeEach(() => {
  world = midGame(120);
  world.winner = null;
  h = new Harness({ keyboard: true }).playAs(world, 'bot');
});

describe('game keys', () => {
  it('R M S I E open the books, statistics, news and encyclopedia; their own key or Esc closes them', () => {
    key('r');
    expect(h.view().overlay).toBe('research');
    key('s'); // ignored while the book is open
    expect(h.view().overlay).toBe('research');
    key('R');
    expect(h.view().overlay).toBeNull();
    key('m');
    expect(h.view().overlay).toBe('market');
    key('Escape');
    expect(h.view().overlay).toBeNull();
    key('S');
    expect(h.view().overlay).toBe('stats');
    key('s');
    expect(h.view().overlay).toBeNull();
    key('i');
    expect(h.core.newsUnreadFrom).not.toBeNull();
    key('I');
    expect(h.core.newsUnreadFrom).toBeNull();
    key('e');
    expect(h.view().help?.open).toBe(true);
    key('r'); // nothing while the encyclopedia is open
    expect(h.core.book).toBeNull();
    key('Escape');
    expect(h.view().help?.open).toBe(false);
  });

  it('B folds the build bar, digits open categories and pick cards (1 1 = woodcutter)', () => {
    key('b');
    expect(h.view().game!.buildBar.open).toBe(false);
    const out = key('b');
    expect(h.view().game!.buildBar.open).toBe(true);
    expect(out.store).toContainEqual({ set: 'buildBarOpen', value: true });
    key('1');
    expect(h.core.openCategory).toBe('raw');
    key('1');
    expect(h.core.placing).toBe('woodcutter');
    expect(h.core.openCategory).toBeNull();
    key('9'); // no ninth category
    expect(h.core.openCategory).toBeNull();
  });

  it('Esc steps back: plant mode, build menu, placing, selection, then the menu', () => {
    const wc = world.buildings.find((b) => b.owner === 'bot' && b.type === 'woodcutter')!;
    h.ev({ e: 'tapCell', x: wc.x, y: wc.y });
    h.tap('panel.plant');
    expect(h.core.plantFor).toBe(wc.id);
    key('Escape');
    expect(h.core.plantFor).toBeNull();
    expect(h.core.selectedId).toBe(wc.id);
    key('2');
    expect(h.core.openCategory).not.toBeNull();
    key('Escape');
    expect(h.core.openCategory).toBeNull();
    h.tap('build.pick:woodcutter');
    expect(h.core.placing).toBe('woodcutter');
    key('Escape');
    expect(h.core.placing).toBeNull();
    h.ev({ e: 'tapCell', x: wc.x, y: wc.y });
    key('Escape');
    expect(h.core.selectedId).toBeNull();
    key('Escape');
    expect(h.view().overlay).toBe('menu');
    key('r'); // keys other than Esc do nothing in the menu
    expect(h.view().overlay).toBe('menu');
    key('Escape');
    expect(h.view().overlay).toBeNull();
  });

  it('U P Delete act on the selected building like its panel buttons', () => {
    const wc = world.buildings.find((b) => b.owner === 'bot' && b.type === 'woodcutter')!;
    h.ev({ e: 'tapCell', x: wc.x, y: wc.y });
    expect(key('p').send).toContainEqual({ t: 'toggle', id: wc.id });
    key('Delete'); // first press arms, like the panel button
    expect(h.view().game!.panel!.actions.find((a) => a.id === 'panel.demolish')!.label).toEqual([{ text: 'Tap again to demolish' }]);
    expect(key('Delete').send).toContainEqual({ t: 'demolish', id: wc.id });
    const house = world.buildings.find((b) => b.owner === 'bot' && b.type === 'house' && b.level < 5)!;
    h.ev({ e: 'tapCell', x: house.x, y: house.y });
    const out = key('u');
    expect(out.send.length + h.view().toasts.length).toBeGreaterThan(0);
  });

  it('Space pauses, + − zoom and H centres through camera commands, N toggles nerd mode', () => {
    expect(key(' ').send).toContainEqual({ t: 'pauseGame', paused: true });
    const zin = key('+').camera!;
    expect(zin.zoomBy).toBe(1.4);
    expect(zin.centerOn).toBeNull();
    expect(key('=').camera!.zoomBy).toBe(1.4);
    const zout = key('-').camera!;
    expect(zout.zoomBy).toBeCloseTo(1 / 1.4);
    expect(zout.seq).toBeGreaterThan(zin.seq);
    expect(key('h').camera!.centerOn).not.toBeNull();
    key('n');
    expect(h.view().game!.nerd).not.toBeNull();
    key('N');
    expect(h.view().game!.nerd).toBeNull();
  });

  it('keys do nothing before the game', () => {
    const m = new Harness({ keyboard: true });
    m.online();
    const out = m.ev({ e: 'key', key: 'r' });
    expect(out.viewChanged).toBe(false);
    expect(m.view().screen).toBe('main');
  });
});

describe('mouse and trackpad', () => {
  it('hover shows the tip and the ghost under the pointer; leaving clears them', () => {
    const wc = world.buildings.find((b) => b.owner === 'bot' && b.type === 'woodcutter')!;
    h.ev({ e: 'hoverCell', x: wc.x, y: wc.y });
    expect(h.view().game!.tip?.text).toMatch(/^Woodcutter · Level \d · Bot$/);
    h.tap('build.pick:woodcutter');
    const spot = freeSpot('woodcutter');
    h.ev({ e: 'hoverCell', ...spot });
    expect(h.core.scene.view().placing?.ghost).toMatchObject({ x: spot.x, y: spot.y, ok: true });
    expect(h.core.scene.view().area?.cells.length).toBeGreaterThan(0);
    expect(h.view().game!.tip?.text).toMatch(/wood/);
    h.ev({ e: 'hoverEnd' });
    expect(h.view().game!.tip).toBeNull();
    expect(h.core.scene.view().placing?.ghost).toBeNull();
  });

  it('the same cell again changes nothing (Swift sends only cell changes, the core is safe anyway)', () => {
    h.ev({ e: 'hoverCell', x: 3, y: 3 });
    expect(h.ev({ e: 'hoverCell', x: 3, y: 3 }).viewChanged).toBe(false);
  });

  it('a pointer click builds at once, a finger first shows the spot', () => {
    h.tap('build.pick:woodcutter');
    const spot = freeSpot('woodcutter');
    expect(h.ev({ e: 'tapCell', ...spot }).send).toEqual([]);
    h.tap('confirm.cancel');
    expect(h.ev({ e: 'tapCell', ...spot, pointer: true }).send).toContainEqual({ t: 'build', type: 'woodcutter', x: spot.x, y: spot.y });
  });
});

describe('keyboard hints', () => {
  it('the view says whether a keyboard is there; the menu shows the matching controls', () => {
    expect(h.view().keyboard).toBe(true);
    h.tap('top.menu');
    expect(h.view().menu!.controlsTitle).toBe('Controls');
    expect(h.view().menu!.controls[1]).toEqual({ term: '1–9', text: 'Open a category of the build bar, then pick its building by number (1 1 = woodcutter)' });
    h.ev({ e: 'keyboard', present: false });
    expect(h.view().keyboard).toBe(false);
    expect(h.view().menu!.controlsTitle).toBe('Touch');
    expect(h.view().menu!.controls.at(-1)!.term).toBe('Long press');
  });

  it('the pause banner names Space with a keyboard, the Resume button without', () => {
    world.pausedBy = 'bot';
    h.msg(stateMessage(world, 'bot'));
    const textOf = () => h.view().game!.pauseBanner!.text.map((p) => ('text' in p ? p.text : '')).join('');
    expect(textOf()).toBe('Paused by you · Space to resume');
    h.ev({ e: 'keyboard', present: false });
    expect(textOf()).toBe('Paused by you · tap Resume');
  });

  it('without the init flag there is no keyboard', () => {
    expect(new Harness().view().keyboard).toBe(false);
  });
});

describe('Mac menu bar (#95)', () => {
  it('items are enabled only where their screen is', () => {
    const m = new Harness();
    m.online();
    let cmd = m.view().commands;
    expect([cmd.newGame.enabled, cmd.save.enabled, cmd.load.enabled, cmd.pause.enabled]).toEqual([true, false, true, false]);
    expect(cmd.load.action).toEqual({ e: 'button', id: 'main.load' });
    cmd = h.view().commands;
    expect([cmd.newGame.enabled, cmd.save.enabled, cmd.load.enabled, cmd.pause.enabled]).toEqual([false, true, true, true]);
    expect(cmd.load.action).toEqual({ e: 'button', id: 'menu.load' });
    expect(plain(cmd.pause.label)).toBe('Pause Game');
    h.ev(cmd.save.action);
    expect(h.view().overlay).toBe('menu');
    expect(h.view().commands.save.enabled).toBe(false);
  });
});

describe('right click (Auftrag 37)', () => {
  it('stops placing at once, then deselects — like main.ts onCancel', () => {
    key('1');
    key('1');
    expect(h.core.placing).toBe('woodcutter');
    h.ev({ e: 'rightClick' });
    expect(h.core.placing).toBeNull();
    const wc = world.buildings.find((b) => b.owner === 'bot' && b.type === 'woodcutter')!;
    h.ev({ e: 'tapCell', x: wc.x, y: wc.y });
    expect(h.view().game!.panel).not.toBeNull();
    h.ev({ e: 'rightClick' });
    expect(h.view().game!.panel).toBeNull();
  });

  it('leaves the build menu alone and ends plant mode first', () => {
    key('1');
    expect(h.core.openCategory).toBe('raw');
    h.ev({ e: 'rightClick' });
    expect(h.core.openCategory).toBe('raw');
    key('Escape');
    const wc = world.buildings.find((b) => b.owner === 'bot' && b.type === 'woodcutter')!;
    h.ev({ e: 'tapCell', x: wc.x, y: wc.y });
    h.tap('panel.plant');
    expect(h.core.plantFor).toBe(wc.id);
    h.ev({ e: 'rightClick' });
    expect(h.core.plantFor).toBeNull();
  });
});
