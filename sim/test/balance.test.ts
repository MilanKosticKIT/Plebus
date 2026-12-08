// Balance check: the simulator bot plays a short game per seed and its milestones must stay
// within the target ranges (sim/targets.ts). npm run test:balance; CI runs it in MRs into main
// (job balance-check) and every night with a new develop commit (balance-nightly).
import { describe, expect, it } from 'vitest';
import { simulate } from '../simulate.ts';
import { CHECK, LIMITS, TARGETS } from '../targets.ts';

describe.each(CHECK.seeds)(`balance, ${CHECK.mapType} ${CHECK.start}, seed %i`, (seed) => {
  const result = simulate({ seed, mapType: CHECK.mapType, start: CHECK.start, minutes: CHECK.minutes });

  it.each(Object.entries(TARGETS))('%s within its range', (milestone, [earliest, latest]) => {
    const minute = result.milestones[milestone];
    expect(minute, `${milestone} not reached within ${CHECK.minutes} minutes`).not.toBeNull();
    expect(minute!, `${milestone} at minute ${minute}`).toBeGreaterThanOrEqual(earliest);
    expect(minute!, `${milestone} at minute ${minute}`).toBeLessThanOrEqual(latest);
  });

  it('keeps houses fed, workshops supplied and upkeep paid', () => {
    expect(result.bottlenecks.hungryHouses).toBeLessThanOrEqual(LIMITS.hungryHouses);
    expect(result.bottlenecks.starvedWorkshops).toBeLessThanOrEqual(LIMITS.starvedWorkshops);
    expect(result.bottlenecks.unpaidBuildings).toBeLessThanOrEqual(LIMITS.unpaidBuildings);
  });
});

describe('simulator', () => {
  it('plays the same game for the same seed', () => {
    const a = simulate({ seed: 7, mapType: 'coast', start: 'middle', minutes: 20 });
    const b = simulate({ seed: 7, mapType: 'coast', start: 'middle', minutes: 20 });
    expect(a.actions).toEqual(b.actions);
    expect(a.final).toEqual(b.final);
  });
});
