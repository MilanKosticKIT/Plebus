// Offline play on the app's own server (#108): the core's part — the buttons that switch,
// the banner's offer, the opponent default and the encyclopedia's note.
import { describe, expect, it } from 'vitest';
import { plain } from '../src/rich.ts';
import { Harness } from './helpers.ts';

describe('offline play (#108)', () => {
  it('the main menu offers "Play offline"; the button asks Swift to switch', () => {
    const h = new Harness();
    h.online();
    const menu = h.view().mainMenu!;
    expect([menu.mode.id, plain(menu.mode.label)]).toEqual(['main.offline', 'Play offline']);
    expect(menu.subtitle).toBe('Build a small economy on a shared island.');
    expect(h.tap('main.offline').server).toBe('offline');
    // Other outputs do not switch.
    expect(h.tap('main.new').server).toBeNull();
  });

  it('on the app\'s own server: "Play online", its own wording, Medium opponent by default', () => {
    const h = new Harness({ local: true });
    h.online();
    const menu = h.view().mainMenu!;
    expect([menu.mode.id, plain(menu.mode.label)]).toEqual(['main.online', 'Play online']);
    expect(menu.subtitle).toBe('Offline: your own games on this device.');
    expect(menu.gamesTitle).toBe('Your running games');
    expect(h.tap('main.online').server).toBe('online');
    h.tap('main.new');
    const bot = h.view().newGame!.groups.find((g) => g.key === 'bot')!;
    expect(bot.options.find((o) => o.selected)!.label).toBe('Medium');
    // Still a choice: None sends no opponent.
    h.tap('newgame.set:bot:none');
    expect(h.tap('newgame.start').send).toEqual([{ t: 'newGame', settings: expect.not.objectContaining({ bot: expect.anything() }) }]);
    // Online the default stays without an opponent, like the browser.
    const online = new Harness();
    online.online();
    online.tap('main.new');
    expect(online.view().newGame!.groups.find((g) => g.key === 'bot')!.options.find((o) => o.selected)!.label).toBe('None');
  });

  it('the offline banner offers "Play offline" after 10 s without the server', () => {
    const h = new Harness();
    // At start the server was never reached.
    h.now = 9_000;
    expect(h.view().offlinePlay).toBeNull();
    h.now = 10_000;
    expect(h.ev({ e: 'tick' }).viewChanged).toBe(true);
    const offer = h.view().offlinePlay!;
    expect([offer.id, plain(offer.label)]).toEqual(['offline.play', 'Play offline']);
    expect(h.tap('offline.play').server).toBe('offline');
    // Reached: gone. Lost again: 10 s more.
    h.online();
    expect(h.view().offlinePlay).toBeNull();
    h.now = 20_000;
    h.online(false);
    h.now = 29_000;
    expect(h.view().offlinePlay).toBeNull();
    h.now = 30_000;
    expect(h.view().offlinePlay).not.toBeNull();
  });

  it('never on the app\'s own server', () => {
    const h = new Harness({ local: true });
    h.now = 60_000;
    expect(h.view().offlinePlay).toBeNull();
  });

  it('the encyclopedia says it needs a connection when it cannot load', () => {
    const h = new Harness({ local: true });
    h.online();
    h.tap('main.help');
    expect(h.view().help!.failText).toBe('The encyclopedia needs a connection.');
  });
});
