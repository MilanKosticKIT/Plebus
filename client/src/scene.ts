import { AlphaFilter, Application, Assets, Container, Graphics, Rectangle, Sprite, Text, Texture, TextureSource, TilingSprite } from 'pixi.js';
import oreUrl from './assets/terrain-ore.webp?url';
import {
  FOOTPRINT,
  FOREST_WOOD,
  HOUSE_INTERVAL_MS,
  SLOW_GATHER_MS,
  TRADER_AWAY_MS,
  TRADER_DOCKED_MS,
  DIR_STEP,
  footprintCells,
  hasBerth,
  isProducer,
  meadowFactor,
  productionMs,
  type Building,
  type Dir,
  type ForestCell,
  type BuildingType,
  type Player,
  type Result,
  type Terrain,
  meadowFullFor,
  VILLAGE_COLOR,
  VILLAGE_ID,
} from '../../shared/src/index.ts';
import { TILE, drawPlate, loadBuildingArt, loadTraderArt, type BuildingArt, type TraderArt } from './art.ts';
import { PATCH_TINT, drawHaze, drawPatch, loadGroundArt, loadWildArt, placeWild, scatterPatches, type PatchKind, type WildArt } from './fields.ts';
import { calm, contours, inside, signedArea, type Point } from './outline.ts';
import { REGROWTH_FOOT, REGROWTH_ROWS, loadRegrowthArt, regrowthStage, regrowthVariant } from './regrowth.ts';
import { createShoreline } from './shoreline.ts';
import { drawTerrainChunk, loadTerrainArt, type TerrainArt, type TerrainChunk } from './terrain.ts';

const SIZE = TILE * FOOTPRINT;
const BAR_W = 44;
/** The painted patch ground: outer, middle and inner layer, each a cell further in (drawGround). */
const GROUND_FADE = [0.4, 0.45, 0.6];
/** Terrain is drawn in square chunks of this many tiles; only visible chunks are rendered. */
const CHUNK = 32;
const MIN_ZOOM = 0.3;
const MAX_ZOOM = 3;

/** The trader's ship or wagon comes into view this long before it arrives. */
const SHIP_APPROACH_MS = 12_000;
/** More frames than this only heat the computer: the map moves slowly (120/144 Hz screens). */
const MAX_FPS = 60;

/** A building's progress bar this frame, and the sign above it. */
interface Bar {
  fraction: number;
  color: number;
  status?: 'pause' | 'warning';
}

interface BuildingView {
  root: Container;
  art: Sprite;
  /** Harbor and caravan post: the trader's ship in the water, or its wagon beside the post. */
  ship?: Sprite;
  level: Text;
  /** Track and fill are drawn once; each frame only scales and tints the fill (no redraw). */
  bar: Container;
  fill: Graphics;
  status: Graphics;
  /** The sign drawn in `status`, so it is only redrawn when it changes. */
  statusKind: Bar['status'];
  key: string;
}

export interface SceneHandlers {
  /** Left click or tap on a cell (top-left of the footprint when placing). */
  onClick(x: number, y: number, touch: boolean): void;
  /** Right click without dragging. */
  onCancel(): void;
  /** Pointer moved over a cell; undefined when it left the map. */
  onHover(x: number | undefined, y: number | undefined, clientX: number, clientY: number): void;
  canPlace(type: BuildingType, x: number, y: number): Result;
  /** Harbor market and caravan post: the side their berth would take at (x, y), if it fits. */
  berthFor(type: BuildingType, x: number, y: number): Dir | undefined;
  /** Neighbour cells the building needs at (x, y): green where they are, red where it looked. */
  hintsFor(type: BuildingType, x: number, y: number): { x: number; y: number; ok: boolean }[];
}

