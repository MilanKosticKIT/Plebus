// Browser test against a running server: the iPhone 17 Pro Max (WebKit, touch, portrait and
// landscape) and 1080p (Chromium, full screen and a window with browser bars). Run through
// tests/ui.sh, which starts the built image and the Playwright container side by side.
//
// One fixed seed and one game for all four devices (the game takes four players), one device
// after another: browsers draw the map in software, in parallel they only slow each other down.
// Success is read from the game state over the server's own WebSocket, not from the absence
// of a toast. Pages render at device scale 1: the layout is in CSS pixels anyway, and
// software WebGL at 3× is slow.

import { mkdirSync } from 'node:fs';
import { firefox, webkit } from 'playwright';

const BASE = process.env.BASE_URL ?? 'http://127.0.0.1:8080';
const SHOTS = process.env.SHOTS_DIR ?? 'ui-shots';
const SEED = '4242';
// Must match client/src/art.ts (TILE) and the zoom the scene starts with (Scene.setMap).
const CELL_PX = 32 * 0.75;

const IPHONE_UA =
  'Mozilla/5.0 (iPhone; CPU iPhone OS 26_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/26.0 Mobile/15E148 Safari/604.1';
const DEVICES = [
  {
    name: 'iphone',
    browser: webkit,
    newGame: true,
    context: { viewport: { width: 440, height: 956 }, deviceScaleFactor: 1, isMobile: true, hasTouch: true, userAgent: IPHONE_UA },
  },
  {
    name: 'iphone-landscape',
    browser: webkit,
    context: { viewport: { width: 956, height: 440 }, deviceScaleFactor: 1, isMobile: true, hasTouch: true, userAgent: IPHONE_UA },
  },
  { name: 'desktop-1080p', browser: firefox, context: { viewport: { width: 1920, height: 1080 } } },
  { name: 'desktop-window', browser: webkit, context: { viewport: { width: 1920, height: 940 } } },
];

