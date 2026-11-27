import { Assets, Container, Graphics, Rectangle, Sprite, Texture } from 'pixi.js';
import type { Terrain } from '../../shared/src/index.ts';
import { TILE } from './art.ts';
import mountainAtlasUrl from './assets/medieval-mountains.webp?url';

const ATLAS_CELL = 160;
const VARIANTS = 4;
/** Rows of the atlas, from top to bottom. */
const FEATURES = ['isolated', 'summit', 'saddle', 'spur'] as const;
type MountainFeature = (typeof FEATURES)[number];
export type MountainArt = (feature: MountainFeature, x: number, y: number) => Texture;

export async function loadMountainArt(): Promise<MountainArt> {
  const atlas = await Assets.load<Texture>(mountainAtlasUrl);
  const rows = FEATURES.map((_, row) =>
    Array.from({ length: VARIANTS }, (_, column) =>
      new Texture({
        source: atlas.source,
        frame: new Rectangle(column * ATLAS_CELL, row * ATLAS_CELL, ATLAS_CELL, ATLAS_CELL),
      }),
    ),
  );
  return (feature, x, y) => {
    const row = FEATURES.indexOf(feature);
    const variant = Math.floor(hash(x + row * 0.37, y) * VARIANTS);
    return rows[row]![variant]!;
  };
}

/** Cheap deterministic hash in [0, 1) for per-tile variation. */
function hash(x: number, y: number): number {
  const h = Math.sin(x * 127.1 + y * 311.7) * 43758.5453;
  return h - Math.floor(h);
}

/** Open water waves run along a row for up to WAVE_RUN cells. */
const WAVE_RUN = 5;
export interface TerrainChunk {
  ground: Graphics;
  ridges: Container;
  peaks: Container;
  x: number;
  y: number;
}

/** Draws the chunk's ground and the mountain features originating in its cells. */
export function drawTerrainChunk(
  width: number,
  height: number,
  tiles: Terrain[],
  mountains: MountainArt,
  x0: number,
  y0: number,
  x1: number,
  y1: number,
): TerrainChunk {
  const ground = new Graphics();
  const ridges = new Container();
  const peaks = new Container();
  const at = (x: number, y: number): Terrain => tiles[y * width + x] ?? 'ocean';
  const inside = (x: number, y: number) => x >= 0 && y >= 0 && x < width && y < height;
  const isWater = (x: number, y: number) => !inside(x, y) || at(x, y) === 'ocean';
  const isMountain = (x: number, y: number) => inside(x, y) && at(x, y) === 'mountain';
  const nearLand = (x: number, y: number) => {
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) if (!isWater(x + dx, y + dy)) return true;
    return false;
  };
  // A wave runs through open water in runs of a few cells along a row; every row is
  // shifted, so the runs do not line up in columns.
  const runOf = (x: number, y: number) => Math.floor((x + Math.floor(hash(0, y) * WAVE_RUN)) / WAVE_RUN);
  const hasWave = (x: number, y: number) =>
    inside(x, y) && at(x, y) === 'ocean' && !nearLand(x, y) && y % 2 === 0 && hash(runOf(x, y), y + 0.5) > 0.45;
  const grass = [0x4d9a4a, 0x53a14f, 0x5aa955];

  for (let y = y0; y < y1; y++) {
    for (let x = x0; x < x1; x++) {
      const t = at(x, y);
      const px = x * TILE;
      const py = y * TILE;
      const h = hash(x, y);
      if (t === 'ocean') {
        ground.rect(px, py, TILE, TILE).fill(nearLand(x, y) ? 0x2d8fc4 : h < 0.5 ? 0x1f6fa8 : 0x1d68a0);
        if (hasWave(x, y)) {
          // Each run sits at its own height; only cells of the same run join up.
          const run = runOf(x, y);
          const joins = (nx: number) => hasWave(nx, y) && runOf(nx, y) === run;
          drawWave(ground, px, py + 12 + hash(run, y) * 10, joins(x - 1), joins(x + 1));
        }
        continue;
      }
      ground.rect(px, py, TILE, TILE).fill(grass[Math.floor(h * grass.length)]!);
      // Sand where land meets water.
      const sand = 0xdcc58e;
      if (isWater(x, y - 1)) ground.rect(px, py, TILE, 5).fill(sand);
      if (isWater(x, y + 1)) ground.rect(px, py + TILE - 5, TILE, 5).fill(sand);
      if (isWater(x - 1, y)) ground.rect(px, py, 5, TILE).fill(sand);
      if (isWater(x + 1, y)) ground.rect(px + TILE - 5, py, 5, TILE).fill(sand);
      if (t === 'mountain') {
        const east = isMountain(x + 1, y);
        const south = isMountain(x, y + 1);
        const inRange = east || south || isMountain(x - 1, y) || isMountain(x, y - 1);
        const centerX = px + TILE / 2;
        const baseY = py + TILE - 2;
        const relief = hash(x + 0.57, y + 0.31) - 0.5;

        // Each shared edge belongs to one chunk, even when its other cell is in a different chunk.
        if (east) addMountain(ridges, mountains('saddle', x, y), px + TILE, baseY - 1, 47, 66);
        if (south) addMountain(ridges, mountains('spur', x, y), centerX, baseY + TILE / 2, 37, 51);
        addMountain(
          peaks, mountains(inRange ? 'summit' : 'isolated', x, y),
          centerX + relief * 5, baseY + relief * 3, (inRange ? 45 : 40) + relief * 5, 56 + relief * 16,
        );
      } else if (h > 0.82) {
        ground.circle(px + 8 + h * 14, py + 10 + h * 10, 1.6).fill(h > 0.93 ? 0xfde68a : 0x3f7f3d);
      }
    }
  }
  return { ground, ridges, peaks, x: x0 * TILE, y: y0 * TILE };
}

function addMountain(layer: Container, texture: Texture, x: number, y: number, width: number, height: number): void {
  layer.addChild(new Sprite({ texture, anchor: { x: 0.5, y: 1 }, x, y, width, height }));
}

/**
 * One period of a wave across a cell, starting and ending at y with the same slope, so
 * waves in neighbouring cells join into one line. The ends of a run taper to half a period.
 */
function drawWave(g: Graphics, px: number, y: number, fromLeft: boolean, toRight: boolean): void {
  const stroke = { width: 1.5, color: 0xffffff, alpha: 0.2 };
  if (fromLeft || !toRight) g.moveTo(px, y).quadraticCurveTo(px + 8, y - 4, px + 16, y);
  else g.moveTo(px + 16, y);
  if (toRight || !fromLeft) g.quadraticCurveTo(px + 24, y + 4, px + 32, y);
  g.stroke(stroke);
}