export class Scene {
  private readonly app: Application;
  private readonly handlers: SceneHandlers;
  private readonly buildingArt: BuildingArt;
  private readonly terrainArt: TerrainArt;
  private readonly shipArt: TraderArt;
  private tiles: Terrain[] = [];
  private readonly camera = new Container();
  private readonly groundLayer = new Container();
  private readonly ridgeLayer = new Container();
  private readonly terrainFeatures = new Container();
  private readonly grid = new Graphics();
  private readonly buildingLayer = new Container();
  private readonly selection = new Graphics();
  /** Stumps on clearings, seedlings, and young forest planted on meadow. */
  private readonly forestMarks = new Graphics();
  /**
   * What the Graphics below show, so a state message that changed nothing redraws nothing:
   * every clear() makes Pixi rebuild the drawing list of the whole map.
   */
  private forestMarksKey = '';
  private areaKey = '';
  private selectionKey = '';
  private ghostKey = '';
  /** Painted regrowth (#58): one sprite per changed forest cell, nearer cells in front. */
  private readonly regrowth = new Container({ sortableChildren: true });
  private readonly regrowthSprites = new Map<number, Sprite>();
  private regrowthArt: Texture[][] | undefined;
  /** Ore veins on mountain cells (#31); `oreKey` says which are drawn, active or empty. */
  private readonly oreLayer = new Container();
  private oreKey = '';
  private oreArt: Texture[][] = [];
  /** Wild wheat, flower meadows and pastures with wild animals on the meadow; drawn only (fields.ts). */
  private readonly patches = new Container();
  /** The tints, one per kind; their container is see-through as a whole so blobs merge (drawHaze). */
  private readonly patchTints = new Container({ filters: [new AlphaFilter({ alpha: 0.38 })] });
  private readonly patchHaze = Object.fromEntries(
    Object.entries(PATCH_TINT).map(([kind, color]) => [kind, new Graphics({ tint: color })]),
  ) as Record<PatchKind, Graphics>;
  /** Shapes when there is no painted art, otherwise its sprites. */
  private readonly patchDetails = new Graphics();
  private readonly patchSprites = new Container();
  private wildArt: WildArt | undefined;
  /** Painted ground per kind, shown through a soft mask of its patches (#45). */
  private groundArt: Partial<Record<PatchKind, Texture>> = {};
  private readonly patchGround = new Graphics();
  private patchCells = new Map<number, PatchKind>();
  /** Which patch cells are hidden in the drawing; undefined after a new map. */
  private patchKey: string | undefined;
  /** The selected woodcutter's reach, or the cells it can plant. */
  private readonly area = new Graphics();
  /** The outline of every player's territory, in their colour (#35). */
  private readonly borders = new Graphics();
  /** While placing: the own territory as a see-through carpet, other territories dimmed. */
  private readonly carpet = new Graphics();
  private territoryShapes: { loops: Point[][]; color: number; own: boolean }[] = [];
  private forest: Record<number, ForestCell> = {};
  /** Each tree sprite's full size, before it thins out. */
  private readonly treeScale = new Map<Sprite, { x: number; y: number }>();
  private players = new Map<string, Player>();
  private readonly ghost = new Container();
  private readonly ghostPlate = new Graphics();
  /** The berth of a harbor market or caravan post being placed. */
  private readonly ghostBerth = new Graphics();
  private readonly ghostArt = new Sprite({ width: SIZE, height: SIZE, alpha: 0.7 });
  private readonly views = new Map<number, BuildingView>();
  private chunks: TerrainChunk[] = [];
  private readonly treesByCell = new Map<number, Sprite>();
  private coveredTrees = new Set<number>();
  private buildings: Building[] = [];
  private receivedAt = 0;
  private speed = 1;
  private width = 0;
  private height = 0;
  private placing: BuildingType | null = null;
  private selectedId: number | null = null;
  private hover: { x: number; y: number } | undefined;
  /** A spot chosen by touch, waiting to be confirmed; the footprint stays there. */
  private pinned: { x: number; y: number } | undefined;

  private constructor(
    app: Application,
    handlers: SceneHandlers,
    buildingArt: BuildingArt,
    terrainArt: TerrainArt,
    shipArt: TraderArt,
  ) {
    this.shipArt = shipArt;
    this.app = app;
    this.handlers = handlers;
    this.buildingArt = buildingArt;
    this.terrainArt = terrainArt;
    this.ghost.addChild(this.ghostBerth, this.ghostPlate, this.ghostArt);
    this.ghost.visible = false;
    this.patchTints.addChild(...Object.values(this.patchHaze));
    // The buildings change every frame (bars, ships): as their own render group, Pixi rebuilds
    // only their drawing list then, not the whole map's thousands of trees and peaks.
    this.buildingLayer.isRenderGroup = true;
    // Panning and zooming then move one transform on the GPU instead of every sprite on the map.
    this.camera.isRenderGroup = true;
    this.patches.addChild(this.patchGround, this.patchTints, this.patchDetails, this.patchSprites);
    this.grid.visible = false;
    this.camera.addChild(
      this.groundLayer, this.patches, this.ridgeLayer, this.forestMarks, this.regrowth, this.terrainFeatures, this.oreLayer, this.carpet, this.grid, this.borders, this.area,
      this.buildingLayer, this.selection, this.ghost,
    );
    app.stage.addChild(this.camera);
    app.ticker.maxFPS = MAX_FPS;
    app.ticker.add(() => this.animate());
    this.bindInput();
  }

  static async create(host: HTMLElement, handlers: SceneHandlers): Promise<Scene> {
    const app = new Application();
    // Mipmaps for the painted art: zoomed out, the GPU reads small copies instead of whole
    // atlases for every tree (less work, less shimmer). Render textures (text, filters) keep none.
    TextureSource.defaultOptions.autoGenerateMipmaps = true;
    await app.init({ resizeTo: host, background: '#0b1220', antialias: true, autoDensity: true, resolution: devicePixelRatio });
    const [buildingArt, terrainArt, shipArt, ore, wild, ground, regrowth] = await Promise.all([
      loadBuildingArt(), loadTerrainArt(), loadTraderArt(), Assets.load<Texture>(oreUrl), loadWildArt(), loadGroundArt(), loadRegrowthArt(),
    ]);
    host.appendChild(app.canvas);
    const scene = new Scene(app, handlers, buildingArt, terrainArt, shipArt);
    scene.wildArt = wild;
    // With painted wilds the tinted blobs stay empty; no filter pass for nothing.
    scene.patchTints.visible = wild === undefined;
    scene.regrowthArt = regrowth;
    // The ground tiles repeat across the map like the meadow.
    for (const texture of Object.values(ground)) texture.source.addressMode = 'repeat';
    scene.groundArt = ground;
    // terrain-ore.webp: 4 variants of 192 px; row 0 a vein with ore, row 1 the same vein empty.
    scene.oreArt = [0, 1].map((row) => [0, 1, 2, 3].map((col) => new Texture({ source: ore.source, frame: new Rectangle(col * 192, row * 192, 192, 192) })));
    return scene;
  }

  /** Renders a building type at a level to a data URL for the HTML interface. */
  iconFor(type: BuildingType, level = 1): Promise<string> {
    return this.app.renderer.extract.base64(this.buildingArt(type, level));
  }

