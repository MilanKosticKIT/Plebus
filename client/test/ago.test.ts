import { describe, expect, it } from 'vitest';
import { ago } from '../src/ago.ts';

describe('trade log times (#56)', () => {
  it('says how long ago in game time', () => {
    expect(ago(20_000)).toBe('just now');
    expect(ago(5 * 60_000 + 30_000)).toBe('5 min ago');
    expect(ago(60 * 60_000)).toBe('1 h ago');
    expect(ago(65 * 60_000)).toBe('1 h 5 min ago');
    expect(ago(-1000)).toBe('just now');
  });
});
