// Every event the Swift side sends into the core.
//
// Button ids (the `id` of a `{ e: 'button' }` event; every Button.action carries its own):
//
//   main.continue · main.new · main.load · main.help · game.open:<gameId>
//   newgame.set:<key>:<value> · newgame.random · newgame.back · newgame.start
//   load.open:<saveId> · load.back
//   login.color:<#rrggbb> · login.continue:<token> · login.join · login.back
//   top.group:<groupId> · top.player:<playerId> · top.me · top.pause · top.speed:<1|2|5>
//   top.news · top.stats · top.menu
//   build.toggle · build.tab:<categoryId> · build.pick:<type> · placing.stop
//   confirm.build · confirm.cancel · zoom.home · pause.resume
//   panel.<upgrade|upgradeFree|toggle|demolish|research|market|priority|fullCut|autoPlant|digDeeper|plant|reserves|help>
//   research.pick:<tech> · research.go · research.upgrade · research.close
//   market.route:<route> · market.trade:<resource>:<amount> · market.auto:<resource> · market.up:<resource> · market.close
//   market.village:<resource>:<amount>
//   news.show:<x>,<y> · news.quest:<questAccept|questDecline|questDeliver>:<id> · news.mute:<kind> · news.close
//   stats.player:<playerId> · stats.close
//   menu.save · menu.help · menu.nerd · menu.fps:<30|60|120> · menu.renderer:<2d|3d> · menu.load · menu.main · menu.end · menu.close
//   help.close · victory.close
export type InputField = 'name' | 'seed' | 'saveName' | 'reserve' | 'autoSellKeep' | 'autoSellMax';

export type CoreEvent =
  /**
   * A tap on the map: the cell under the finger (while placing: the footprint's top-left).
   * `pointer`: a mouse/trackpad click, which builds at once like the browser's mouse click
   * (a finger first shows the spot).
   */
  | { e: 'tapCell'; x: number; y: number; pointer?: boolean }
  /** The mouse/trackpad pointer moved onto a cell (main.ts onHover): tip, ghost, area preview. */
  | { e: 'hoverCell'; x: number; y: number }
  /** The pointer left the map (scene.ts pointerleave). */
  | { e: 'hoverEnd' }
  /**
   * A key of a hardware keyboard, named like the browser's `KeyboardEvent.key` ('r', 'R',
   * 'Escape', ' ', 'Delete', '1', '+' …). Swift sends it only while no text field has focus.
   */
  | { e: 'key'; key: string; shift?: boolean; meta?: boolean }
  /** A hardware keyboard connected or went away: shows or hides the keyboard hints. */
  | { e: 'keyboard'; present: boolean }
  /** Long press: the browser's hover tooltip for this cell. */
  | { e: 'pressCell'; x: number; y: number }
  /** The finger of a long press lifted. */
  | { e: 'pressEnd' }
  /** ✕ / back gesture: like a right click or Esc on the map. */
  | { e: 'cancel' }
  | { e: 'button'; id: string }
  /**
   * A text field changed. `commit` is true when the browser would fire `change` (field left,
   * return pressed): reserves and auto-sell only send then.
   */
  | { e: 'input'; field: InputField; value: string; key?: string; commit?: boolean }
  /**
   * Once a second from the map: render numbers for nerd mode. `parts`: average ms per measured
   * part over the last 2 s (#103), e.g. { 'core.server': 0.8, 'map.buildings': 1.2 }.
   */
  | { e: 'nerdClient'; fps: number; frameMs: number; nodes: number; jsMs: number; drawCalls?: number; parts?: Record<string, number> }
  /** About 4× a second: expires toasts and the demolish arming. */
  | { e: 'tick' }
  /** A right click on the map (#98, Auftrag 37): main.ts onCancel, not the Esc cascade. */
  | { e: 'rightClick' }
  /** The connection's next try is in `inMs` (#102): the offline banner counts down. */
  | { e: 'reconnect'; inMs: number }
  /** The system is short of memory and the app dropped cached art (#102): nerd mode counts it. */
  | { e: 'memoryWarning' };

export const button = (id: string): CoreEvent => ({ e: 'button', id });
