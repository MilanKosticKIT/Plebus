import type { Building, BuildingType, GameSettings, Player, Speed, Terrain, Winner } from './types.ts';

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

/** Messages from a browser to the server. */
export type ClientMessage =
  | { t: 'join'; name: string; color: string }
  | { t: 'resume'; token: string }
  | { t: 'build'; type: BuildingType; x: number; y: number }
  | { t: 'upgrade'; id: number }
  | { t: 'toggle'; id: number }
  | { t: 'demolish'; id: number }
  | { t: 'setSpeed'; speed: Speed }
  /** Replaces the running game for everyone (the running game is autosaved first). */
  | { t: 'newGame'; settings: GameSettings }
  | { t: 'loadGame'; id: string }
  | { t: 'saveGame'; name: string }
  /** Ends the running game for everyone; it is kept as the autosave. */
  | { t: 'closeGame' }
  | { t: 'listSaves' };

/** Messages from the server to a browser. */
export type ServerMessage =
  /**
   * The running game's map; sent on connect and whenever a game is started or loaded.
   * gameId changes with every started or loaded game. tiles has one character per cell (see TERRAIN_CODES).
   */
  | { t: 'map'; gameId: string; settings: GameSettings; width: number; height: number; tiles: string }
  /** No game is running yet. */
  | { t: 'noGame' }
  | { t: 'state'; time: number; speed: Speed; players: Player[]; buildings: Building[]; winner: Winner | null }
  | { t: 'saves'; saves: SaveInfo[] }
  | { t: 'saved'; name: string }
  | { t: 'welcome'; token: string; playerId: string }
  /** The resume token is unknown, e.g. because another game was started. */
  | { t: 'forgotten' }
  | { t: 'error'; message: string };

export const TERRAIN_CODES: Record<Terrain, string> = { grass: 'g', forest: 'f', shallow: 's', ocean: 'o', mountain: 'm' };
