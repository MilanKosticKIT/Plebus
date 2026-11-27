import { Application, Container, Graphics, Sprite, Text, type Texture } from 'pixi.js';
import {
  FOOTPRINT,
  HOUSE_INTERVAL_MS,
  productionMs,
  type Building,
  type BuildingType,
  type Player,
  type Result,
  type Terrain,
} from '../../shared/src/index.ts';
import { TILE, drawPlate, loadBuildingArt, type BuildingArt } from './art.ts';

const SIZE = TILE * FOOTPRINT;
const BAR_W = 44;
/** Terrain is drawn in square chunks of this many tiles; only visible chunks are rendered. */
const CHUNK = 32;
const MIN_ZOOM = 0.3;
const MAX_ZOOM = 3;

/** Cheap deterministic hash in [0, 1) for per-tile variation. */
function hash(x: number, y: number): number {
  const h = Math.sin(x * 127.1 + y * 311.7) * 43758.5453;
  return h - Math.floor(h);
}

interface BuildingView {
  root: Container;
  art: Sprite;
  level: Text;
  bar: Graphics;
  status: Graphics;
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
}

export class Scene {
  private readonly app: Application;
  private readonly handlers: SceneHandlers;
  private readonly buildingArt: BuildingArt;
  private readonly camera = new Container();
  private readonly terrain = new Container();
  private readonly grid = new Graphics();
  private readonly buildingLayer = new Container();
  private readonly selection = new Graphics();
  private readonly ghost = new Container();
  private readonly ghostPlate = new Graphics();
  private readonly ghostArt = new Sprite({ width: SIZE, height: SIZE, alpha: 0.7 });
  private readonly views = new Map<number, BuildingView>();
  /** Terrain chunks with their top-left corner in world pixels. */
  private chunks: { g: Graphics; x: number; y: number }[] = [];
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

  private constructor(app: Application, handlers: SceneHandlers, buildingArt: BuildingArt) {
    this.app = app;
    this.handlers = handlers;
    this.buildingArt = buildingArt;
    this.ghost.addChild(this.ghostPlate, this.ghostArt);
    this.ghost.visible = false;
    this.grid.visible = false;
    this.camera.addChild(this.terrain, this.grid, this.buildingLayer, this.selection, this.ghost);
    app.stage.addChild(this.camera);
    app.ticker.add(() => this.animate());
    this.bindInput();
  }

  static async create(host: HTMLElement, handlers: SceneHandlers): Promise<Scene> {
    const app = new Application();
    await app.init({ resizeTo: host, background: '#0b1220', antialias: true, autoDensity: true, resolution: devicePixelRatio });
    const buildingArt = await loadBuildingArt();
    host.appendChild(app.canvas);
    return new Scene(app, handlers, buildingArt);
  }

  /** Renders a building type to a data URL for the HTML build bar. */
  iconFor(type: BuildingType): Promise<string> {
    return this.app.renderer.extract.base64(this.buildingArt(type, 1));
  }

