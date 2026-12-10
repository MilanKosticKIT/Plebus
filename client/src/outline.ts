/**
 * The outline of a set of map cells as closed loops, for drawing territories (#35): the cell
 * edges between inside and outside, chained into loops, straight runs merged, then rounded
 * with Chaikin's corner cutting so the staircase of cells becomes a calm line.
 */

export type Point = [number, number];

/**
 * The boundary of `cells` (indices into a map `width` cells wide) as closed loops of grid
 * corners, in cell units. Outer loops run clockwise on screen (y down), holes the other way.
 * Where two cells only touch at a corner, the loops stay separate.
 */
export function contours(cells: ReadonlySet<number>, width: number): Point[][] {
  const has = (x: number, y: number) => x >= 0 && x < width && y >= 0 && cells.has(y * width + x);
  const stride = width + 1;
  const key = (x: number, y: number) => y * stride + x;
  // Edges leave each corner; every cell side on the border is one edge, clockwise around its cell.
  const out = new Map<number, Point[]>();
  const add = (x1: number, y1: number, x2: number, y2: number) => {
    const k = key(x1, y1);
    const list = out.get(k);
    if (list) list.push([x2, y2]);
    else out.set(k, [[x2, y2]]);
  };
  for (const cell of cells) {
    const x = cell % width;
    const y = Math.floor(cell / width);
    if (!has(x, y - 1)) add(x, y, x + 1, y);
    if (!has(x + 1, y)) add(x + 1, y, x + 1, y + 1);
    if (!has(x, y + 1)) add(x + 1, y + 1, x, y + 1);
    if (!has(x - 1, y)) add(x, y + 1, x, y);
  }
  const loops: Point[][] = [];
  for (const [startKey, firstList] of out) {
    while (firstList.length) {
      const sx = startKey % stride;
      const sy = Math.floor(startKey / stride);
      const loop: Point[] = [[sx, sy]];
      let [px, py] = [sx, sy];
      let next = firstList.pop()!;
      for (let guard = 0; guard < 4 * cells.size + 4; guard++) {
        const [nx, ny] = next;
        if (nx === sx && ny === sy) break;
        loop.push([nx, ny]);
        const dx = nx - px;
        const dy = ny - py;
        const options = out.get(key(nx, ny)) ?? [];
        // At a corner two cells share, turn right (towards the same cell) so loops do not cross.
        const order: Point[] = [[-dy, dx], [dx, dy], [dy, -dx]];
        let chosen = -1;
        for (const [ox, oy] of order) {
          chosen = options.findIndex(([ex, ey]) => ex - nx === ox && ey - ny === oy);
          if (chosen >= 0) break;
        }
        if (chosen < 0) break;
        [px, py] = [nx, ny];
        next = options.splice(chosen, 1)[0]!;
      }
      loops.push(simplify(loop));
    }
  }
  return loops;
}

/** Drops corners on a straight line, keeping only where the loop turns. */
function simplify(loop: Point[]): Point[] {
  const n = loop.length;
  return loop.filter((p, i) => {
    const a = loop[(i - 1 + n) % n]!;
    const b = loop[(i + 1) % n]!;
    return (p[0] - a[0]) * (b[1] - p[1]) !== (p[1] - a[1]) * (b[0] - p[0]);
  });
}

/** Rounds a closed loop by cutting its corners `rounds` times (Chaikin). */
export function smooth(loop: Point[], rounds = 3): Point[] {
  let points = loop;
  for (let r = 0; r < rounds; r++) {
    const next: Point[] = [];
    for (let i = 0; i < points.length; i++) {
      const [ax, ay] = points[i]!;
      const [bx, by] = points[(i + 1) % points.length]!;
      next.push([ax * 0.75 + bx * 0.25, ay * 0.75 + by * 0.25], [ax * 0.25 + bx * 0.75, ay * 0.25 + by * 0.75]);
    }
    points = next;
  }
  return points;
}

/**
 * A calm line along a loop of grid corners: points every `step` cells along it, each then
 * averaged with its neighbours `rounds` times. That irons out the staircase of diagonal edges,
 * which corner cutting alone leaves as a wave, and moves straight edges hardly at all.
 */
export function calm(loop: Point[], step = 0.5, rounds = 8): Point[] {
  let points: Point[] = [];
  for (let i = 0; i < loop.length; i++) {
    const [ax, ay] = loop[i]!;
    const [bx, by] = loop[(i + 1) % loop.length]!;
    const n = Math.max(1, Math.round(Math.hypot(bx - ax, by - ay) / step));
    for (let k = 0; k < n; k++) points.push([ax + ((bx - ax) * k) / n, ay + ((by - ay) * k) / n]);
  }
  // A loop around a single cell or two stays a rounded square instead of shrinking to a dot.
  const passes = Math.min(rounds, Math.floor(points.length / 4));
  for (let r = 0; r < passes; r++) {
    points = points.map(([x, y], i) => {
      const [px, py] = points[(i - 1 + points.length) % points.length]!;
      const [nx, ny] = points[(i + 1) % points.length]!;
      return [x * 0.5 + (px + nx) * 0.25, y * 0.5 + (py + ny) * 0.25];
    });
  }
  return points;
}

/** Twice the signed area; positive for a loop running clockwise on screen (an outer loop). */
export function signedArea(loop: Point[]): number {
  let sum = 0;
  for (let i = 0; i < loop.length; i++) {
    const [ax, ay] = loop[i]!;
    const [bx, by] = loop[(i + 1) % loop.length]!;
    sum += ax * by - bx * ay;
  }
  return sum;
}

/** Whether the point lies inside the closed loop (even-odd rule). */
export function inside([x, y]: Point, loop: Point[]): boolean {
  let hit = false;
  for (let i = 0, j = loop.length - 1; i < loop.length; j = i++) {
    const [xi, yi] = loop[i]!;
    const [xj, yj] = loop[j]!;
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) hit = !hit;
  }
  return hit;
}
