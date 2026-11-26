import type { Building, BuildingType, Player, Terrain } from './types.ts';

/** Messages from a browser to the server. */
export type ClientMessage =
  | { t: 'join'; name: string; color: string }
  | { t: 'resume'; token: string }
  | { t: 'build'; type: BuildingType; x: number; y: number }
  | { t: 'upgrade'; id: number }
  | { t: 'toggle'; id: number }
  | { t: 'demolish'; id: number };

/** Messages from the server to a browser. */
export type ServerMessage =
  /** Sent once per connection; tiles has one character per cell (see TERRAIN_CODES). */
  | { t: 'map'; width: number; height: number; tiles: string }
  | { t: 'state'; time: number; players: Player[]; buildings: Building[] }
  | { t: 'welcome'; token: string; playerId: string }
  /** The resume token is unknown, e.g. because the world was reset. */
  | { t: 'forgotten' }
  | { t: 'error'; message: string };

export const TERRAIN_CODES: Record<Terrain, string> = { grass: 'g', ocean: 'o', mountain: 'm' };
