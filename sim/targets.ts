// Target ranges for the balance check that runs with every merge request (sim/test).
// Each milestone must fall within [earliest, latest] game minutes for every seed. The ranges
// are guard rails around the values the bot reached when they were set (2026-11-27, version
// 1.1.0: 5 levels, library steps): a change that moves a milestone further than about a
// quarter fails the check. After an intended balancing change, run
//   node sim/cli.ts --seeds 1-3 --maps island --starts little --minutes 90
// and move the ranges on purpose. Milan's own goals (game length, first library, 500
// residents) replace these once decided (#14).
import type { MapType, StartLevel } from '../shared/src/index.ts';

export const CHECK: { seeds: number[]; mapType: MapType; start: StartLevel; minutes: number } = {
  seeds: [1, 2, 3],
  mapType: 'island',
  start: 'little',
  minutes: 90,
};

/** Milestone → [earliest, latest] game minute. Reached at 18.3, 40.9, 56.2, 69, 81 … when set. */
export const TARGETS: Record<string, [number, number]> = {
  residents50: [14, 23],
  residents100: [31, 51],
  library1: [42, 70],
  library3: [52, 86],
  library5: [61, 90],
  firstWorkshop: [52, 87],
  tradePost: [64, 90],
};

/** Upper limits for the bottlenecks, in minutes summed over buildings. */
export const LIMITS = {
  hungryHouses: 5,
  starvedWorkshops: 15,
};