  setMap(width: number, height: number, tiles: Terrain[]): void {
    this.tiles = tiles;
    this.width = width;
    this.height = height;
    for (const layer of [this.groundLayer, this.ridgeLayer, this.terrainFeatures]) {
      for (const chunk of layer.removeChildren()) chunk.destroy({ children: true });
    }
    this.chunks = [];
    this.treesByCell.clear();
    this.treeScale.clear();
    this.coveredTrees.clear();
    this.forest = {};
    this.forestMarks.clear();
    this.forestMarksKey = '';
    for (const sprite of this.regrowthSprites.values()) sprite.destroy();
    this.regrowthSprites.clear();
    this.patchCells = scatterPatches(width, height, tiles);
    this.patchKey = undefined;
    this.drawPatches();
    this.oreKey = '';
    for (const child of this.oreLayer.removeChildren()) child.destroy();
    this.area.clear();
    this.areaKey = '';
    this.borders.clear();
    this.carpet.clear();
    this.territoryShapes = [];
    this.groundLayer.addChild(new TilingSprite({
      texture: this.terrainArt.meadow,
      width: width * TILE,
      height: height * TILE,
    }));
    const drawShore = createShoreline(width, height, tiles, this.terrainArt.shore);
    // Keep ridge connections behind peaks and trees, even across chunk boundaries.
    for (let cy = 0; cy < height; cy += CHUNK) {
      for (let cx = 0; cx < width; cx += CHUNK) {
        const right = Math.min(cx + CHUNK, width);
        const bottom = Math.min(cy + CHUNK, height);
        const chunk = drawTerrainChunk(width, height, tiles, this.terrainArt, this.treesByCell, cx, cy, right, bottom);
        chunk.ground.addChildAt(drawShore(cx, cy, right, bottom), 0);
        this.groundLayer.addChild(chunk.ground);
        this.ridgeLayer.addChild(chunk.ridges);
        this.terrainFeatures.addChild(chunk.features);
        this.chunks.push(chunk);
      }
    }
    this.grid.clear();
    for (let x = 0; x <= width; x++) this.grid.moveTo(x * TILE, 0).lineTo(x * TILE, height * TILE);
    for (let y = 0; y <= height; y++) this.grid.moveTo(0, y * TILE).lineTo(width * TILE, y * TILE);
    this.grid.stroke({ width: 1, color: 0xffffff, alpha: 0.08 });
    this.camera.scale.set(0.75);
    this.centerOn(width / 2, height / 2);
  }

  /** Moves the camera so that the given cell is in the middle of the screen. */
  centerOn(x: number, y: number): void {
    const { width: w, height: h } = this.app.screen;
    const scale = this.camera.scale.x;
    this.camera.position.set(w / 2 - x * TILE * scale, h / 2 - y * TILE * scale);
  }

  setState(players: Player[], buildings: Building[], speed: number): void {
    this.buildings = buildings;
    this.players = new Map(players.map((p) => [p.id, p]));
    this.speed = speed;
    this.receivedAt = performance.now();
    const colors = new Map(players.map((p) => [p.id, p.color]));
    const seen = new Set<number>();
    for (const b of buildings) {
      seen.add(b.id);
      const color = colors.get(b.owner) ?? (b.owner === VILLAGE_ID ? VILLAGE_COLOR : '#888888');
      const key = `${b.type}|${color}`;
      const texture = this.buildingArt(b.type, b.level);
      let view = this.views.get(b.id);
      if (view && view.key !== key) {
        view.root.destroy({ children: true });
        view = undefined;
      }
      if (!view) {
        view = createBuildingView(texture, color, key);
        view.root.position.set(b.x * TILE, b.y * TILE);
        this.buildingLayer.addChild(view.root);
        this.views.set(b.id, view);
      }
      if (view.art.texture !== texture) view.art.texture = texture;
      view.level.text = String(b.level);
      if ((b.type === 'harbor' || b.type === 'caravan') && !view.ship) {
        const art = b.type === 'harbor' ? this.shipArt.ship : this.shipArt.wagon;
        const [dx, dy] = this.traderSide(b);
        // The berth: the 2 × 2 the ship or wagon keeps free beside the post, in the owner's colour.
        const berth = new Graphics()
          .roundRect(dx * SIZE + 4, dy * SIZE + 4, SIZE - 8, SIZE - 8, 10)
          .fill({ color, alpha: 0.12 })
          .stroke({ width: 2, color, alpha: 0.55 });
        view.ship = new Sprite({ texture: art.here, width: SIZE, height: SIZE, visible: false });
        view.ship.position.set(dx * SIZE, dy * SIZE);
        view.root.addChildAt(berth, 0);
        view.root.addChildAt(view.ship, 1);
      }
    }
    for (const [id, view] of this.views) {
      if (!seen.has(id)) {
        view.root.destroy({ children: true });
        this.views.delete(id);
      }
    }
    this.syncCoveredTrees(buildings);
    this.drawPatches();
    this.drawSelection();
  }

  /** Draws the wild patches, leaving out cells under a building or with trees planted on them. */
  private drawPatches(): void {
    const hidden = (cell: number) => this.coveredTrees.has(cell) || this.forest[cell] !== undefined;
    const key = [...this.patchCells.keys()].filter(hidden).join(',');
    if (key === this.patchKey) return;
    this.patchKey = key;
    const g = this.patchDetails.clear();
    for (const haze of Object.values(this.patchHaze)) haze.clear();
    for (const sprite of this.patchSprites.removeChildren()) sprite.destroy();
    const w = this.width;
    for (const [cell, kind] of this.patchCells) {
      if (hidden(cell)) continue;
      const x = cell % w;
      const y = Math.floor(cell / w);
      const same = (n: number, inRow: boolean) => (!inRow || Math.floor(n / w) === y) && this.patchCells.get(n) === kind && !hidden(n);
      const edge = !same(cell - w, false) || !same(cell + w, false) || !same(cell - 1, true) || !same(cell + 1, true);
      // With painted art there are no tinted blobs: the ground textures (if any) and the plants.
      if (this.wildArt) placeWild(this.patchSprites, this.wildArt, kind, x * TILE, y * TILE, cell, edge);
      else {
        drawHaze(this.patchHaze[kind], x * TILE, y * TILE, cell, edge);
        drawPatch(g, kind, x * TILE, y * TILE, cell, edge);
      }
    }
    this.drawGround(hidden);
  }

