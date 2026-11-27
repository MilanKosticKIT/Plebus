import { Assets, Container, Rectangle, Sprite, Texture } from 'pixi.js';
import { isWaterTerrain, type Terrain } from '../../shared/src/index.ts';
import { TILE } from './art.ts';
import meadowUrl from './assets/medieval-meadow.webp?url';
import vegetationAtlasUrl from './assets/medieval-vegetation.webp?url';
import mountainAtlasUrl from './assets/medieval-mountains.webp?url';
import { loadShoreArt, type ShoreArt } from './shoreline.ts';

const ATLAS_CELL = 160;
const VARIANTS = 4;
/** Rows of the atlases, from top to bottom. */
const MOUNTAIN_ROWS = { isolated: 0, summit: 1, saddle: 2, spur: 3 } as const;
const VEGETATION_ROWS = { deciduous: 0, mixed: 1, detail: 2 } as const;

export interface TerrainArt {
  meadow: Texture;
  shore: ShoreArt;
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
  const [meadow, shore, mountains, vegetation] = await Promise.all([
    Assets.load<Texture>(meadowUrl),
    loadShoreArt(),
    loadAtlas(mountainAtlasUrl, Object.keys(MOUNTAIN_ROWS).length),
    loadAtlas(vegetationAtlasUrl, Object.keys(VEGETATION_ROWS).length),
  ]);
  return {
    meadow,
    shore,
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
  const ridges = new Container();
  const features = new Container();
  const at = (x: number, y: number): Terrain => tiles[y * width + x] ?? 'ocean';
  const inside = (x: number, y: number) => x >= 0 && y >= 0 && x < width && y < height;
  const isMountain = (x: number, y: number) => inside(x, y) && at(x, y) === 'mountain';
  const isForest = (x: number, y: number) => inside(x, y) && at(x, y) === 'forest';

  for (let y = y0; y < y1; y++) {
    for (let x = x0; x < x1; x++) {
      const t = at(x, y);
      if (isWaterTerrain(t)) continue;
      const px = x * TILE;
      const py = y * TILE;
      const h = hash(x, y);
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
