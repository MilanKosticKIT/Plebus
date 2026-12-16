import { Assets, Container, Rectangle, Sprite, Texture, type Graphics } from 'pixi.js';
import { TILE } from './art.ts';
import { ATLAS_ANIMALS, KINDS, PLANT_ROWS, SEASONS, SPECIES, hasAnimal, hash, wildLayout, type PatchKind } from './fields-layout.ts';

export { scatterPatches, type PatchKind } from './fields-layout.ts';

/**
 * Wild patches on the meadow: wheat growing wild, flower meadows and pastures with wild animals.
 * Only drawn, never part of the rules: to the game every patch cell is plain meadow.
 */

/**
 * Painted art (#45), 160 px cells on a transparent background, each object standing 8 px above
 * its cell's bottom edge (like medieval-vegetation.webp):
 *
 * - `assets/medieval-wilds.webp` and its seasons `-sunny`, `-lush`, `-late-summer`: 4 × 4 cells,
 *   rows wild wheat, flowers, pasture grass, animals; each patch of the map takes one season.
 * - `assets/medieval-wilds-animals.webp`: 6 × 7 cells, one animal per row (roe deer, hare, fox,
 *   wolf, brown bear, red deer, wild boar), three poses in two coats.
 *
 * Without the files the patches are drawn with shapes (drawPatch).
 */
const ATLASES = import.meta.glob<string>('./assets/medieval-wilds*.webp', { eager: true, query: '?url', import: 'default' });
const atlasUrl = (name: string) => ATLASES[`./assets/${name}.webp`];
const ATLAS_CELL = 160;

export interface WildArt {
  /** Per season, per kind: the four plant clumps. */
  plants: Record<PatchKind, Texture[]>[];
  /** Per species: its poses and coats. */
  animals: Texture[][];
}

const frame = (atlas: Texture, col: number, row: number) =>
  new Texture({ source: atlas.source, frame: new Rectangle(col * ATLAS_CELL, row * ATLAS_CELL, ATLAS_CELL, ATLAS_CELL) });

export async function loadWildArt(): Promise<WildArt | undefined> {
  const seasons = SEASONS.map(atlasUrl).filter((url): url is string => url !== undefined);
  if (!seasons.length) return undefined;
  const animalsUrl = atlasUrl('medieval-wilds-animals');
  const [atlases, animalAtlas] = await Promise.all([
    Promise.all(seasons.map((url) => Assets.load<Texture>(url))),
    animalsUrl ? Assets.load<Texture>(animalsUrl) : undefined,
  ]);
  const animals: Texture[][] = SPECIES.map(() => []);
  // The main atlas's own animals join their species.
  ATLAS_ANIMALS.forEach((species, col) => animals[species]!.push(frame(atlases[0]!, col, 3)));
  if (animalAtlas) SPECIES.forEach((_, row) => animals[row]!.push(...[0, 1, 2, 3, 4, 5].map((col) => frame(animalAtlas, col, row))));
  return {
    plants: atlases.map((atlas) =>
      Object.fromEntries(Object.entries(PLANT_ROWS).map(([kind, row]) => [kind, [0, 1, 2, 3].map((col) => frame(atlas, col, row))])) as Record<PatchKind, Texture[]>,
    ),
    animals,
  };
}

/**
 * Painted ground under the patches (#45): `assets/ground-wheat.webp`, `ground-flowers.webp`,
 * `ground-pasture.webp`, seamless 512 × 512 tiles like medieval-meadow.webp. The scene shows
 * each one through a soft-edged mask in the shape of its patches. Without them the patches have
 * no ground of their own (only the plants and animals).
 */
const GROUNDS = import.meta.glob<string>('./assets/ground-*.webp', { eager: true, query: '?url', import: 'default' });

export async function loadGroundArt(): Promise<Partial<Record<PatchKind, Texture>>> {
  const entries = await Promise.all(
    KINDS.filter((kind) => GROUNDS[`./assets/ground-${kind}.webp`]).map(
      async (kind) => [kind, await Assets.load<Texture>(GROUNDS[`./assets/ground-${kind}.webp`]!)] as const,
    ),
  );
  return Object.fromEntries(entries);
}

/** Puts the painted art of one patch cell into `layer`: a clump of its kind, an animal now and then. */
export function placeWild(layer: Container, art: WildArt, kind: PatchKind, px: number, py: number, cell: number, edge: boolean): void {
  // The layout is shared with the iPhone app (fields-layout.ts); here it becomes sprites.
  for (const item of wildLayout(kind, px, py, cell, edge, art.plants.length, (species) => art.animals[species]!.length)) {
    const texture = item.what === 'plant' ? art.plants[item.season]![kind][item.index]! : art.animals[item.species]![item.pose]!;
    // The art stands 8 of 160 px above its cell's bottom: anchor there.
    const sprite = new Sprite({ texture, anchor: { x: 0.5, y: 152 / 160 }, width: item.size, height: item.size });
    sprite.position.set(item.x, item.y);
    if (item.flipX) sprite.scale.x *= -1;
    layer.addChild(sprite);
  }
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