  /**
   * The painted ground of each kind, filled into the calm outline of its visible patches
   * (outline.ts). Three layers, each a cell further inside, make the edge fade into the meadow.
   * Drawn once per change; no masks, so zooming costs nothing.
   */
  private drawGround(hidden: (cell: number) => boolean): void {
    const g = this.patchGround.clear();
    const w = this.width;
    for (const [kind, texture] of Object.entries(this.groundArt) as [PatchKind, Texture][]) {
      let cells = new Set([...this.patchCells].filter(([cell, k]) => k === kind && !hidden(cell)).map(([cell]) => cell));
      for (const alpha of GROUND_FADE) {
        if (!cells.size) break;
        const loops = contours(cells, w).map((loop) => ({ outer: signedArea(loop) > 0, points: calm(loop).map(([x, y]) => [x * TILE, y * TILE] as Point) }));
        for (const { outer, points } of loops) {
          if (!outer) continue;
          g.poly(points.flat(), true).fill({ texture, alpha, textureSpace: 'global' });
          // Meadow inside a patch (a hole) stays meadow.
          for (const hole of loops) if (!hole.outer && inside(hole.points[0]!, points)) g.poly(hole.points.flat(), true).cut();
        }
        // The next layer one cell further inside.
        cells = new Set([...cells].filter((c) => cells.has(c - w) && cells.has(c + w) && c % w > 0 && cells.has(c - 1) && c % w < w - 1 && cells.has(c + 1)));
      }
    }
  }

  /** The side of a trade post's berth, where the ship or wagon waits. */
  private traderSide(b: Building): [number, number] {
    const dir = (b.type === 'harbor' || b.type === 'caravan') && b.dir;
    return dir ? DIR_STEP[dir] : this.seaSide(b);
  }

  /** The direction from a harbor's quay to the open water: one of the four unit steps. */
  private seaSide(b: Building): [number, number] {
    const shallow = (dx: number, dy: number) => this.tiles[(b.y + dy) * this.width + b.x + dx] === 'shallow';
    if (shallow(0, 1) && shallow(1, 1)) return [0, 1];
    if (shallow(0, 0) && shallow(1, 0)) return [0, -1];
    if (shallow(1, 0) && shallow(1, 1)) return [1, 0];
    return [-1, 0];
  }

  private syncCoveredTrees(buildings: Building[]): void {
    const covered = new Set<number>();
    for (const b of buildings) for (const [x, y] of footprintCells(b)) covered.add(y * this.width + x);
    // Trees are visual only: a demolished building reveals what grows there now.
    const changed = new Set([...covered, ...this.coveredTrees]);
    this.coveredTrees = covered;
    for (const cell of changed) this.updateTree(cell);
  }

  private woodAt(cell: number): number {
    return this.forest[cell]?.wood ?? (this.tiles[cell] === 'forest' ? FOREST_WOOD : 0);
  }

  /** A map tree shows how much wood its cell still holds: full, thinner, or gone. */
  private updateTree(cell: number): void {
    const tree = this.treesByCell.get(cell);
    if (!tree) return;
    const wood = this.woodAt(cell);
    // With painted regrowth a changed cell shows its stage instead of the map's tree (#58).
    const entry = this.forest[cell];
    const painted = this.regrowthArt !== undefined && entry !== undefined && regrowthStage(entry, true) !== undefined;
    tree.visible = wood > 0 && !this.coveredTrees.has(cell) && !painted;
    let base = this.treeScale.get(tree);
    if (!base) {
      base = { x: tree.scale.x, y: tree.scale.y };
      this.treeScale.set(tree, base);
    }
    const factor = wood >= 6 ? 1 : wood >= 3 ? 0.82 : 0.64;
    tree.scale.set(base.x * factor, base.y * factor);
  }

  /** Draws the ore veins over their mountain cells: a variant per cell, row 1 once empty. */
  setOre(ore: Record<number, number> = {}): void {
    const key = Object.entries(ore).map(([cell, iron]) => `${cell}${iron > 0 ? '+' : '-'}`).join(',');
    if (key === this.oreKey || !this.oreArt.length) return;
    this.oreKey = key;
    for (const child of this.oreLayer.removeChildren()) child.destroy();
    for (const [cellKey, iron] of Object.entries(ore)) {
      const cell = Number(cellKey);
      const sprite = new Sprite(this.oreArt[iron > 0 ? 0 : 1]![cell % 4]!);
      // Larger than the cell so it reads on the mountain, standing on its bottom edge.
      sprite.anchor.set(0.5, 150 / 192); // the rock's foot in the 192 px cell
      sprite.width = sprite.height = TILE * 2.2;
      sprite.position.set((cell % this.width) * TILE + TILE / 2, Math.floor(cell / this.width) * TILE + TILE * 0.95);
      this.oreLayer.addChild(sprite);
    }
  }

