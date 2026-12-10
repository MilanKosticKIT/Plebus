import { describe, expect, it } from 'vitest';
import { TECHS, type TechId } from '../../shared/src/index.ts';
import { TECH_GROUPS } from '../src/tech-groups.ts';

describe('research book sections (#47)', () => {
  it('lists every research exactly once', () => {
    const listed = TECH_GROUPS.flatMap((g) => g.techs);
    expect([...listed].sort()).toEqual((Object.keys(TECHS) as TechId[]).sort());
  });

  it('has the need buildings, a research after the one it requires', () => {
    const needs = TECH_GROUPS.find((g) => g.title === 'Needs')!.techs;
    for (const t of ['orchard', 'market', 'chapel', 'sheepfarm', 'weavery', 'joinery', 'bookbindery'] as TechId[]) expect(needs).toContain(t);
    expect(needs.indexOf('weavery')).toBeGreaterThan(needs.indexOf('sheepfarm'));
  });
});