const failures = [];
const t0 = Date.now();
function check(device, what, ok) {
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${device}: ${what}  [${((Date.now() - t0) / 1000).toFixed(1)} s]`);
  if (!ok) failures.push(`${device}: ${what}`);
}

/** The page's game as the server sends it: the map and the current state. */
function serverGame(page) {
  return page.evaluate(
    () =>
      new Promise((resolve, reject) => {
        const ws = new WebSocket(`${location.origin.replace(/^http/, 'ws')}/ws`);
        let map;
        ws.onmessage = (e) => {
          const msg = JSON.parse(e.data);
          // Several games can run: look at this tab's game (or the only one).
          if (msg.t === 'games' && !map) {
            const id = sessionStorage.getItem('plebus.game') ?? msg.games[0]?.id;
            if (id) ws.send(JSON.stringify({ t: 'watch', id }));
          }
          if (msg.t === 'map') map = msg;
          if (msg.t === 'state') {
            ws.close();
            resolve({ map, state: msg });
          }
        };
        ws.onerror = () => reject(new Error('WebSocket failed'));
        setTimeout(() => reject(new Error('no game state')), 5000);
      }),
  );
}

async function buildingCount(page) {
  return (await serverGame(page)).state.buildings.length;
}

async function waitForBuildings(page, count) {
  for (let i = 0; i < 20; i++) {
    if ((await buildingCount(page)) >= count) return true;
    await page.waitForTimeout(150);
  }
  return false;
}

/**
 * A free 2×2 buildable spot near the middle of the screen, inside the player's territory, as
 * screen coordinates of its centre. The view is centred on the player's main base.
 */
async function freeSpot(page, name) {
  const { map, state } = await serverGame(page);
  const { width: sw, height: sh } = page.viewportSize();
  const me = state.players.find((p) => p.name === name.slice(0, 16));
  const base = state.buildings.find((b) => b.owner === me?.id && b.main);
  const others = state.buildings.filter((b) => b.main && b.owner !== me?.id);
  if (!base) return undefined;
  const buildable = (x, y) => ['g', 'f'].includes(map.tiles[y * map.width + x]);
  // Keep a cell of distance to every building, so taps cannot hit a neighbour.
  const taken = (x, y) => state.buildings.some((b) => x > b.x - 3 && x < b.x + 3 && y > b.y - 3 && y < b.y + 3);
  // Well inside the own starting territory (radius 12) and out of everybody else's.
  const dist = (x, y, b) => Math.hypot(x - b.x, y - b.y);
  const ownLand = (x, y) => dist(x, y, base) <= 9 && others.every((o) => dist(x, y, o) > 14);
  const screen = (x, y) => ({ x: sw / 2 + (x - base.x) * CELL_PX, y: sh / 2 + (y - base.y) * CELL_PX });
  const spots = [];
  for (let y = 0; y < map.height - 1; y++) {
    for (let x = 0; x < map.width - 1; x++) {
      if (!buildable(x, y) || !buildable(x + 1, y) || !buildable(x, y + 1) || !buildable(x + 1, y + 1) || taken(x, y) || !ownLand(x, y)) continue;
      const p = screen(x, y);
      // Clear of the top bar, the build bar and the zoom buttons.
      if (p.x < sw * 0.2 || p.x > sw * 0.75 || p.y < sh * 0.35 || p.y > sh * 0.6) continue;
      spots.push({ ...p, d: Math.hypot(p.x - sw / 2, p.y - sh / 2) });
    }
  }
  spots.sort((a, b) => a.d - b.d);
  return spots[0];
}

/** Runs builds one after another, so two devices never pick the same free spot. */
let buildTurn = Promise.resolve();
function inTurn(fn) {
  const result = buildTurn.then(fn);
  buildTurn = result.catch(() => {});
  return result;
}

/** The map's zoom, as the scene notes it on the canvas. */
const zoom = (page) => page.$eval('#stage canvas', (c) => Number(c.dataset.zoom ?? 0.75));

/** Waits until the zoom differs from the given one. */
async function zoomed(page, before) {
  return page
    .waitForFunction((z) => Number(document.querySelector('#stage canvas').dataset.zoom ?? 0.75) !== z, before, { timeout: 3000 })
    .then(() => true, () => false);
}

async function inView(page, selector) {
  const box = await page.locator(selector).boundingBox();
  const { width, height } = page.viewportSize();
  return !!box && box.y >= 0 && box.x >= 0 && box.y + box.height <= height + 0.5 && box.x + box.width <= width + 0.5;
}

/** A two-finger spread in the middle of the screen, as Safari delivers it (pointer events). */
function pinch(page) {
  return page.evaluate(() => {
    const c = document.querySelector('#stage canvas');
    c.setPointerCapture = () => {};
    const cx = innerWidth / 2;
    const cy = innerHeight / 2;
    const ev = (type, id, x) =>
      c.dispatchEvent(new PointerEvent(type, { pointerId: id, pointerType: 'touch', clientX: x, clientY: cy, bubbles: true, isPrimary: id === 101 }));
    ev('pointerdown', 101, cx - 20);
    ev('pointerdown', 102, cx + 20);
    for (let i = 1; i <= 10; i++) {
      ev('pointermove', 101, cx - 20 - i * 8);
      ev('pointermove', 102, cx + 20 + i * 8);
    }
    ev('pointerup', 101, cx - 100);
    ev('pointerup', 102, cx + 100);
  });
}

async function run(device) {
  const { name } = device;
  const touch = !!device.context.hasTouch;
  const browser = await device.browser.launch();
  const page = await (await browser.newContext(device.context)).newPage();
  page.on('pageerror', (e) => check(name, `no page error (${e.message})`, false));
  const shot = (step) => page.screenshot({ path: `${SHOTS}/${name}-${step}.png` });
  const tap = (p) => (touch ? page.touchscreen.tap(p.x, p.y) : page.mouse.click(p.x, p.y));

  try {
    await page.goto(BASE);
    await page.waitForSelector('#main:not([hidden])');
    check(name, 'main menu shows the version', /^Version \d+\.\d+\.\d+(-dev(\.\d+)?)?$/.test((await page.locator('#main .version').textContent()) ?? ''));
    await shot('1-main');

    if (device.newGame) {
      await page.click('#main-new');
      await page.waitForSelector('#newgame:not([hidden])');
      await page.fill('#seed', SEED);
      await page.waitForFunction(() => document.querySelector('#preview').width > 0);
      await shot('2-new-game');
      check(name, 'Start game is on screen without scrolling', await inView(page, '#newgame-form button[type=submit]'));
      if (touch) {
        const width = await page.$eval('#preview', (c) => c.width);
        check(name, 'map preview fills its frame on the phone', width === 128);
      }
      await page.click('#newgame-form button[type=submit]');
    } else {
      // Another device joins the game the first one started, from the list of running games.
      await page.click('#game-list [data-game]');
    }

    await page.waitForSelector('#login:not([hidden])');
    await page.fill('#name', name.slice(0, 16));
    await page.locator('#colors button:not(:disabled)').first().click();
    await page.click('#login-form button[type=submit]');
    await page.waitForSelector('#buildbar:not([hidden]) .build-tab');

    // The main base first: the game suggests a spot with forest and mountains and centres on it.
    await inTurn(async () => {
      const before = await buildingCount(page);
      // Wait until the suggestion is valid (another device may just have taken the first one).
      const ready = await page
        .waitForFunction(() => {
          const bar = document.getElementById('confirm');
          const build = document.getElementById('confirm-build');
          return !bar.hidden && !build.disabled && /Main base/.test(document.getElementById('confirm-text').textContent ?? '');
        }, undefined, { timeout: 8000 })
        .then(() => true, () => false);
      check(name, 'main base suggested with its area', ready);
      await shot('2b-main-base');
      await page.click('#confirm-build');
      check(name, 'main base built', await waitForBuildings(page, before + 1));
      if (await page.locator('#placing').isVisible()) await page.click('#placing-stop');
    });
    await shot('3-game');

    // Build bar: a tab per category, all on screen at the same height.
    const heights = await page.$$eval('#buildbar .build-tab', (tabs) => tabs.map((t) => Math.round(t.getBoundingClientRect().height)));
    check(name, `build tabs share one height (${[...new Set(heights)].join(', ')} px)`, heights.length === 6 && new Set(heights).size === 1);
    check(name, 'build bar on screen without scrolling', await page.$eval('#buildbar', (b) => b.scrollWidth <= b.clientWidth + 1) && (await inView(page, '#buildbar')));

    // The hammer button folds the bar down to itself and opens it again.
    const barWidth = (await page.locator('#buildbar').boundingBox())?.width ?? 0;
    await page.click('#buildbar .build-toggle');
    const folded = (await page.locator('#buildbar').boundingBox())?.width ?? 0;
    check(name, `build bar folds to its button (${Math.round(folded)} px)`, (await page.locator('#buildbar .build-tab').first().isHidden()) && folded < 80 && folded < barWidth);
    await shot('3a-bar-folded');
    await page.click('#buildbar .build-toggle');
    check(name, 'build bar opens again', await page.locator('#buildbar .build-tab').first().isVisible());

    // Build menu: a category opens its buildings with what they make and need.
    await page.click('#buildbar [data-cat="raw"]');
    await page.waitForSelector('#buildmenu:not([hidden]) .card-btn');
    check(name, 'build menu opens on screen', await inView(page, '#buildmenu'));
    const rawCards = (await page.locator('#buildmenu .card-btn').allTextContents()).join(' ');
    check(name, 'build menu shows woodcutter and quarry', /Woodcutter/.test(rawCards) && /Quarry/.test(rawCards));
    check(name, 'quarry says it needs mountains', ((await page.textContent('#buildmenu [data-type="quarry"] .needs')) ?? '').includes('mountains'));
    if (!touch) {
      await page.hover('#buildmenu [data-type="woodcutter"]');
      check(name, 'hovering a card shows its chain', ((await page.textContent('#buildmenu .build-info h4')) ?? '') === 'Woodcutter');
    }
    await shot('3b-build-menu');
    await page.click('#buildbar [data-cat="raw"]');
    check(name, 'the same tab closes the menu', await page.locator('#buildmenu').isHidden());
    if (!touch) {
      // Number keys like in Anno: 2 opens the second category, 1 picks its first building.
      await page.keyboard.press('2');
      check(name, 'key 2 opens Food', ((await page.textContent('#buildmenu .build-title').catch(() => '')) ?? '') === 'Food');
      await page.keyboard.press('1');
      check(name, 'then key 1 places a fishery', /Fishery/.test((await page.textContent('#placing').catch(() => '')) ?? ''));
      await page.click('#placing-stop');
      await page.waitForSelector('#placing', { state: 'hidden' });
    }

    // Place a woodcutter.
    const spot = await inTurn(async () => {
      const before = await buildingCount(page);
      const spot = await freeSpot(page, name);
      check(name, 'a free spot near the middle', !!spot);
      await page.click('#buildbar [data-cat="raw"]');
      await page.click('#buildmenu [data-type="woodcutter"]');
      check(name, 'picking closes the menu and shows what is placed', (await page.locator('#buildmenu').isHidden()) && (await page.locator('#placing').isVisible()));
      await tap(spot);
      if (touch) {
        await page.waitForSelector('#confirm:not([hidden])', { timeout: 3000 }).catch(() => {});
        check(name, 'first tap shows the spot instead of building', (await buildingCount(page)) === before);
        check(name, 'confirm bar offers to build here', (await page.textContent('#confirm-text'))?.includes('here?') ?? false);
        await shot('4-confirm');
        // Portrait: second tap on the spot; landscape: the Build button.
        if (name === 'iphone') await tap(spot);
        else await page.click('#confirm-build');
      } else {
        check(name, 'no confirm bar with a mouse', await page.locator('#confirm').isHidden());
      }
      check(name, 'woodcutter built', await waitForBuildings(page, before + 1));
      return spot;
    });
    check(name, 'confirm bar gone after building', await page.locator('#confirm').isHidden());

    // Stop placing with the pill's ✕, open the building's panel (it shows once the state has it).
    check(name, 'placing pill on screen', await inView(page, '#placing'));
    await page.click('#placing-stop');
    await page.waitForSelector('#placing', { state: 'hidden' });
    await tap(spot);
    await page.waitForSelector('#panel:not([hidden])', { timeout: 3000 }).catch(() => {});
    check(name, 'panel opens and is fully on screen', (await page.locator('#panel').isVisible()) && (await inView(page, '#panel')));
    const keyHints = await page.locator('#panel .key-hint').count();
    if (keyHints) check(name, touch ? 'no keyboard hints on touch' : 'keyboard hints with a keyboard', (await page.locator('#panel .key-hint').first().isVisible()) === !touch);
    await shot('5-panel');

    // Encyclopedia: the panel's ? opens the building's page over the game.
    await page.click('#panel .help-link');
    await page.waitForSelector('#help:not([hidden])');
    const help = page.frameLocator('#help-frame');
    await help.locator('h1').waitFor({ timeout: 5000 }).catch(() => {});
    check(name, 'panel ? opens the woodcutter in the encyclopedia', ((await help.locator('h1').textContent().catch(() => '')) ?? '') === 'Woodcutter');
    check(name, 'encyclopedia fits the screen', (await inView(page, '#help-close')) && (await inView(page, '.help-card')));
    check(name, 'encyclopedia page has no sideways scrolling', await help.locator('html').evaluate((h) => h.scrollWidth <= innerWidth));
    await shot('5b-encyclopedia');
    await page.click('#help-close');
    await page.waitForSelector('#help', { state: 'hidden' });

    // Zoom: buttons, and pinch on touch.
    await page.keyboard.press('Escape');
    await page.waitForSelector('#panel', { state: 'hidden' });
    check(name, 'zoom buttons on screen', (await page.locator('#zoom').isVisible()) && (await inView(page, '#zoom')));
    let before = await zoom(page);
    await page.click('#zoom [data-zoom="in"]');
    check(name, 'zoom button zooms', await zoomed(page, before));
    if (touch) {
      before = await zoom(page);
      await pinch(page);
      check(name, 'pinch zooms', await zoomed(page, before));
    }
    await shot('6-zoomed');

    // Statistics: own economy, the other players' from their chips.
    await page.click('#stats-btn');
    await page.waitForSelector('#stats:not([hidden]) .flows');
    check(name, 'statistics list every resource', (await page.locator('#stats .flows tbody tr').count()) === 5);
    // Wood starts full, so after its first unit the woodcutter waits for storage. With forest in
    // reach it makes 6 wood/min, without (a spot next to the main base may have none) 2.
    const woodMade = (await page.textContent('#stats .flows tbody tr:first-child td:nth-child(3)'))?.trim();
    const waiting = (await page.textContent('#stats .stats-status'))?.includes('waiting for storage');
    check(name, `statistics count the woodcutter (${woodMade} wood/min${waiting ? ', waiting for storage' : ''})`, woodMade === '6' || woodMade === '2' || !!waiting);
    const chips = await page.locator('#stats-players .chip').count();
    if (chips > 1) {
      await page.locator('#stats-players .chip:not(.active)').first().click();
      check(name, 'another player\'s statistics', (await page.locator('#stats-players .chip.active').textContent())?.includes('(you)') === false);
    }
    check(name, 'statistics fit the screen width', await page.$eval('#stats .card', (c) => c.scrollWidth <= c.clientWidth + 1));
    await shot('7-stats');
    await page.locator('#stats-close').scrollIntoViewIfNeeded();
    await page.click('#stats-close');
    await page.waitForSelector('#stats', { state: 'hidden' });

    // Menu: the controls of this device, and the way back.
    await page.click('#menu-btn');
    await page.waitForSelector('#menu:not([hidden])');
    check(name, touch ? 'menu shows touch controls' : 'menu shows keyboard controls', await page.locator(touch ? 'dl.for-touch' : 'dl.for-keys').isVisible());
    check(name, 'menu hides the other controls', await page.locator(touch ? 'dl.for-keys' : 'dl.for-touch').isHidden());
    check(name, 'menu shows the version', /^Version \d+\.\d+\.\d+(-dev(\.\d+)?)?$/.test((await page.locator('#menu .version').textContent()) ?? ''));
    // The menu opens the encyclopedia, at the page that was open last.
    await page.locator('#menu-help').scrollIntoViewIfNeeded();
    await page.click('#menu-help');
    await page.waitForSelector('#help:not([hidden])');
    check(name, 'menu opens the encyclopedia where it was left', ((await help.locator('h1').textContent().catch(() => '')) ?? '') === 'Woodcutter');
    await page.click('#help-close');
    await page.waitForSelector('#help', { state: 'hidden' });
    check(name, 'closing the encyclopedia returns to the menu', await page.locator('#menu').isVisible());
    await page.locator('#menu-close').scrollIntoViewIfNeeded();
    check(name, 'Back to the game reachable', await page.locator('#menu-close').isVisible());
    await shot('8-menu');
    // Nerd mode: switched on in the menu, shows its numbers next to the game.
    await page.locator('#menu-nerd').scrollIntoViewIfNeeded();
    await page.click('#menu-nerd');
    await page.click('#menu-close');
    await page.waitForSelector('#nerd:not([hidden]) .nerd-flows', { timeout: 5000 }).catch(() => {});
    check(name, 'nerd mode shows the economy', (await page.locator('#nerd .nerd-flows tbody tr').count()) > 0);
    check(name, 'nerd mode starts on screen', await inView(page, '#nerd'));
    await shot('9-nerd');
    if (touch) {
      await page.click('#menu-btn');
      await page.locator('#menu-nerd').scrollIntoViewIfNeeded();
      await page.click('#menu-nerd');
      await page.locator('#menu-close').scrollIntoViewIfNeeded();
      await page.click('#menu-close');
    } else await page.keyboard.press('n');
    check(name, 'nerd mode switches off again', await page.locator('#nerd').isHidden());

    check(name, 'no sideways scrolling', !(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth)));
  } catch (e) {
    check(name, `runs through (${e.message.split('\n')[0]})`, false);
    await shot('error').catch(() => {});
  } finally {
    await browser.close();
  }
}

mkdirSync(SHOTS, { recursive: true });
const started = Date.now();
for (const device of DEVICES) await run(device);
console.log(`(${((Date.now() - started) / 1000).toFixed(1)} s)`);
console.log(failures.length ? `\n${failures.length} failed:\n${failures.join('\n')}` : '\nall passed');
process.exit(failures.length ? 1 : 0);