  /** The forest's state from the server: felled, cleared, regrowing and planted cells. */
  setForest(forest: Record<number, ForestCell>): void {
    const changed = new Set([...Object.keys(this.forest), ...Object.keys(forest)].map(Number));
    this.forest = forest;
    for (const cell of changed) this.updateTree(cell);
    this.drawPatches();
    if (this.regrowthArt) return this.placeRegrowth(this.regrowthArt);
    const marksKey = Object.entries(forest)
      .map(([cell, e]) => `${cell}:${this.coveredTrees.has(Number(cell)) ? 'c' : e.plantMs !== undefined ? 'p' : e.wood}`)
      .join(',');
    if (marksKey === this.forestMarksKey) return;
    this.forestMarksKey = marksKey;
    const g = this.forestMarks.clear();
    for (const key of Object.keys(forest)) {
      const cell = Number(key);
      if (this.coveredTrees.has(cell)) continue;
      const entry = forest[cell]!;
      const cx = (cell % this.width) * TILE + TILE / 2;
      const cy = Math.floor(cell / this.width) * TILE + TILE / 2;
      if (entry.plantMs !== undefined) {
        // Seedlings in dug soil.
        g.ellipse(cx, cy + 6, 11, 6).fill({ color: 0x5b4126, alpha: 0.75 });
        for (const [dx, dy] of [[-5, 4], [4, 6], [0, 1]] as const) {
          g.rect(cx + dx - 0.75, cy + dy - 5, 1.5, 5).fill(0x6b4f2a).circle(cx + dx, cy + dy - 6, 2.6).fill(0x6fbf4a);
        }
      } else if (entry.wood <= 0) {
        // Stumps on a clearing.
        for (const [dx, dy, r] of [[-7, -3, 3.4], [5, -6, 2.8], [2, 6, 3.2], [-4, 8, 2.4]] as const) {
          g.circle(cx + dx, cy + dy + 1.5, r).fill({ color: 0x3b2a18, alpha: 0.8 });
          g.circle(cx + dx, cy + dy, r).fill(0x9a7448).circle(cx + dx, cy + dy, r * 0.45).fill(0xc79e6a);
        }
      } else if (this.tiles[cell] !== 'forest') {
        // Young forest planted on meadow: the map has no tree sprite there.
        const r = 4 + entry.wood;
        g.ellipse(cx, cy + 9, r, r * 0.4).fill({ color: 0x000000, alpha: 0.2 });
        g.circle(cx - 4, cy + 2, r * 0.8).fill(0x2f6b2c).circle(cx + 4, cy, r * 0.85).fill(0x3d8a36);
        g.circle(cx, cy - 4, r * 0.75).fill(0x4fa443);
      }
    }
  }

  /** Puts the painted stage on every changed forest cell, reusing the sprites of the last time. */
  private placeRegrowth(art: Texture[][]): void {
    const seen = new Set<number>();
    for (const [key, entry] of Object.entries(this.forest)) {
      const cell = Number(key);
      if (this.coveredTrees.has(cell)) continue;
      const stage = regrowthStage(entry, this.tiles[cell] === 'forest');
      if (!stage) continue;
      seen.add(cell);
      const texture = art[REGROWTH_ROWS[stage]]![regrowthVariant(cell)]!;
      let sprite = this.regrowthSprites.get(cell);
      if (!sprite) {
        // As big as a map tree (terrain.ts), standing on the cell's bottom edge.
        const x = (cell % this.width) * TILE + TILE / 2;
        const y = Math.floor(cell / this.width) * TILE + TILE - 2;
        sprite = new Sprite({ texture, anchor: { x: 0.5, y: REGROWTH_FOOT }, x, y, width: 40, height: 40 });
        sprite.zIndex = y;
        this.regrowth.addChild(sprite);
        this.regrowthSprites.set(cell, sprite);
      } else if (sprite.texture !== texture) {
        sprite.texture = texture;
      }
    }
    for (const [cell, sprite] of this.regrowthSprites) {
      if (seen.has(cell)) continue;
      sprite.destroy();
      this.regrowthSprites.delete(cell);
    }
  }

  /**
   * Draws the outline of every territory: one calm, rounded line in the owner's colour with a
   * soft glow, no inner edges (#35). `own` marks the viewer's territory for the carpet shown
   * while placing. Only called when a territory changed.
   */
  setTerritories(areas: { cells: Set<number>; color: string; own: boolean }[]): void {
    this.territoryShapes = areas.map(({ cells, color, own }) => ({
      loops: contours(cells, this.width).map((loop) => calm(loop).map(([x, y]) => [x * TILE, y * TILE] as Point)),
      color: Number.parseInt(color.slice(1), 16),
      own,
    }));
    const g = this.borders.clear();
    for (const { loops, color } of this.territoryShapes) {
      for (const loop of loops) g.poly(loop.flat(), true).stroke({ width: 9, color, alpha: 0.16, join: 'round' });
      for (const loop of loops) g.poly(loop.flat(), true).stroke({ width: 2.5, color, alpha: 0.9, join: 'round' });
    }
    this.drawCarpet();
  }

  /** While placing a building: the own territory as a carpet, the others dimmed. */
  private drawCarpet(): void {
    const g = this.carpet.clear();
    if (!this.placing) return;
    for (const { loops, color, own } of this.territoryShapes) {
      const outer = loops.filter((l) => signedArea(l) > 0);
      const holes = loops.filter((l) => signedArea(l) <= 0);
      for (const loop of outer) {
        g.poly(loop.flat(), true).fill(own ? { color, alpha: 0.14 } : { color: 0x000000, alpha: 0.28 });
        for (const hole of holes) if (inside(hole[0]!, loop)) g.poly(hole.flat(), true).cut();
      }
    }
  }

