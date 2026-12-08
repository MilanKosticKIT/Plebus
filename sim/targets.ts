// Target ranges for the balance check (sim/test) of MRs into main and the nightly run.
// Each milestone must fall within [earliest, latest] game minutes for every seed. The ranges
// are guard rails around the values the bot reached when they were set (2026-11-27, version
// 1.1.0: 5 levels, library from 50 residents, library levels and research cost materials and
// money, upkeep for every building): a change that moves a milestone further than about a
// quarter fails the check. After an intended balancing change, run
//   node sim/cli.ts --seeds 1-3 --maps island --starts little --minutes 120
// and move the ranges on purpose. Milan's own goals (game length, first library, 500
// residents) replace these once decided (#14).
import type { MapType, StartLevel } from '../shared/src/index.ts';

export const CHECK: { seeds: number[]; mapType: MapType; start: StartLevel; minutes: number } = {
  seeds: [1, 2, 3],
  mapType: 'island',
  start: 'little',
  minutes: 120,
};

/**
 * Milestone → [earliest, latest] game minute. Reached when set (seeds 1–3): residents50 18.3,
 * residents100 46.9–47.1, library1 29.5, library2 38.8, library3 67.2–67.9, library5
 * 108.7–109.3, firstWorkshop 36.1, tradePost 64.4.
 */
export const TARGETS: Record<string, [number, number]> = {
  residents50: [14, 23],
  residents100: [35, 59],
  library1: [22, 37],
  library2: [29, 49],
  library3: [51, 85],
  library5: [82, 120],
  firstWorkshop: [27, 46],
  tradePost: [48, 81],
};

/** Upper limits for the bottlenecks, in minutes summed over buildings. */
export const LIMITS = {
  hungryHouses: 5,
  starvedWorkshops: 30,
  unpaidBuildings: 25,
};
