import { describe, expect, it } from 'vitest';
import { PLANTING_MS } from '../../shared/src/index.ts';
import { regrowthStage, regrowthVariant } from '../src/regrowth.ts';

describe('regrowth stages (#58)', () => {
  it('follows a cell from planting to grown forest', () => {
    expect(regrowthStage({ wood: 0, growMs: 0, plantMs: PLANTING_MS }, false)).toBe('planted');
    expect(regrowthStage({ wood: 0, growMs: 0, plantMs: PLANTING_MS / 4 }, false)).toBe('saplings');
    expect(regrowthStage({ wood: 4, growMs: 0 }, false)).toBe('young');
    expect(regrowthStage({ wood: 7, growMs: 0 }, true)).toBe('nearlyGrown');
    // Full: the map's own tree on forest land; planted meadow forest keeps its painted trees.
    expect(regrowthStage({ wood: 8, growMs: 0 }, true)).toBeUndefined();
    expect(regrowthStage({ wood: 8, growMs: 0 }, false)).toBe('nearlyGrown');
  });

  it('shows felled forest thinned, and bare cells as a clear-cut', () => {
    expect(regrowthStage({ wood: 2, growMs: 0 }, true)).toBe('thinned');
    expect(regrowthStage({ wood: 0, growMs: 0 }, true)).toBe('clearCut');
  });

  it('keeps one variant per cell', () => {
    expect(regrowthVariant(1234)).toBe(regrowthVariant(1234));
    expect(new Set([0, 1, 2, 3, 4, 5, 6, 7, 8, 9].map(regrowthVariant)).size).toBeGreaterThan(1);
  });
});
