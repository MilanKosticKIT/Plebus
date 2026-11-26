import { MAP_SIZES, generateTiles, type GameSettings, type Terrain } from '../../shared/src/index.ts';

const COLORS: Record<Terrain, [number, number, number]> = {
  grass: [83, 161, 79],
  ocean: [31, 111, 168],
  mountain: [123, 135, 148],
};

/** Draws the map these settings will create, one pixel per cell. */
export function drawPreview(canvas: HTMLCanvasElement, settings: GameSettings): void {
  const { width, height } = MAP_SIZES[settings.mapSize];
  const tiles = generateTiles(settings);
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  const image = ctx.createImageData(width, height);
  tiles.forEach((t, i) => {
    const [r, g, b] = COLORS[t];
    image.data.set([r, g, b, 255], i * 4);
  });
  ctx.putImageData(image, 0, 0);
}