  setMap(width: number, height: number, tiles: Terrain[]): void {
    this.width = width;
    this.height = height;
    for (const chunk of this.terrain.removeChildren()) chunk.destroy();
    this.chunks = [];
    // Row by row, so mountain peaks overlap the chunk above them.
    for (let cy = 0; cy < height; cy += CHUNK) {
      for (let cx = 0; cx < width; cx += CHUNK) {
        const g = drawTerrain(width, height, tiles, cx, cy, Math.min(cx + CHUNK, width), Math.min(cy + CHUNK, height));
        this.terrain.addChild(g);
        this.chunks.push({ g, x: cx * TILE, y: cy * TILE });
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
    this.speed = speed;
    this.receivedAt = performance.now();
    const colors = new Map(players.map((p) => [p.id, p.color]));
    const seen = new Set<number>();
    for (const b of buildings) {
      seen.add(b.id);
      const color = colors.get(b.owner) ?? '#888888';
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
    }
    for (const [id, view] of this.views) {
      if (!seen.has(id)) {
        view.root.destroy({ children: true });
        this.views.delete(id);
      }
    }
    this.drawSelection();
  }

  setPlacing(type: BuildingType | null): void {
    this.placing = type;
    this.grid.visible = type !== null;
    if (type) this.ghostArt.texture = this.buildingArt(type, 1);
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
    this.selection.clear();
    const b = this.buildings.find((x) => x.id === this.selectedId);
    if (!b) return;
    this.selection
      .roundRect(b.x * TILE - 1, b.y * TILE - 1, SIZE + 2, SIZE + 2, 11)
      .stroke({ width: 3, color: 0xffffff, alpha: 0.95 });
  }

  private updateGhost(): void {
    const { placing } = this;
    const cell = this.pinned ?? this.hover;
    this.ghost.visible = placing !== null && cell !== undefined;
    if (!placing || !cell) return;
    const ok = this.handlers.canPlace(placing, cell.x, cell.y).ok;
    this.ghost.position.set(cell.x * TILE, cell.y * TILE);
    this.ghostPlate
      .clear()
      .roundRect(1, 1, SIZE - 2, SIZE - 2, 10)
      .fill({ color: ok ? 0x22c55e : 0xef4444, alpha: 0.3 })
      .stroke({ width: 2, color: ok ? 0x4ade80 : 0xf87171 });
  }

  /** Hides terrain chunks and the grid outside the screen, so big maps stay fast. */
  private cull(): void {
    const scale = this.camera.scale.x;
    const left = -this.camera.x / scale;
    const top = -this.camera.y / scale;
    const right = left + this.app.screen.width / scale;
    const bottom = top + this.app.screen.height / scale;
    const size = CHUNK * TILE;
    for (const { g, x, y } of this.chunks) {
      // Peaks reach a little into the chunk above, hence the margin.
      g.visible = x < right && x + size > left && y - TILE < bottom && y + size > top;
    }
  }

  private animate(): void {
    this.cull();
    // Game time runs `speed` times faster than real time.
    const elapsed = (performance.now() - this.receivedAt) * this.speed;
    for (const b of this.buildings) {
      const view = this.views.get(b.id);
      if (!view) continue;
      view.bar.clear();
      view.status.clear();
      if (b.type === 'warehouse') continue;
      let fraction: number;
      let color: number;
      if (b.type === 'house') {
        fraction = Math.min(1, (b.timerMs + elapsed) / HOUSE_INTERVAL_MS);
        color = b.lastMeal === 'hungry' ? 0xf87171 : b.lastMeal === 'both-kinds' ? 0xfacc15 : 0x4ade80;
        if (b.lastMeal === 'hungry') drawWarning(view.status);
      } else {
        const duration = productionMs(b.level);
        const running = !b.paused && !b.blocked;
        fraction = Math.min(1, (b.progressMs + (running ? elapsed : 0)) / duration);
        color = b.blocked ? 0xf87171 : b.paused ? 0x94a3b8 : 0x38bdf8;
        if (b.paused) drawPause(view.status);
        else if (b.blocked) drawWarning(view.status);
      }
      const x = (SIZE - BAR_W) / 2;
      view.bar.roundRect(x, SIZE - 9, BAR_W, 5, 2.5).fill({ color: 0x000000, alpha: 0.55 });
      if (fraction > 0) view.bar.roundRect(x, SIZE - 9, BAR_W * fraction, 5, 2.5).fill(color);
    }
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
  const bar = new Graphics();
  const status = new Graphics();
  root.addChild(drawPlate(new Graphics(), color), art, badge, level, bar, status);
  return { root, art, level, bar, status, key };
}

function drawPause(g: Graphics): void {
  g.circle(12, 12, 9).fill({ color: 0x0f172a, alpha: 0.85 });
  g.rect(8, 7, 3, 10).fill(0xe2e8f0).rect(13, 7, 3, 10).fill(0xe2e8f0);
}

function drawWarning(g: Graphics): void {
  g.circle(12, 12, 9).fill(0xdc2626);
  g.rect(10.5, 6, 3, 8).fill(0xffffff).circle(12, 17, 1.6).fill(0xffffff);
}

/** Open water waves run along a row for up to WAVE_RUN cells. */
const WAVE_RUN = 5;
const ROCK_LIT = 0x7b8794;
const ROCK_SHADE = 0x5f6b78;

/** Where a mountain cell's peak is: its centre x and the y of its tip. */
function peakOf(x: number, y: number): { cx: number; top: number } {
  const h = hash(x, y);
  return { cx: x * TILE + TILE / 2 + (h - 0.5) * 6, top: y * TILE - 6 - h * 6 };
}

/** The lowest point of the ridge between two neighbouring peaks in a row (x and x + 1). */
function saddleY(x: number, y: number): number {
  const a = peakOf(x, y).top;
  const b = peakOf(x + 1, y).top;
  return Math.max(a, b) + 7 + hash(x + 0.5, y) * 5;
}

/**
 * Draws the terrain of the cells from (x0, y0) up to, not including, (x1, y1).
 * Every cell only draws inside its own column, so ridges and waves that continue in
 * the next chunk meet there without a seam.
 */
function drawTerrain(width: number, height: number, tiles: Terrain[], x0: number, y0: number, x1: number, y1: number): Graphics {
  const g = new Graphics();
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
  const peaks: [number, number][] = [];

  for (let y = y0; y < y1; y++) {
    for (let x = x0; x < x1; x++) {
      const t = at(x, y);
      const px = x * TILE;
      const py = y * TILE;
      const h = hash(x, y);
      if (t === 'ocean') {
        g.rect(px, py, TILE, TILE).fill(nearLand(x, y) ? 0x2d8fc4 : h < 0.5 ? 0x1f6fa8 : 0x1d68a0);
        if (hasWave(x, y)) {
          // Each run sits at its own height; only cells of the same run join up.
          const run = runOf(x, y);
          const joins = (nx: number) => hasWave(nx, y) && runOf(nx, y) === run;
          drawWave(g, px, py + 12 + hash(run, y) * 10, joins(x - 1), joins(x + 1));
        }
        continue;
      }
      g.rect(px, py, TILE, TILE).fill(t === 'mountain' ? 0x6f7d5c : grass[Math.floor(h * grass.length)]!);
      // Sand where land meets water.
      const sand = 0xdcc58e;
      if (isWater(x, y - 1)) g.rect(px, py, TILE, 5).fill(sand);
      if (isWater(x, y + 1)) g.rect(px, py + TILE - 5, TILE, 5).fill(sand);
      if (isWater(x - 1, y)) g.rect(px, py, 5, TILE).fill(sand);
      if (isWater(x + 1, y)) g.rect(px + TILE - 5, py, 5, TILE).fill(sand);
      if (t === 'mountain') {
        // Rock down to the range below, so a chain reads as one massif.
        if (isMountain(x, y + 1)) g.rect(px, py + TILE / 2, TILE, TILE / 2).fill(ROCK_SHADE);
        peaks.push([x, y]);
      } else if (h > 0.82) g.circle(px + 8 + h * 14, py + 10 + h * 10, 1.6).fill(h > 0.93 ? 0xfde68a : 0x3f7f3d);
    }
  }
  // Peaks last, so they can overlap neighbouring cells a little. First the ridges: each
  // cell draws its half of the saddle towards a mountain neighbour in the row, the lit
  // side facing left and the shaded side facing right, like the peaks themselves.
  for (const [x, y] of peaks) {
    const px = x * TILE;
    const bottom = (y + 1) * TILE;
    const { cx, top } = peakOf(x, y);
    if (isMountain(x - 1, y)) g.poly([px, saddleY(x - 1, y), cx, top, cx, bottom, px, bottom]).fill(ROCK_LIT);
    if (isMountain(x + 1, y)) g.poly([cx, top, px + TILE, saddleY(x, y), px + TILE, bottom, cx, bottom]).fill(ROCK_SHADE);
  }
  for (const [x, y] of peaks) {
    const px = x * TILE;
    const bottom = (y + 1) * TILE;
    const { cx, top } = peakOf(x, y);
    const left = isMountain(x - 1, y) ? px : px - 4;
    const right = isMountain(x + 1, y) ? px + TILE : px + TILE + 4;
    g.poly([left, bottom, cx, top, right, bottom]).fill(ROCK_LIT);
    g.poly([cx, top, right, bottom, cx + 4, bottom]).fill(ROCK_SHADE);
    // Ridge line along the saddles, so the range has a crest.
    if (isMountain(x - 1, y)) g.moveTo(px, saddleY(x - 1, y)).lineTo(cx, top).stroke({ width: 1.5, color: 0x9aa5b1, alpha: 0.7 });
    if (isMountain(x + 1, y)) g.moveTo(cx, top).lineTo(px + TILE, saddleY(x, y)).stroke({ width: 1.5, color: 0x4b5563, alpha: 0.7 });
    g.poly([cx, top, cx + 6, top + 9, cx + 1, top + 7, cx - 5, top + 10]).fill(0xf1f5f9);
  }
  return g;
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
