import { Assets, Container, Rectangle, Sprite, Texture, type Graphics } from 'pixi.js';
import type { Terrain } from '../../shared/src/index.ts';
import { TILE } from './art.ts';

/**
 * Wild patches on the meadow: wheat growing wild, flower meadows and pastures with wild animals.
 * Only drawn, never part of the rules: to the game every patch cell is plain meadow.
 */
export type PatchKind = 'wheat' | 'flowers' | 'pasture';

const KINDS: PatchKind[] = ['wheat', 'flowers', 'pasture'];

/**
 * Optional painted art: `assets/medieval-wilds.webp`, 4 columns x 4 rows of 160 px cells on a
 * transparent background, like medieval-vegetation.webp. Rows: wild wheat, flowers, pasture
 * grass, wild animals. Without the file the patches are drawn with shapes (drawPatch).
 */
const WILD_ATLAS = Object.values(
  import.meta.glob<string>('./assets/medieval-wilds.webp', { eager: true, query: '?url', import: 'default' }),
)[0];
const ATLAS_CELL = 160;
const WILD_ROWS = { wheat: 0, flowers: 1, pasture: 2, animals: 3 } as const;

export type WildArt = Texture[][];

export async function loadWildArt(): Promise<WildArt | undefined> {
  if (!WILD_ATLAS) return undefined;
  const atlas = await Assets.load<Texture>(WILD_ATLAS);
  return Object.values(WILD_ROWS).map((row) =>
    [0, 1, 2, 3].map((col) => new Texture({ source: atlas.source, frame: new Rectangle(col * ATLAS_CELL, row * ATLAS_CELL, ATLAS_CELL, ATLAS_CELL) })),
  );
}

/** Whether a pasture cell has a wild animal on it. */
const hasAnimal = (h: number) => h % 9 === 0;

/** Puts the painted art of one patch cell into `layer`: a clump of the kind, an animal now and then. */
export function placeWild(layer: Container, art: WildArt, kind: PatchKind, px: number, py: number, cell: number, edge: boolean): void {
  const h = hash(cell);
  const jitterX = ((h >>> 4) % 9) - 4;
  const jitterY = ((h >>> 8) % 7) - 3;
  const size = (edge ? 30 : 40) + ((h >>> 12) % 7);
  const clump = new Sprite({ texture: art[WILD_ROWS[kind]]![h % 4]!, anchor: { x: 0.5, y: 1 }, width: size, height: size });
  clump.position.set(px + TILE / 2 + jitterX, py + TILE - 2 + jitterY);
  if ((h >>> 16) % 2 === 0) clump.scale.x *= -1;
  layer.addChild(clump);
  if (kind !== 'pasture' || !hasAnimal(h)) return;
  const animal = new Sprite({ texture: art[WILD_ROWS.animals]![(h >>> 20) % 4]!, anchor: { x: 0.5, y: 1 }, width: 30, height: 30 });
  animal.position.set(px + TILE / 2 - jitterX, py + TILE - 4);
  if ((h >>> 22) % 2 === 0) animal.scale.x *= -1;
  layer.addChild(animal);
}
/** One patch per this many meadow cells, roughly. */
const CELLS_PER_PATCH = 160;

/** A stable small number per value, so every cell keeps its own look between redraws. */
function hash(n: number): number {
  let h = Math.imul(n ^ 0x9e3779b9, 0x85ebca6b);
  h ^= h >>> 13;
  h = Math.imul(h, 0xc2b2ae35);
  return (h ^ (h >>> 16)) >>> 0;
}

