import { Assets, Container, Graphics, Rectangle, Sprite, Texture } from 'pixi.js';
import type { Terrain } from '../../shared/src/index.ts';
import { TILE } from './art.ts';
import meadowUrl from './assets/medieval-meadow.webp?url';
import vegetationAtlasUrl from './assets/medieval-vegetation.webp?url';
import mountainAtlasUrl from './assets/medieval-mountains.webp?url';

const ATLAS_CELL = 160;
const VARIANTS = 4;
/** Rows of the atlases, from top to bottom. */
const MOUNTAIN_ROWS = { isolated: 0, summit: 1, saddle: 2, spur: 3 } as const;
const VEGETATION_ROWS = { deciduous: 0, mixed: 1, detail: 2 } as const;

export interface TerrainArt {
  meadow: Texture;
  mountain(feature: keyof typeof MOUNTAIN_ROWS, x: number, y: number): Texture;
  vegetation(feature: keyof typeof VEGETATION_ROWS, x: number, y: number): Texture;
}

async function loadAtlas(url: string, rowCount: number): Promise<Texture[][]> {
  const atlas = await Assets.load<Texture>(url);
  return Array.from({ length: rowCount }, (_, row) =>
    Array.from({ length: VARIANTS }, (_, column) =>
      new Texture({
        source: atlas.source,
        frame: new Rectangle(column * ATLAS_CELL, row * ATLAS_CELL, ATLAS_CELL, ATLAS_CELL),
      }),
    ),
  );
}

export async function loadTerrainArt(): Promise<TerrainArt> {
  const [meadow, mountains, vegetation] = await Promise.all([
    Assets.load<Texture>(meadowUrl),
    loadAtlas(mountainAtlasUrl, Object.keys(MOUNTAIN_ROWS).length),
    loadAtlas(vegetationAtlasUrl, Object.keys(VEGETATION_ROWS).length),
  ]);
  return {
    meadow,
    mountain(feature, x, y) {
      const row = MOUNTAIN_ROWS[feature];
      return variantAt(mountains[row]!, x + row * 0.37, y);
    },
    vegetation: (feature, x, y) => variantAt(vegetation[VEGETATION_ROWS[feature]]!, x + 0.28, y + 0.73),
  };
}

function variantAt(row: Texture[], x: number, y: number): Texture {
  return row[Math.floor(hash(x, y) * row.length)]!;
}

/** Cheap deterministic hash in [0, 1) for per-tile variation. */
function hash(x: number, y: number): number {
  const h = Math.sin(x * 127.1 + y * 311.7) * 43758.5453;
  return h - Math.floor(h);
}

/** Open water waves run along a row for up to WAVE_RUN cells. */
const WAVE_RUN = 5;
export interface TerrainChunk {
  ground: Container;
  ridges: Container;
  features: Container;
  x: number;
  y: number;
}

/** Draws the details and raised terrain originating in this chunk's cells. */
export function drawTerrainChunk(
  width: number,
  height: number,
  tiles: Terrain[],
  art: TerrainArt,
  treesByCell: Map<number, Sprite>,
  x0: number,
  y0: number,
  x1: number,
  y1: number,
): TerrainChunk {
  const ground = new Container();
  const surface = ground.addChild(new Graphics());
  const ridges = new Container();
  const features = new Container();
  const at = (x: number, y: number): Terrain => tiles[y * width + x] ?? 'ocean';
  const inside = (x: number, y: number) => x >= 0 && y >= 0 && x < width && y < height;
  const isWater = (x: number, y: number) => !inside(x, y) || at(x, y) === 'ocean';
  const isMountain = (x: number, y: number) => inside(x, y) && at(x, y) === 'mountain';
  const isForest = (x: number, y: number) => inside(x, y) && at(x, y) === 'forest';
  const nearLand = (x: number, y: number) => {
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) if (!isWater(x + dx, y + dy)) return true;
    return false;
  };
  // A wave runs through open water in runs of a few cells along a row; every row is
  // shifted, so the runs do not line up in columns.
  const runOf = (x: number, y: number) => Math.floor((x + Math.floor(hash(0, y) * WAVE_RUN)) / WAVE_RUN);
  const hasWave = (x: number, y: number) =>
    inside(x, y) && at(x, y) === 'ocean' && !nearLand(x, y) && y % 2 === 0 && hash(runOf(x, y), y + 0.5) > 0.45;

  for (let y = y0; y < y1; y++) {
    for (let x = x0; x < x1; x++) {
      const t = at(x, y);
      const px = x * TILE;
      const py = y * TILE;
      const h = hash(x, y);
      if (t === 'ocean') {
        surface.rect(px, py, TILE, TILE).fill(nearLand(x, y) ? 0x2d8fc4 : h < 0.5 ? 0x1f6fa8 : 0x1d68a0);
        if (hasWave(x, y)) {
          // Each run sits at its own height; only cells of the same run join up.
          const run = runOf(x, y);
          const joins = (nx: number) => hasWave(nx, y) && runOf(nx, y) === run;
          drawWave(surface, px, py + 12 + hash(run, y) * 10, joins(x - 1), joins(x + 1));
        }
        continue;
      }
      // Sand where land meets water.
      const sand = 0xdcc58e;
      if (isWater(x, y - 1)) surface.rect(px, py, TILE, 5).fill(sand);
      if (isWater(x, y + 1)) surface.rect(px, py + TILE - 5, TILE, 5).fill(sand);
      if (isWater(x - 1, y)) surface.rect(px, py, 5, TILE).fill(sand);
      if (isWater(x + 1, y)) surface.rect(px + TILE - 5, py, 5, TILE).fill(sand);
      const centerX = px + TILE / 2;
      const baseY = py + TILE - 2;
      const relief = hash(x + 0.57, y + 0.31) - 0.5;
      if (t === 'mountain') {
        const east = isMountain(x + 1, y);
        const south = isMountain(x, y + 1);
        const inRange = east || south || isMountain(x - 1, y) || isMountain(x, y - 1);

        // Each shared edge belongs to one chunk, even when its other cell is in a different chunk.
        if (east) ridges.addChild(terrainSprite(art.mountain('saddle', x, y), px + TILE, baseY - 1, 47, 66));
        if (south) ridges.addChild(terrainSprite(art.mountain('spur', x, y), centerX, baseY + TILE / 2, 37, 51));
        features.addChild(terrainSprite(
          art.mountain(inRange ? 'summit' : 'isolated', x, y),
          centerX + relief * 5, baseY + relief * 3, (inRange ? 45 : 40) + relief * 5, 56 + relief * 16,
        ));
      } else if (t === 'forest') {
        const neighbors = Number(isForest(x - 1, y)) + Number(isForest(x + 1, y))
          + Number(isForest(x, y - 1)) + Number(isForest(x, y + 1));
        const canopy = art.vegetation(h < 0.6 ? 'deciduous' : 'mixed', x, y);
        const size = 33 + 2 * neighbors + relief * 8;
        const tree = features.addChild(terrainSprite(canopy, centerX + relief * 8, baseY + (h - 0.5) * 6, size, size + 5));
        treesByCell.set(y * width + x, tree);
      } else if (h > 0.78) {
        ground.addChild(terrainSprite(art.vegetation('detail', x, y), centerX + relief * 10, py + 22 + relief * 8, 23, 19));
      }
    }
  }
  return { ground, ridges, features, x: x0 * TILE, y: y0 * TILE };
}

function terrainSprite(texture: Texture, x: number, y: number, width: number, height: number): Sprite {
  return new Sprite({ texture, anchor: { x: 0.5, y: 1 }, x, y, width, height });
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
