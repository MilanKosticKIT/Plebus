import { Assets, Container, ImageSource, Rectangle, Sprite, Texture, TilingSprite } from 'pixi.js';
import { isWaterTerrain, type Terrain } from '../../shared/src/index.ts';
import { TILE } from './art.ts';
import oceanUrl from './assets/medieval-ocean.webp?url';
import sandUrl from './assets/medieval-sand.webp?url';

const PIXEL_SIZE = 2;
const SHORE_CHUNK = 16;
const WATERLINE_DETAIL = 23;
const BEACH_LIMIT = 16;

export interface ShoreArt {
  ocean: Texture;
  waterPixels: ImageData;
  sandPixels: ImageData;
}

export async function loadShoreArt(): Promise<ShoreArt> {
  const [ocean, sand] = await Promise.all([Assets.load<Texture>(oceanUrl), Assets.load<Texture>(sandUrl)]);
  return { ocean, waterPixels: texturePixels(ocean), sandPixels: texturePixels(sand) };
}

function texturePixels(texture: Texture): ImageData {
  const canvas = document.createElement('canvas');
  canvas.width = texture.width;
  canvas.height = texture.height;
  const ctx = canvas.getContext('2d', { willReadFrequently: true })!;
  ctx.drawImage(texture.source.resource as CanvasImageSource, 0, 0);
  return ctx.getImageData(0, 0, canvas.width, canvas.height);
}

export type DrawShore = (x0: number, y0: number, x1: number, y1: number) => Container;

export function createShoreline(width: number, height: number, tiles: Terrain[], art: ShoreArt): DrawShore {
  const distances = shoreDistances(width, height, tiles);
  const cellAt = (x: number, y: number) =>
    Math.max(0, Math.min(height - 1, y)) * width + Math.max(0, Math.min(width - 1, x));
  const distanceAt = (x: number, y: number) => distances[cellAt(x, y)]!;
  const terrainAt = (x: number, y: number) => tiles[cellAt(x, y)]!;
  // Rounded water in land corners takes the same tint as the adjacent shallows.
  const tintAt = (x: number, y: number) => terrainAt(x, y) === 'ocean' ? 0 : 1;

  return (x0, y0, x1, y1) => {
    const layer = new Container();
    // Smaller squares keep the generated textures close to the shore. Deep water can use one shared texture.
    for (let y = y0; y < y1; y += SHORE_CHUNK) {
      for (let x = x0; x < x1; x += SHORE_CHUNK) {
        const right = Math.min(x + SHORE_CHUNK, x1);
        const bottom = Math.min(y + SHORE_CHUNK, y1);
        let nearestWater = Infinity;
        let nearestLand = -Infinity;
        let hasShallows = false;
        for (let cy = y - 1; cy <= bottom; cy++) {
          for (let cx = x - 1; cx <= right; cx++) {
            const distance = distanceAt(cx, cy);
            nearestWater = Math.min(nearestWater, distance);
            nearestLand = Math.max(nearestLand, distance);
            hasShallows ||= terrainAt(cx, cy) === 'shallow';
          }
        }
        if (nearestWater >= BEACH_LIMIT) continue;
        const px = x * TILE;
        const py = y * TILE;
        const w = (right - x) * TILE;
        const h = (bottom - y) * TILE;
        if (nearestLand < 0 && !hasShallows) {
          layer.addChild(new TilingSprite({
            texture: art.ocean, x: px, y: py, width: w, height: h,
            tileScale: { x: PIXEL_SIZE, y: PIXEL_SIZE },
            tilePosition: { x: -px, y: -py },
          }));
        } else {
          layer.addChild(paintShore(px, py, w, h, distanceAt, tintAt, art));
        }
      }
    }
    return layer;
  };
}

/** Distance from cell centers to the nearest coast, positive on land and negative in water. */
function shoreDistances(width: number, height: number, tiles: Terrain[]): Float32Array {
  const distances = new Float32Array(width * height).fill(Infinity);
  const water = tiles.map(isWaterTerrain);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const i = y * width + x;
      const wet = water[i];
      if ((x > 0 && water[i - 1] !== wet) || (x + 1 < width && water[i + 1] !== wet)
        || (y > 0 && water[i - width] !== wet) || (y + 1 < height && water[i + width] !== wet)) {
        distances[i] = TILE / 2;
      }
    }
  }

  // Sweep both ways with orthogonal and diagonal steps to approximate Euclidean distance.
  for (const step of [1, -1]) {
    for (let row = 0; row < height; row++) {
      const y = step === 1 ? row : height - 1 - row;
      const previousY = y - step;
      for (let column = 0; column < width; column++) {
        const x = step === 1 ? column : width - 1 - column;
        const i = y * width + x;
        let distance = distances[i]!;
        if (column > 0) distance = Math.min(distance, distances[i - step]! + TILE);
        if (row > 0) {
          const above = previousY * width + x;
          distance = Math.min(distance, distances[above]! + TILE);
          const diagonal = TILE * Math.SQRT2;
          if (x > 0) distance = Math.min(distance, distances[above - 1]! + diagonal);
          if (x + 1 < width) distance = Math.min(distance, distances[above + 1]! + diagonal);
        }
        distances[i] = distance;
      }
    }
  }
  for (let i = 0; i < distances.length; i++) {
    distances[i] = Math.min(3 * TILE, distances[i]!) * (water[i] ? -1 : 1);
  }
  return distances;
}

