import { MAP_SIZES, generateTiles, type GameSettings, type Terrain } from '../../shared/src/index.ts';

const COLORS: Record<Terrain, [number, number, number]> = {
  grass: [109, 144, 65],
  forest: [54, 92, 48],
  shallow: [60, 167, 166],
  ocean: [31, 111, 168],
  mountain: [123, 135, 148],
};

/**
 * Draws the map these settings will create, one pixel per cell. To scale, the canvas
 * has the size of the largest map, so smaller maps look smaller; otherwise the map
 * fills the canvas (all sizes share the 8:5 shape of the frame).
 */
export function drawPreview(canvas: HTMLCanvasElement, settings: GameSettings, toScale = true): void {
  const largest = toScale ? MAP_SIZES.huge : MAP_SIZES[settings.mapSize];
  const { width, height } = MAP_SIZES[settings.mapSize];
  const tiles = generateTiles(settings);
  canvas.width = largest.width;
  canvas.height = largest.height;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  const image = ctx.createImageData(width, height);
  tiles.forEach((t, i) => {
    const [r, g, b] = COLORS[t];
    image.data.set([r, g, b, 255], i * 4);
  });
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  ctx.putImageData(image, Math.floor((largest.width - width) / 2), Math.floor((largest.height - height) / 2));
}
