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
  minutes: 150,
};

/**
 * Milestone → [earliest, latest] game minute, about ±25 % around the values of 2026-12-20
 * (#113: wood instead of stone for the first buildings, faster food, experience before an
 * upgrade, researched buildings one level lower, residents for every library level), seeds
 * 1–3: residents50 12.3, residents100 33.3, residents500 103.9–107.3, library1 16.8,
 * library2 40.1–41.6, library3 65.3–67.9, library5 109.2–112.3, level4 75.3–81.3,
 * firstWorkshop 25, tradePost 26.3.
 */
export const TARGETS: Record<string, [number, number]> = {
  residents50: [9, 16],
  residents100: [25, 42],
  residents500: [80, 135],
  library1: [13, 21],
  library2: [30, 52],
  library3: [49, 85],
  library5: [82, 140],
  level4: [56, 101],
  firstWorkshop: [19, 32],
  tradePost: [20, 33],
};

/** Upper limits for the bottlenecks, in minutes summed over buildings. */
export const LIMITS = {
  hungryHouses: 5,
  // 1.3: needs workshops share the wood chain (#36); #113: workshops stay one level lower, seed 1 reaches 151.
  starvedWorkshops: 190,
  unpaidBuildings: 25,
};
