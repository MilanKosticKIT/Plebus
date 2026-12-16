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
//   menu.save · menu.help · menu.nerd · menu.fps:<30|60|120> · menu.load · menu.main · menu.end · menu.close
//   help.close · victory.close
export type InputField = 'name' | 'seed' | 'saveName' | 'reserve' | 'autoSellKeep' | 'autoSellMax';

export type CoreEvent =
  /** A tap on the map: the cell under the finger (while placing: the footprint's top-left). */
  | { e: 'tapCell'; x: number; y: number }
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
  /** Once a second from the map: render numbers for nerd mode. */
  | { e: 'nerdClient'; fps: number; frameMs: number; nodes: number; jsMs: number; drawCalls?: number }
  /** About 4× a second: expires toasts and the demolish arming. */
  | { e: 'tick' };

export const button = (id: string): CoreEvent => ({ e: 'button', id });