  /** Highlights cells: the selected woodcutter's reach (`plant` marks where it can plant). */
  setArea(cells: number[] | null, plant = false): void {
    const key = cells ? `${plant}|${cells.join(',')}` : '';
    if (key === this.areaKey) return;
    this.areaKey = key;
    const g = this.area.clear();
    if (!cells) return;
    for (const cell of cells) {
      const x = (cell % this.width) * TILE;
      const y = Math.floor(cell / this.width) * TILE;
      g.rect(x + 1, y + 1, TILE - 2, TILE - 2).fill({ color: plant ? 0xfacc15 : 0x4ade80, alpha: plant ? 0.22 : 0.14 });
      g.rect(x + 1, y + 1, TILE - 2, TILE - 2).stroke({ width: 1, color: plant ? 0xfacc15 : 0x4ade80, alpha: 0.6 });
    }
  }

  setPlacing(type: BuildingType | null): void {
    this.placing = type;
    this.grid.visible = type !== null;
    if (type) this.ghostArt.texture = this.buildingArt(type, 1);
    this.drawCarpet();
    this.updateGhost();
  }

  setSelected(id: number | null): void {
    this.selectedId = id;
    this.drawSelection();
  }

  /** Keeps the footprint on a cell (touch: chosen, not yet built); undefined follows the pointer. */
  setPinned(cell: { x: number; y: number } | undefined): void {
    this.pinned = cell;
    this.updateGhost();
  }

  /** Zooms around the middle of the screen (zoom buttons, + and - keys). */
  zoomBy(factor: number): void {
    this.zoomAt(this.app.screen.width / 2, this.app.screen.height / 2, factor);
  }

  /** Re-evaluates the placement preview, e.g. after resources changed. */
  refreshGhost(): void {
    this.updateGhost();
  }

  private drawSelection(): void {
    const b = this.buildings.find((x) => x.id === this.selectedId);
    // Around the whole footprint, a berth included.
    const cells = b ? footprintCells(b) : [];
    const key = cells.join(';');
    if (key === this.selectionKey) return;
    this.selectionKey = key;
    this.selection.clear();
    if (!b) return;
    const xs = cells.map(([x]) => x);
    const ys = cells.map(([, y]) => y);
    const x0 = Math.min(...xs) * TILE;
    const y0 = Math.min(...ys) * TILE;
    this.selection
      .roundRect(x0 - 1, y0 - 1, (Math.max(...xs) + 1) * TILE - x0 + 2, (Math.max(...ys) + 1) * TILE - y0 + 2, 11)
      .stroke({ width: 3, color: 0xffffff, alpha: 0.95 });
  }

  private updateGhost(): void {
    const { placing } = this;
    const cell = this.pinned ?? this.hover;
    this.ghost.visible = placing !== null && cell !== undefined;
    if (!placing || !cell) return;
    const ok = this.handlers.canPlace(placing, cell.x, cell.y).ok;
    this.ghost.position.set(cell.x * TILE, cell.y * TILE);
    const dir = hasBerth(placing) ? this.handlers.berthFor(placing, cell.x, cell.y) : undefined;
    const hints = this.handlers.hintsFor(placing, cell.x, cell.y);
    // Only the look counts: the position is the container's, and moving it rebuilds nothing.
    const key = `${ok}|${dir}|${hints.map((h) => `${h.x - cell.x},${h.y - cell.y},${h.ok}`).join(';')}`;
    if (key === this.ghostKey) return;
    this.ghostKey = key;
    this.ghostPlate
      .clear()
      .roundRect(1, 1, SIZE - 2, SIZE - 2, 10)
      .fill({ color: ok ? 0x22c55e : 0xef4444, alpha: 0.3 })
      .stroke({ width: 2, color: ok ? 0x4ade80 : 0xf87171 });
    // A trade post shows the berth it would keep free for the ship or wagon.
    this.ghostBerth.clear();
    if (dir) {
      const [dx, dy] = DIR_STEP[dir];
      this.ghostBerth
        .roundRect(dx * SIZE + 3, dy * SIZE + 3, SIZE - 6, SIZE - 6, 10)
        .fill({ color: 0x22c55e, alpha: 0.12 })
        .stroke({ width: 2, color: 0x4ade80, alpha: 0.8 });
    }
    // Water or mountains a fishery or quarry needs next to it; red ring when there are none.
    for (const hint of hints) {
      const hx = (hint.x - cell.x) * TILE;
      const hy = (hint.y - cell.y) * TILE;
      this.ghostBerth
        .roundRect(hx + 2, hy + 2, TILE - 4, TILE - 4, 5)
        .fill({ color: hint.ok ? 0x22c55e : 0xef4444, alpha: hint.ok ? 0.28 : 0.1 })
        .stroke({ width: 2, color: hint.ok ? 0x4ade80 : 0xf87171, alpha: hint.ok ? 0.95 : 0.6 });
    }
  }

  /** Hides offscreen terrain chunks, with room for mountain overhangs. */
  private cull(): void {
    const scale = this.camera.scale.x;
    const left = -this.camera.x / scale;
    const top = -this.camera.y / scale;
    const right = left + this.app.screen.width / scale;
    const bottom = top + this.app.screen.height / scale;
    const size = CHUNK * TILE;
    for (const { ground, ridges, features, x, y } of this.chunks) {
      ground.visible = x < right && x + size > left && y < bottom && y + size > top;
      // Summits and shared ridges can extend beyond the cells that own them.
      const margin = TILE;
      const featuresVisible = x - margin < right && x + size + margin > left
        && y - margin < bottom && y + size + margin > top;
      ridges.visible = featuresVisible;
      features.visible = featuresVisible;
    }
  }