/** Scatters patches over the meadow of a map; the same map always gets the same patches. */
export function scatterPatches(width: number, height: number, tiles: Terrain[]): Map<number, PatchKind> {
  const patches = new Map<number, PatchKind>();
  const grass: number[] = [];
  for (let cell = 0; cell < tiles.length; cell++) if (tiles[cell] === 'grass') grass.push(cell);
  if (!grass.length) return patches;
  const seed = hash(width * 7919 + height * 104729 + grass.length);
  const count = Math.max(1, Math.round(grass.length / CELLS_PER_PATCH));
  for (let i = 0; i < count; i++) {
    const h = hash(seed + i * 977);
    const centre = grass[h % grass.length]!;
    const kind = KINDS[(h >>> 8) % KINDS.length]!;
    const cx = centre % width;
    const cy = Math.floor(centre / width);
    // An uneven blob: radius 1.6-3.6 cells, its edge wobbling per cell.
    const radius = 2.4 + ((h >>> 12) % 26) / 10;
    const r = Math.ceil(radius + 1);
    for (let dy = -r; dy <= r; dy++) {
      for (let dx = -r; dx <= r; dx++) {
        const x = cx + dx;
        const y = cy + dy;
        if (x < 0 || y < 0 || x >= width || y >= height) continue;
        const cell = y * width + x;
        if (tiles[cell] !== 'grass' || patches.has(cell)) continue;
        const wobble = ((hash(cell ^ seed) % 100) / 100) * 1.2 - 0.6;
        if (Math.hypot(dx, dy * 1.15) <= radius + wobble) patches.set(cell, kind);
      }
    }
  }
  return patches;
}

/**
 * Draws one patch cell with its top-left corner at (px, py). `edge` is true when a side borders
 * no cell of the same patch: the cell then draws thinner, so the patch fades out instead of
 * ending in a square.
 */
export function drawPatch(g: Graphics, kind: PatchKind, px: number, py: number, cell: number, edge: boolean): void {
  const h = hash(cell);
  if (kind === 'wheat') drawWheat(g, px, py, h, edge);
  else if (kind === 'flowers') drawFlowers(g, px, py, h, edge);
  else drawPasture(g, px, py, h, edge);
}

/** A point inside the cell, the i-th of a cell's scatter. */
function spot(px: number, py: number, h: number, i: number, margin = 3): [number, number] {
  const a = hash(h + i * 31);
  const span = TILE - margin * 2;
  return [px + margin + (a % span), py + margin + ((a >>> 10) % span)];
}

/** The ground tint of each kind; the layer holding all tints is see-through as a whole (scene.ts). */
export const PATCH_TINT: Record<PatchKind, number> = {
  wheat: 0xd9b24a,
  flowers: 0xb9dd72,
  pasture: 0xc4e07a,
};

/**
 * The tint under a patch cell: a round blob larger than the cell. Drawn opaque into the kind's
 * layer, which is see-through as a whole, so overlapping blobs merge into one soft outline.
 */
export function drawHaze(g: Graphics, px: number, py: number, cell: number, edge: boolean): void {
  const h = hash(cell);
  const r = edge ? 11 + (h % 5) : 20 + (h % 4);
  // Inside a patch the whole cell is covered too, so no gaps show between the round blobs.
  if (!edge) g.rect(px - 1, py - 1, TILE + 2, TILE + 2).fill(0xffffff);
  g.circle(px + TILE / 2 + ((h >>> 8) % 7) - 3, py + TILE / 2 + ((h >>> 12) % 7) - 3, r).fill(0xffffff);
}

function drawWheat(g: Graphics, px: number, py: number, h: number, edge: boolean): void {
  const stalks = edge ? 9 : 22;
  for (let i = 0; i < stalks; i++) {
    const [x, y] = spot(px, py, h, i);
    const lean = ((hash(h + i) % 5) - 2) * 0.6;
    g.moveTo(x, y + 5).lineTo(x + lean, y - 3);
  }
  g.stroke({ width: 1, color: 0xa88a35, alpha: 0.9 });
  for (let i = 0; i < stalks; i++) {
    const [x, y] = spot(px, py, h, i);
    const lean = ((hash(h + i) % 5) - 2) * 0.6;
    g.ellipse(x + lean, y - 4, 1.3, 2.6).fill(i % 3 === 0 ? 0xf3d77a : 0xe2bd52);
  }
}

