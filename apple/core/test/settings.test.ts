// Settings (app only, Auftrag 35): from the main menu and the pause menu, with the interface size.
import { describe, expect, it } from 'vitest';
import { plain } from '../src/rich.ts';
import { Harness, midGame } from './helpers.ts';

describe('settings (Auftrag 35)', () => {
  it('open from the main menu; Done and Esc close them', () => {
    const h = new Harness();
    h.online();
    expect(plain(h.view().mainMenu!.settings.label)).toBe('Settings');
    h.tap('main.settings');
    const v = h.view();
    expect(v.overlay).toBe('settings');
    expect(v.settings!.title).toBe('Settings');
    expect(plain(v.settings!.close.label)).toBe('Done');
    h.tap('settings.close');
    expect(h.view().overlay).toBeNull();
    expect(h.view().screen).toBe('main');
    h.tap('main.settings');
    h.ev({ e: 'cancel' });
    expect(h.view().settings).toBeNull();
  });

  it('from the pause menu they take its place and give it back', () => {
    const h = new Harness({ keyboard: true }).playAs(midGame(), 'bot');
    h.tap('top.menu');
    expect(plain(h.view().menu!.settings.label)).toBe('Settings');
    h.tap('menu.settings');
    expect(h.view().overlay).toBe('settings');
    expect(h.view().menu).toBeNull();
    // Game keys do nothing here; Esc goes back to the pause menu.
    h.ev({ e: 'key', key: 'r' });
    expect(h.view().overlay).toBe('settings');
    h.ev({ e: 'key', key: 'Escape' });
    expect(h.view().overlay).toBe('menu');
    h.tap('menu.settings');
    h.tap('settings.close');
    expect(h.view().overlay).toBe('menu');
  });

  it('interface size: 75–200 %, default 100 %, stored and sent to Swift', () => {
    const h = new Harness();
    h.online();
    expect(h.view().uiScale).toBe(1);
    h.tap('main.settings');
    const group = h.view().settings!.uiScale;
    expect(group.label).toBe('Interface size');
    expect(group.options.map((o) => [o.label, o.selected])).toEqual([
      ['75 %', false],
      ['100 %', true],
      ['125 %', false],
      ['150 %', false],
      ['200 %', false],
    ]);
    expect(h.tap('settings.uiScale:1.5').store).toEqual([{ set: 'uiScale', value: 1.5 }]);
    expect(h.view().uiScale).toBe(1.5);
    // Unknown sizes are ignored.
    expect(h.tap('settings.uiScale:3').store).toEqual([]);
    expect(new Harness({ uiScale: 2 }).view().uiScale).toBe(2);
    expect(new Harness({ uiScale: 7 }).view().uiScale).toBe(1);
  });

  it('holds what left the pause menu: frame rate, sound, nerd mode, renderer', () => {
    const h = new Harness().playAs(midGame(), 'bot');
    h.tap('top.menu');
    const menu = h.view().menu! as unknown as Record<string, unknown>;
    for (const gone of ['fps', 'sound', 'nerd', 'renderer']) expect(menu[gone]).toBeUndefined();
    h.tap('menu.settings');
    const s = h.view().settings!;
    expect(s.fps.label).toBe('Frame rate');
    expect(plain(s.sound.label)).toBe('Sound: off');
    expect(plain(s.nerd.label)).toBe('Nerd mode: off');
  });
});

describe('settings in the menu bar (Auftrag 35)', () => {
  it('⌘, opens them anywhere; closing goes back where you were', () => {
    const h = new Harness().playAs(midGame(), 'bot');
    expect(h.view().commands.settings.enabled).toBe(true);
    h.tap('settings.open');
    expect(h.view().overlay).toBe('settings');
    expect(h.view().commands.settings.enabled).toBe(false);
    h.tap('settings.close');
    expect(h.view().overlay).toBeNull();
    h.tap('top.menu');
    h.tap('settings.open');
    h.tap('settings.close');
    expect(h.view().overlay).toBe('menu');
  });
});