  private animate(): void {
    this.cull();
    // Game time runs `speed` times faster than real time.
    const elapsed = (performance.now() - this.receivedAt) * this.speed;
    for (const b of this.buildings) {
      const view = this.views.get(b.id);
      if (!view) continue;
      // Only what changed is touched: a Graphics redraw or a visibility flip makes Pixi rebuild
      // the buildings' drawing list, scale and tint do not.
      const bar = this.barFor(b, view, elapsed);
      view.bar.visible = bar !== undefined;
      if (view.statusKind !== bar?.status) {
        view.statusKind = bar?.status;
        view.status.clear();
        if (bar?.status === 'pause') drawPause(view.status);
        else if (bar?.status === 'warning') drawWarning(view.status);
      }
      if (!bar) continue;
      view.fill.visible = bar.fraction > 0;
      view.fill.scale.x = bar.fraction;
      view.fill.tint = bar.color;
    }
  }

  /** The progress bar of a building this frame; undefined for buildings without one. */
  private barFor(b: Building, view: BuildingView, elapsed: number): Bar | undefined {
    // The NPC village (#24) stands still: no progress bars.
    if (b.type === 'warehouse' || b.type === 'library' || b.owner === VILLAGE_ID) return undefined;
    if (b.type === 'house') {
      return {
        fraction: Math.min(1, (b.timerMs + elapsed) / HOUSE_INTERVAL_MS),
        color: b.lastMeal === 'hungry' ? 0xf87171 : b.lastMeal === 'both-kinds' ? 0xfacc15 : 0x4ade80,
        status: b.lastMeal === 'hungry' ? 'warning' : undefined,
      };
    }
    if (b.type === 'harbor' || b.type === 'caravan') {
      const trader = this.players.get(b.owner)?.traders[b.type];
      if (!trader) {
        if (view.ship) view.ship.visible = false;
        return undefined;
      }
      return { fraction: this.animateTrader(b, view, elapsed), color: trader.docked ? 0xfacc15 : 0x94a3b8 };
    }
    if (!isProducer(b)) return undefined;
    const duration = productionMs(b.type, b.level);
    const running = !b.paused && !b.unpaid && !b.blocked && !b.starved && !b.plantingMs;
    const batch = b.type === 'woodcutter' && b.slow ? SLOW_GATHER_MS : duration;
    // Orchards and sheep farms run as fast as their meadow allows (#42).
    const pace = b.meadow !== undefined ? meadowFactor(b.meadow, meadowFullFor(this.players.get(b.owner)?.research ?? [])) : 1;
    const stuck = b.blocked || b.starved || b.unpaid || b.noOre || b.meadow === 0;
    return {
      fraction: Math.min(1, (b.progressMs + (running ? elapsed * pace : 0)) / batch),
      color: stuck ? 0xf87171 : b.paused ? 0x94a3b8 : 0x38bdf8,
      status: b.paused ? 'pause' : stuck ? 'warning' : undefined,
    };
  }

  /** Shows the ship at the quay, or sailing in shortly before it arrives; returns the bar's fill. */
  private animateTrader(b: Building, view: BuildingView, elapsed: number): number {
    const trader = this.players.get(b.owner)!.traders[b.type as 'harbor' | 'caravan']!;
    const ship = view.ship;
    const left = trader.timerMs - elapsed;
    if (ship) {
      const [dx, dy] = this.traderSide(b);
      const approaching = !trader.docked && left < SHIP_APPROACH_MS;
      const art = b.type === 'harbor' ? this.shipArt.ship : this.shipArt.wagon;
      ship.visible = trader.docked || approaching;
      ship.texture = trader.docked ? art.here : art.coming;
      // Comes in from further out, along the direction away from the post, and stops on the berth.
      const out = approaching ? 1 + (3 * Math.max(0, left)) / SHIP_APPROACH_MS : 1;
      ship.position.set(dx * SIZE * out, dy * SIZE * out);
      ship.alpha = approaching ? Math.min(1, 1.5 - left / SHIP_APPROACH_MS) : 1;
    }
    return trader.docked ? Math.max(0, left) / TRADER_DOCKED_MS : 1 - Math.max(0, left) / TRADER_AWAY_MS;
  }

  // --- Camera and input -----------------------------------------------------

  private toCell(clientX: number, clientY: number): { x: number; y: number } | undefined {
    const rect = this.app.canvas.getBoundingClientRect();
    const wx = (clientX - rect.left - this.camera.x) / this.camera.scale.x;
    const wy = (clientY - rect.top - this.camera.y) / this.camera.scale.y;
    // While placing, the cursor is the centre of the footprint.
    const offset = this.placing ? FOOTPRINT / 2 - 0.5 : 0;
    const x = Math.floor(wx / TILE - offset);
    const y = Math.floor(wy / TILE - offset);
    if (wx < 0 || wy < 0 || wx >= this.width * TILE || wy >= this.height * TILE) return undefined;
    return { x, y };
  }

