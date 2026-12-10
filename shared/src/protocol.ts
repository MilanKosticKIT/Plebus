import type { AutoSell, Building, BuildingType, ForestCell, GameSettings, Player, Resource, Speed, TechId, Terrain, TradeRoute, Winner } from './types.ts';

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
  | { t: 'research'; tech: TechId }
  /** Buy from (amount > 0) or sell to (amount < 0) the trader at the own harbor. */
  | { t: 'trade'; resource: Resource; amount: number }
  | { t: 'autoSell'; rules: AutoSell[] }
  | { t: 'setRoute'; route: TradeRoute }
  /** Stock of a good kept back from workshops, reforesting and auto-sell; 0 removes it. */
  | { t: 'setReserve'; resource: Resource; amount: number }
  | { t: 'priority'; id: number }
  | { t: 'fullCut'; id: number }
  | { t: 'autoPlant'; id: number }
  /** The woodcutter `id` plants trees on the cell (x, y). */
  | { t: 'reforest'; id: number; x: number; y: number }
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
      /** Time since the last upkeep payment (nerd mode shows when the next is due). */
      upkeepMs?: number;
    }
  | { t: 'saves'; saves: SaveInfo[] }
  | { t: 'saved'; name: string }
  | { t: 'welcome'; token: string; playerId: string }
  /** The resume token is unknown, e.g. because another game was started. */
  | { t: 'forgotten' }
  | { t: 'error'; message: string };

export const TERRAIN_CODES: Record<Terrain, string> = { grass: 'g', forest: 'f', shallow: 's', ocean: 'o', mountain: 'm' };