const FLOWER_COLOURS = [0xffffff, 0xf5e663, 0xe85d75, 0xb07ce8, 0x6fa8f2, 0xf29b38];

function drawFlowers(g: Graphics, px: number, py: number, h: number, edge: boolean): void {
  const count = edge ? 6 : 16;
  const main = FLOWER_COLOURS[h % FLOWER_COLOURS.length]!;
  for (let i = 0; i < count; i++) {
    const [x, y] = spot(px, py, h, i, 2);
    // Most flowers of a cell share a colour, a few stand out.
    const colour = i % 4 === 3 ? FLOWER_COLOURS[hash(h + i) % FLOWER_COLOURS.length]! : main;
    g.moveTo(x, y + 1).lineTo(x, y + 4).stroke({ width: 0.8, color: 0x3f7a2a });
    g.circle(x, y, 1.7).fill(colour).circle(x, y, 0.6).fill(0xf8e27a);
  }
}

function drawPasture(g: Graphics, px: number, py: number, h: number, edge: boolean): void {
  // Fresh grass with tufts.
  for (let i = 0; i < (edge ? 2 : 5); i++) {
    const [x, y] = spot(px, py, h, i, 5);
    g.moveTo(x - 2, y).lineTo(x - 1, y - 4).moveTo(x, y).lineTo(x, y - 5).moveTo(x + 2, y).lineTo(x + 1, y - 4);
  }
  g.stroke({ width: 1, color: 0x4f8a2c, alpha: 0.8 });
  // Now and then a wild animal: mostly deer, sometimes a hare.
  if (!hasAnimal(h)) return;
  const [x, y] = spot(px, py, h, 9, 9);
  const left = (h >>> 16) % 2 === 0;
  if ((h >>> 20) % 3 === 0) drawHare(g, x, y, left);
  else drawDeer(g, x, y, left, (h >>> 22) % 2 === 0);
}

function drawDeer(g: Graphics, x: number, y: number, left: boolean, antlers: boolean): void {
  const d = left ? -1 : 1;
  g.ellipse(x, y + 7, 7, 2).fill({ color: 0x000000, alpha: 0.18 });
  for (const lx of [-4, -2.5, 3, 4.5]) g.rect(x + lx * d - 0.6, y + 1, 1.2, 6).fill(0x5e3b1f);
  g.ellipse(x, y, 6, 3.2).fill(0xa8683a);
  g.ellipse(x - 4 * d, y + 0.5, 1.6, 1.4).fill(0xf2e6d4); // white tail
  g.moveTo(x + 4 * d, y - 1).lineTo(x + 6 * d, y - 5).stroke({ width: 2.4, color: 0xa8683a });
  g.ellipse(x + 7 * d, y - 6, 2.4, 1.6).fill(0x9a5d33);
  g.circle(x + 8.6 * d, y - 6, 0.6).fill(0x1d1410);
  if (antlers) {
    g.moveTo(x + 6.5 * d, y - 7).lineTo(x + 5.5 * d, y - 11).moveTo(x + 5.8 * d, y - 9.5).lineTo(x + 4 * d, y - 10.5)
      .moveTo(x + 7.5 * d, y - 7).lineTo(x + 8.5 * d, y - 11)
      .stroke({ width: 0.9, color: 0x6b4a2a });
  }
}

function drawHare(g: Graphics, x: number, y: number, left: boolean): void {
  const d = left ? -1 : 1;
  g.ellipse(x, y + 3, 4, 1.4).fill({ color: 0x000000, alpha: 0.18 });
  g.ellipse(x, y, 3.6, 2.6).fill(0x9c8466);
  g.circle(x + 3 * d, y - 2, 1.8).fill(0x9c8466);
  g.ellipse(x + 2.6 * d, y - 5, 0.7, 2.2).fill(0x8a7356).ellipse(x + 3.6 * d, y - 5, 0.7, 2.2).fill(0x8a7356);
  g.circle(x - 3.4 * d, y - 0.5, 1).fill(0xf2ece0);
}
