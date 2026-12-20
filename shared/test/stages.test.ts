// Checks every stage of the game (library level 0 = none, up to 5) against its own limits
// (#113): what a player may build at that stage must be able to feed what they may house, and
// the residents the next library level asks for must fit into the houses of this stage.
import { describe, expect, it } from 'vitest';
import {
  FOOD_PER_RESIDENT,
  HOUSE_INTERVAL_MS,
  LIBRARY_LEVELS,
  LIBRARY_MAX_LEVEL,
  RECIPES,
  buildingCap,
  houseCapacity,
  levelLimitFor,
  productionMs,
  type ProducerType,
} from '../src/index.ts';

/** Food the allowed food buildings make beyond what all allowed houses eat when full. */
const FOOD_RESERVE = 1.15;
/** The next library level may ask for at most this share of the beds of the stage. */
const LIBRARY_SHARE = 2 / 3;

const STAGES = Array.from({ length: LIBRARY_MAX_LEVEL + 1 }, (_, lib) => lib);

/** Residents when every allowed house stands at the highest allowed level and is full. */
function maxResidents(lib: number): number {
  return buildingCap('house', lib)! * houseCapacity(levelLimitFor('house', lib));
}

/** Units per minute all allowed buildings of a type make at the highest allowed level. */
function maxOutput(type: ProducerType, lib: number): number {
  return (buildingCap(type, lib)! * 60_000 * RECIPES[type].amount) / productionMs(type, levelLimitFor(type, lib));
}

const foodPerMinute = (residents: number) => residents * FOOD_PER_RESIDENT * (60_000 / HOUSE_INTERVAL_MS);

describe('stages', () => {
  it.each(STAGES)('library %i: the allowed food buildings feed all allowed houses with a reserve', (lib) => {
    const need = foodPerMinute(maxResidents(lib));
    const food = maxOutput('fishery', lib) + maxOutput('farm', lib);
    expect(food).toBeGreaterThanOrEqual(need * FOOD_RESERVE);
  });

  it.each(STAGES.filter((lib) => lib < LIBRARY_MAX_LEVEL))('library %i: the residents for the next library level fit into the houses', (lib) => {
    expect(LIBRARY_LEVELS[lib + 1]!.residents).toBeLessThanOrEqual(maxResidents(lib) * LIBRARY_SHARE);
  });

  it('every library level asks for more residents than the one before', () => {
    for (let lib = 2; lib <= LIBRARY_MAX_LEVEL; lib++) expect(LIBRARY_LEVELS[lib]!.residents).toBeGreaterThan(LIBRARY_LEVELS[lib - 1]!.residents);
  });
});
