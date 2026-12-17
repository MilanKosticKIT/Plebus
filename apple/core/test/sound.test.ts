// Sound on/off (#37, client/src/sound.ts and index.html #menu-sound).
import { describe, expect, it } from 'vitest';
import { plain } from '../src/rich.ts';
import { Harness, midGame } from './helpers.ts';

describe('sound (#37)', () => {
  it('off by default; the pause menu switches it, remembered as a store op', () => {
    const h = new Harness().playAs(midGame(), 'bot');
    expect(h.view().sound).toBe(false);
    h.tap('top.menu');
    h.tap('menu.settings');
    expect(plain(h.view().settings!.sound.label)).toBe('Sound: off');
    const out = h.tap('menu.sound');
    expect(out.store).toEqual([{ set: 'sound', value: true }]);
    expect(out.viewChanged).toBe(true);
    expect(h.view().sound).toBe(true);
    expect(plain(h.view().settings!.sound.label)).toBe('Sound: on');
    expect(h.tap('menu.sound').store).toEqual([{ set: 'sound', value: false }]);
    expect(h.view().sound).toBe(false);
  });

  it('starts as saved', () => {
    expect(new Harness({ sound: true }).view().sound).toBe(true);
  });

  it('the button sits right after nerd mode (now in the settings, Auftrag 35)', () => {
    const h = new Harness().playAs(midGame(), 'bot');
    h.tap('top.menu');
    h.tap('menu.settings');
    const keys = Object.keys(h.view().settings!);
    expect(keys.indexOf('sound')).toBe(keys.indexOf('nerd') + 1);
  });
});
