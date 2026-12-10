import { describe, expect, it } from 'vitest';
import { calm, contours, inside, signedArea, smooth } from '../src/outline.ts';

const W = 10;
const set = (...cells: [number, number][]) => new Set(cells.map(([x, y]) => y * W + x));

describe('territory outline', () => {
  it('outlines a block as one clockwise loop of its four corners', () => {
    const loops = contours(set([1, 1], [2, 1], [1, 2], [2, 2]), W);
    expect(loops).toHaveLength(1);
    expect(loops[0]).toHaveLength(4);
    expect(signedArea(loops[0]!)).toBe(2 * 4);
  });

  it('keeps an inner hole as a second loop running the other way', () => {
    const ring = set([0, 0], [1, 0], [2, 0], [0, 1], [2, 1], [0, 2], [1, 2], [2, 2]);
    const loops = contours(ring, W);
    expect(loops).toHaveLength(2);
    const areas = loops.map(signedArea).sort((a, b) => a - b);
    expect(areas).toEqual([-2, 18]);
  });

  it('keeps cells that only touch at a corner apart', () => {
    const loops = contours(set([0, 0], [1, 1]), W);
    expect(loops).toHaveLength(2);
    for (const loop of loops) expect(loop).toHaveLength(4);
  });

  it('merges a staircase into its turning corners and rounds them', () => {
    const stairs = set([0, 0], [0, 1], [1, 1], [0, 2], [1, 2], [2, 2]);
    const [loop] = contours(stairs, W);
    expect(loop).toHaveLength(8);
    const round = smooth(loop!, 3);
    expect(round).toHaveLength(8 * 8);
    // Still the same shape: the middle of the stairs lies inside, a cell beside it outside.
    expect(inside([0.5, 1.5], round)).toBe(true);
    expect(inside([2.5, 0.5], round)).toBe(false);
  });

  it('irons a diagonal staircase into a nearly straight line', () => {
    // A triangle of cells: its long side is a staircase of 1-cell steps.
    const cells: [number, number][] = [];
    for (let y = 0; y < 8; y++) for (let x = 0; x <= y; x++) cells.push([x, y]);
    const [loop] = contours(set(...cells), W);
    const line = calm(loop!);
    // Points on the stairs side lie close to the diagonal x = y + 0.5 once calmed.
    const onStairs = line.filter(([x, y]) => x > 1 && y > 1 && y < 7 && x - y > 0);
    expect(onStairs.length).toBeGreaterThan(5);
    for (const [x, y] of onStairs) expect(Math.abs(x - y - 0.5)).toBeLessThan(0.2);
    expect(inside([1, 4], line)).toBe(true);
  });
});
