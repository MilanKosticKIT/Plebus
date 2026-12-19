import type { AutoSell, Building, BuildingType, ForestCell, GameSettings, NewsKind, NewsTopic, Player, Village, Resource, Speed, TechId, Terrain, TradeRoute, Winner } from './types.ts';

/** What the load list shows about a saved game. */
export interface SaveInfo {
  id: string;
  name: string;
  /** ISO date and time. */
  savedAt: string;
  settings: GameSettings;
  players: { name: string; color: string }[];
  /** Game time in milliseconds. */
  time: number;
}

/** What the list of running games shows about one of them. */
export interface GameInfo {
  id: string;
  settings: GameSettings;
  players: { name: string; color: string }[];
  /** Game time in milliseconds. */
  time: number;
  /** Someone paused it (#49). */
  paused?: boolean;
}

/** A running game as the admin view sees it (#50, GET /api/admin/games). */
export interface AdminGame {
  id: string;
  settings: GameSettings;
  /** Game time in milliseconds. */
  time: number;
  speed: Speed;
  /** Who paused it: a player's name, `admin`, or null while it runs. */
  pausedBy: string | null;
  /** The player who may pause (player 1, or the next one online). */
  host: string | null;
  winner: string | null;
  players: { id: string; name: string; color: string; online: boolean; kicked: boolean; residents: number; money: number; buildings: number }[];
  /** Connections looking at the game without playing in it. */
  viewers: number;
}

/** Messages from a browser to the server. */
export type ClientMessage =
  | { t: 'join'; name: string; color: string }
  | { t: 'resume'; token: string }
  | { t: 'build'; type: BuildingType; x: number; y: number }
  /** `free`: the village's master builder does it (#24). */
  | { t: 'upgrade'; id: number; free?: boolean }
  /** Buy from (amount > 0) or sell to (amount < 0) the NPC village's trader at the own trade post (#24). */
  | { t: 'villageTrade'; resource: Resource; amount: number }
  /** Quests of the village (#25): take an offer, turn it down, deliver from the store. */
  | { t: 'questAccept' | 'questDecline' | 'questDeliver'; id: number }
  | { t: 'toggle'; id: number }
  | { t: 'demolish'; id: number }
  | { t: 'setSpeed'; speed: Speed }
  /** Pauses or resumes the game; only its host may (player 1, or the next one online; #49). */
  | { t: 'pauseGame'; paused: boolean }
  | { t: 'research'; tech: TechId }
  /** Buy from (amount > 0) or sell to (amount < 0) the trader at the own harbor market or caravan post. */
  | { t: 'trade'; resource: Resource; amount: number; route?: TradeRoute }
  | { t: 'autoSell'; rules: AutoSell[] }
  /** Stock of a good kept back from workshops, reforesting and auto-sell; 0 removes it. */
  | { t: 'setReserve'; resource: Resource; amount: number }
  | { t: 'priority'; id: number }
  | { t: 'fullCut'; id: number }
  | { t: 'autoPlant'; id: number }
  /** The news center (#22): seen up to this id, and a kind of news switched off or on. */
  | { t: 'newsRead'; upTo: number }
  | { t: 'newsMute'; kind: NewsKind; muted: boolean }
  /** #109: a topic received again (from now on) or not; messages deleted for good. */
  | { t: 'newsReceive'; topic: NewsTopic; on: boolean }
  | { t: 'newsDelete'; ids: number[] }
  /** The iron mine `id` digs an empty ore vein next to it deeper (deep mining, #61). */
  | { t: 'digDeeper'; id: number }
  /** The woodcutter `id` plants trees on the cell (x, y). */
  | { t: 'reforest'; id: number; x: number; y: number }
  /** Starts a game next to the running ones; this connection then looks at it. */
  | { t: 'newGame'; settings: GameSettings }
  /** Starts a saved game next to the running ones. */
  | { t: 'loadGame'; id: string }
  | { t: 'saveGame'; name: string }
  /** Ends this connection's game for everyone in it; it is kept as an autosave. */
  | { t: 'closeGame' }
  /** Looks at a running game (map and state follow); join or resume to play in it. */
  | { t: 'watch'; id: string }
  /** Back to the main menu; the game runs on. */
  | { t: 'leaveGame' }
  | { t: 'listGames' }
  | { t: 'listSaves' };

/** Messages from the server to a browser. */
export type ServerMessage =
  /**
   * The map of the game this connection looks at; sent when it starts looking at one.
   * gameId differs per game. tiles has one character per cell (see TERRAIN_CODES).
   */
  | { t: 'map'; gameId: string; settings: GameSettings; width: number; height: number; tiles: string; village?: Village | null }
  /** This connection looks at no game: it left, or (`closed`) someone ended the game. */
  | { t: 'noGame'; reason?: 'closed' }
  /** The running games; sent on connect and whenever a game starts, ends or gets a player. */
  | { t: 'games'; games: GameInfo[] }
  | {
      t: 'state';
      time: number;
      speed: Speed;
      players: Player[];
      buildings: Building[];
      winner: Winner | null;
      forest: Record<number, ForestCell>;
      /** Ore veins: cell → iron left (#31). */
      ore?: Record<number, number>;
      /** How often each vein was dug deeper (#61). */
      oreDigs?: Record<number, number>;
      /** Time since the last upkeep payment (nerd mode shows when the next is due). */
      upkeepMs?: number;
      /** Who paused the game: a player id, or `admin` (#49). */
      pausedBy?: string;
      /** The player who may pause and resume: player 1, or the first one online after them. */
      host?: string;
    }
  | { t: 'saves'; saves: SaveInfo[] }
  | { t: 'saved'; name: string }
  | { t: 'welcome'; token: string; playerId: string }
  /** The resume token is unknown, e.g. because its game was ended. */
  | { t: 'forgotten' }
  | { t: 'error'; message: string };

export const TERRAIN_CODES: Record<Terrain, string> = { grass: 'g', forest: 'f', shallow: 's', ocean: 'o', mountain: 'm' };
