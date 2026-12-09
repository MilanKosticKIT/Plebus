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
 * Milestone → [earliest, latest] game minute, about ±25 % around the values of 2026-12-08
 * (1.2: flat upgrades, building cap, territory with main base, forest regrowth 60 s), seeds
 * 1–3: residents50 18.3, residents100 50, residents500 104.5–113.3, library1 28, library2 41.2,
 * library3 69.2–69.8, library5 115.8–118.8, level4 87.3–88.8, firstWorkshop 36.3,
 * tradePost 65.9–67.
 */
export const TARGETS: Record<string, [number, number]> = {
  residents50: [14, 23],
  residents100: [38, 63],
  residents500: [80, 140],
  library1: [21, 35],
  library2: [31, 52],
  library3: [52, 87],
  library5: [88, 148],
  level4: [66, 120], // 1.3: the needs slow the wood chain, back to 110 with #36
  firstWorkshop: [27, 46],
  tradePost: [50, 130], // 1.3: wood goes to the needs first, back to 84 with #36
};

/** Upper limits for the bottlenecks, in minutes summed over buildings. */
export const LIMITS = {
  hungryHouses: 5,
  starvedWorkshops: 60, // 1.3: needs workshops share the wood chain, see #36
  unpaidBuildings: 25,
};