function paintShore(
  px: number, py: number, width: number, height: number,
  distanceAt: (x: number, y: number) => number, tintAt: (x: number, y: number) => number,
  { waterPixels, sandPixels }: ShoreArt,
): Sprite {
  const w = width / PIXEL_SIZE;
  const h = height / PIXEL_SIZE;
  const canvas = document.createElement('canvas');
  // One extra sample on each side keeps bilinear filtering continuous across chunks at any zoom.
  canvas.width = w + 2;
  canvas.height = h + 2;
  const ctx = canvas.getContext('2d')!;
  const image = ctx.createImageData(canvas.width, canvas.height);

  for (let y = 0; y < canvas.height; y++) {
    const worldY = py + (y - 0.5) * PIXEL_SIZE;
    const gy = worldY / TILE - 0.5;
    const row = Math.floor(gy);
    const fy = gy - row;
    for (let x = 0; x < canvas.width; x++) {
      const worldX = px + (x - 0.5) * PIXEL_SIZE;
      const gx = worldX / TILE - 0.5;
      const col = Math.floor(gx);
      const fx = gx - col;
      // Interpolating the signed distances rounds convex corners, bays and tiny islands together.
      const distance = mix(
        mix(distanceAt(col, row), distanceAt(col + 1, row), fx),
        mix(distanceAt(col, row + 1), distanceAt(col + 1, row + 1), fx),
        fy,
      );
      if (distance >= BEACH_LIMIT) continue;

      const dst = (y * canvas.width + x) * 4;
      if (distance < 0) {
        // Blend colors between cell centers so the depth boundary fades across the tile edge.
        const blend = mix(mix(tintAt(col, row), tintAt(col + 1, row), fx),
          mix(tintAt(col, row + 1), tintAt(col + 1, row + 1), fx), fy);
        paintWater(image.data, dst, waterPixels, worldX, worldY, -distance, smooth(0.14, 0.86, blend));
      } else {
        paintSand(image.data, dst, sandPixels, worldX, worldY, distance);
      }
    }
  }
  ctx.putImageData(image, 0, 0);
  const texture = new Texture({
    source: new ImageSource({ resource: canvas }),
    frame: new Rectangle(1, 1, w, h),
  });
  const sprite = new Sprite({ texture, x: px, y: py, width, height });
  sprite.once('destroyed', () => texture.destroy(true));
  return sprite;
}

function paintSand(dst: Uint8ClampedArray, offset: number, sand: ImageData, x: number, y: number, distance: number): void {
  const width = 10 + 2.6 * Math.sin(x * 0.075 + y * 0.051) + 1.7 * Math.sin(x * 0.17 - y * 0.12);
  const opacity = 1 - smooth(width - 3, width + 1.7, distance);
  const wet = 1 - smooth(0, 5, distance);
  const src = sampleOffset(sand, x, y);
  dst[offset] = sand.data[src]! - 39 * wet;
  dst[offset + 1] = sand.data[src + 1]! - 37 * wet;
  dst[offset + 2] = sand.data[src + 2]! - 27 * wet;
  dst[offset + 3] = 255 * opacity;
}

function paintWater(
  dst: Uint8ClampedArray, offset: number, sea: ImageData, x: number, y: number, depth: number, shallow: number,
): void {
  const src = sampleOffset(sea, x, y);
  const tint = shallow * (1 - 0.17 * smooth(2, TILE, depth));
  const shore = shallow > 0 && depth < WATERLINE_DETAIL;
  const ripple = shore ? Math.sin(x * 0.14 + y * 0.11) : 0;
  const wash = shore ? (1 - smooth(1, 9, depth)) * 0.31 * shallow : 0;
  const foam = shore
    ? (1 - smooth(0.4, 2.5, Math.abs(depth - 3.8 - ripple * 1.55))) *
        (0.18 + 0.44 * smooth(-0.45, 0.8, Math.sin(x * 0.098 - y * 0.077) + ripple * 0.45))
      + (1 - smooth(0.4, 2.8, Math.abs(depth - 13 - ripple * 3))) * Math.max(0, ripple) * 0.23
    : 0;
  dst[offset] = mix(mix(sea.data[src]! + 41 * tint, 161, wash), 223, foam * shallow);
  dst[offset + 1] = mix(mix(sea.data[src + 1]! + 71 * tint, 151, wash), 247, foam * shallow);
  dst[offset + 2] = mix(mix(sea.data[src + 2]! + 38 * tint, 114, wash), 237, foam * shallow);
  dst[offset + 3] = 255;
}

function sampleOffset(image: ImageData, x: number, y: number): number {
  const column = (Math.floor(x / PIXEL_SIZE) + image.width) % image.width;
  const row = (Math.floor(y / PIXEL_SIZE) + image.height) % image.height;
  return (row * image.width + column) * 4;
}

function mix(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

function smooth(start: number, end: number, value: number): number {
  const t = Math.max(0, Math.min(1, (value - start) / (end - start)));
  return t * t * (3 - 2 * t);
}