  /** Zooms by a factor, keeping the screen point (px, py) on the same world spot. */
  private zoomAt(px: number, py: number, factor: number): void {
    const old = this.camera.scale.x;
    const next = Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, old * factor));
    this.camera.scale.set(next);
    this.camera.position.set(px - ((px - this.camera.x) * next) / old, py - ((py - this.camera.y) * next) / old);
    // Readable from outside (browser test) without comparing screenshots.
    this.app.canvas.dataset.zoom = next.toFixed(3);
  }

  private bindInput(): void {
    const canvas = this.app.canvas;
    // Touch: one finger pans (a tap clicks), two fingers pinch to zoom and pan.
    canvas.style.touchAction = 'none';
    const pointers = new Map<number, { x: number; y: number }>();
    let drag: { x: number; y: number; camX: number; camY: number; moved: boolean; button: number } | undefined;
    let pinch: { dist: number; midX: number; midY: number } | undefined;

    const startDrag = (x: number, y: number, button: number, moved: boolean) => {
      drag = { x, y, camX: this.camera.x, camY: this.camera.y, moved, button };
    };
    const pinchOf = () => {
      const [a, b] = [...pointers.values()] as [{ x: number; y: number }, { x: number; y: number }];
      const rect = canvas.getBoundingClientRect();
      return { dist: Math.hypot(a.x - b.x, a.y - b.y), midX: (a.x + b.x) / 2 - rect.left, midY: (a.y + b.y) / 2 - rect.top };
    };
    const release = (e: PointerEvent) => {
      pointers.delete(e.pointerId);
      if (pointers.size < 2) pinch = undefined;
      // The finger that stays after a pinch pans on from where it is, without a click.
      const rest = [...pointers.values()][0];
      if (rest && drag) startDrag(rest.x, rest.y, 0, true);
    };

    canvas.addEventListener('contextmenu', (e) => e.preventDefault());
    canvas.addEventListener('pointerdown', (e) => {
      canvas.setPointerCapture(e.pointerId);
      // The first finger of a new touch starts afresh, should an earlier pointerup have got lost.
      if (e.isPrimary) {
        pointers.clear();
        pinch = undefined;
      }
      pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (pointers.size === 2) {
        pinch = pinchOf();
        if (drag) drag.moved = true;
        return;
      }
      if (pointers.size > 2) return;
      startDrag(e.clientX, e.clientY, e.button, false);
      // A touch has no hover: show the footprint where the finger is.
      if (e.pointerType !== 'mouse') {
        this.hover = this.toCell(e.clientX, e.clientY);
        this.updateGhost();
      }
    });
    canvas.addEventListener('pointermove', (e) => {
      if (pointers.has(e.pointerId)) pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (pinch && pointers.size >= 2) {
        const now = pinchOf();
        this.camera.position.set(this.camera.x + now.midX - pinch.midX, this.camera.y + now.midY - pinch.midY);
        if (pinch.dist > 0) this.zoomAt(now.midX, now.midY, now.dist / pinch.dist);
        pinch = now;
        return;
      }
      if (drag) {
        const dx = e.clientX - drag.x;
        const dy = e.clientY - drag.y;
        // Fingers wobble more than a mouse before a tap.
        if (Math.hypot(dx, dy) > (e.pointerType === 'mouse' ? 5 : 10)) drag.moved = true;
        if (drag.moved) this.camera.position.set(drag.camX + dx, drag.camY + dy);
      }
      const cell = this.toCell(e.clientX, e.clientY);
      if (cell?.x !== this.hover?.x || cell?.y !== this.hover?.y) {
        this.hover = cell;
        this.updateGhost();
      }
      this.handlers.onHover(cell?.x, cell?.y, e.clientX, e.clientY);
    });
    canvas.addEventListener('pointerup', (e) => {
      const wasLast = pointers.size <= 1;
      release(e);
      if (!drag || !wasLast) return;
      const { moved, button } = drag;
      drag = undefined;
      if (moved) return;
      if (button === 2) this.handlers.onCancel();
      if (button !== 0) return;
      const cell = this.toCell(e.clientX, e.clientY);
      if (cell) this.handlers.onClick(cell.x, cell.y, e.pointerType !== 'mouse');
    });
    canvas.addEventListener('pointercancel', (e) => {
      release(e);
      if (pointers.size === 0) drag = undefined;
    });
    // Touch pointers leave after every pointerup, which also clears the footprint.
    canvas.addEventListener('pointerleave', () => {
      this.hover = undefined;
      this.updateGhost();
      this.handlers.onHover(undefined, undefined, 0, 0);
    });
    canvas.addEventListener(
      'wheel',
      (e) => {
        e.preventDefault();
        const rect = canvas.getBoundingClientRect();
        this.zoomAt(e.clientX - rect.left, e.clientY - rect.top, Math.pow(1.0015, -e.deltaY));
      },
      { passive: false },
    );
  }
}

function createBuildingView(texture: Texture, color: string, key: string): BuildingView {
  const root = new Container();
  const art = new Sprite({ texture, width: SIZE, height: SIZE });
  const badge = new Graphics().circle(SIZE - 10, 10, 9).fill(0x0f172a).stroke({ width: 2, color });
  const level = new Text({
    text: '1',
    resolution: 3,
    style: { fontFamily: 'system-ui, sans-serif', fontSize: 11, fontWeight: '700', fill: 0xffffff },
  });
  level.anchor.set(0.5);
  level.position.set(SIZE - 10, 10);
  // The bar: a dark track and a white fill at full width, tinted and scaled per frame.
  const x = (SIZE - BAR_W) / 2;
  const fill = new Graphics().roundRect(0, 0, BAR_W, 5, 2.5).fill(0xffffff);
  fill.position.set(x, SIZE - 9);
  const bar = new Container({ visible: false });
  bar.addChild(new Graphics().roundRect(x, SIZE - 9, BAR_W, 5, 2.5).fill({ color: 0x000000, alpha: 0.55 }), fill);
  const status = new Graphics();
  root.addChild(drawPlate(new Graphics(), color), art, badge, level, bar, status);
  return { root, art, level, bar, fill, status, statusKind: undefined, key };
}

function drawPause(g: Graphics): void {
  g.circle(12, 12, 9).fill({ color: 0x0f172a, alpha: 0.85 });
  g.rect(8, 7, 3, 10).fill(0xe2e8f0).rect(13, 7, 3, 10).fill(0xe2e8f0);
}

function drawWarning(g: Graphics): void {
  g.circle(12, 12, 9).fill(0xdc2626);
  g.rect(10.5, 6, 3, 8).fill(0xffffff).circle(12, 17, 1.6).fill(0xffffff);
}
