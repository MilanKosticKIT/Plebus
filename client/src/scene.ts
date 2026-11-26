import { Application, Container, Graphics, Text } from 'pixi.js';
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
import { TILE, drawBuildingArt, drawPlate } from './art.ts';

const SIZE = TILE * FOOTPRINT;
const BAR_W = 44;

/** Cheap deterministic hash in [0, 1) for per-tile variation. */
function hash(x: number, y: number): number {
  const h = Math.sin(x * 127.1 + y * 311.7) * 43758.5453;
  return h - Math.floor(h);
}

interface BuildingView {
  root: Container;
  level: Text;
  bar: Graphics;
  status: Graphics;
  key: string;
}

export interface SceneHandlers {
  /** Left click on a cell (top-left of the footprint when placing). */
  onClick(x: number, y: number): void;
  /** Right click without dragging. */
  onCancel(): void;
  /** Pointer moved over a cell; undefined when it left the map. */
  onHover(x: number | undefined, y: number | undefined, clientX: number, clientY: number): void;
  canPlace(type: BuildingType, x: number, y: number): Result;
}

export class Scene {
  private readonly app: Application;
  private readonly handlers: SceneHandlers;
  private readonly camera = new Container();
  private readonly terrain = new Container();
  private readonly grid = new Graphics();
  private readonly buildingLayer = new Container();
  private readonly selection = new Graphics();
  private readonly ghost = new Container();
  private readonly ghostPlate = new Graphics();
  private ghostArt = new Graphics();
  private readonly views = new Map<number, BuildingView>();
  private buildings: Building[] = [];
  private receivedAt = 0;
  private width = 0;
  private height = 0;
  private placing: BuildingType | null = null;
  private selectedId: number | null = null;
  private hover: { x: number; y: number } | undefined;

  private constructor(app: Application, handlers: SceneHandlers) {
    this.app = app;
    this.handlers = handlers;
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
    host.appendChild(app.canvas);
    return new Scene(app, handlers);
  }

  /** Renders a building type to a data URL for the HTML build bar. */
  async iconFor(type: BuildingType): Promise<string> {
    const g = drawBuildingArt(new Graphics(), type);
    const url = await this.app.renderer.extract.base64({ target: g, resolution: 2 });
    g.destroy();
    return url;
  }

  setMap(width: number, height: number, tiles: Terrain[]): void {
    this.width = width;
    this.height = height;
    this.terrain.removeChildren().forEach((c) => c.destroy());
    this.terrain.addChild(drawTerrain(width, height, tiles));
    this.terrain.cacheAsTexture({ resolution: 2 });
    this.grid.clear();
    for (let x = 0; x <= width; x++) this.grid.moveTo(x * TILE, 0).lineTo(x * TILE, height * TILE);
    for (let y = 0; y <= height; y++) this.grid.moveTo(0, y * TILE).lineTo(width * TILE, y * TILE);
    this.grid.stroke({ width: 1, color: 0xffffff, alpha: 0.08 });
    this.fitToScreen();
  }

  setState(players: Player[], buildings: Building[]): void {
    this.buildings = buildings;
    this.receivedAt = performance.now();
    const colors = new Map(players.map((p) => [p.id, p.color]));
    const seen = new Set<number>();
    for (const b of buildings) {
      seen.add(b.id);
      const color = colors.get(b.owner) ?? '#888888';
      const key = `${b.type}|${color}`;
      let view = this.views.get(b.id);
      if (view && view.key !== key) {
        view.root.destroy({ children: true });
        view = undefined;
      }
      if (!view) {
        view = createBuildingView(b.type, color, key);
        view.root.position.set(b.x * TILE, b.y * TILE);
        this.buildingLayer.addChild(view.root);
        this.views.set(b.id, view);
      }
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
    this.ghostArt.destroy();
    this.ghostArt = type ? drawBuildingArt(new Graphics(), type) : new Graphics();
    this.ghostArt.alpha = 0.7;
    this.ghost.addChild(this.ghostArt);
    this.updateGhost();
  }

  setSelected(id: number | null): void {
    this.selectedId = id;
    this.drawSelection();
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
    const { placing, hover } = this;
    this.ghost.visible = placing !== null && hover !== undefined;
    if (!placing || !hover) return;
    const ok = this.handlers.canPlace(placing, hover.x, hover.y).ok;
    this.ghost.position.set(hover.x * TILE, hover.y * TILE);
    this.ghostPlate
      .clear()
      .roundRect(1, 1, SIZE - 2, SIZE - 2, 10)
      .fill({ color: ok ? 0x22c55e : 0xef4444, alpha: 0.3 })
      .stroke({ width: 2, color: ok ? 0x4ade80 : 0xf87171 });
  }

  private animate(): void {
    const elapsed = performance.now() - this.receivedAt;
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

  private fitToScreen(): void {
    const { width: w, height: h } = this.app.screen;
    const scale = Math.min(w / (this.width * TILE), (h - 180) / (this.height * TILE)) * 0.95;
    this.camera.scale.set(Math.max(0.3, scale));
    this.camera.position.set(
      (w - this.width * TILE * this.camera.scale.x) / 2,
      (h - this.height * TILE * this.camera.scale.y) / 2 + 20,
    );
  }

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

  private bindInput(): void {
    const canvas = this.app.canvas;
    let drag: { x: number; y: number; camX: number; camY: number; moved: boolean; button: number } | undefined;

    canvas.addEventListener('contextmenu', (e) => e.preventDefault());
    canvas.addEventListener('pointerdown', (e) => {
      canvas.setPointerCapture(e.pointerId);
      drag = { x: e.clientX, y: e.clientY, camX: this.camera.x, camY: this.camera.y, moved: false, button: e.button };
    });
    canvas.addEventListener('pointermove', (e) => {
      if (drag) {
        const dx = e.clientX - drag.x;
        const dy = e.clientY - drag.y;
        if (Math.hypot(dx, dy) > 5) drag.moved = true;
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
      if (!drag) return;
      const { moved, button } = drag;
      drag = undefined;
      if (moved) return;
      if (button === 2) this.handlers.onCancel();
      if (button !== 0) return;
      const cell = this.toCell(e.clientX, e.clientY);
      if (cell) this.handlers.onClick(cell.x, cell.y);
    });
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
        const px = e.clientX - rect.left;
        const py = e.clientY - rect.top;
        const old = this.camera.scale.x;
        const next = Math.min(3, Math.max(0.3, old * Math.pow(1.0015, -e.deltaY)));
        this.camera.scale.set(next);
        this.camera.position.set(px - ((px - this.camera.x) * next) / old, py - ((py - this.camera.y) * next) / old);
      },
      { passive: false },
    );
  }
}

function createBuildingView(type: BuildingType, color: string, key: string): BuildingView {
  const root = new Container();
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
  root.addChild(drawPlate(new Graphics(), color), drawBuildingArt(new Graphics(), type), badge, level, bar, status);
  return { root, level, bar, status, key };
}

function drawPause(g: Graphics): void {
  g.circle(12, 12, 9).fill({ color: 0x0f172a, alpha: 0.85 });
  g.rect(8, 7, 3, 10).fill(0xe2e8f0).rect(13, 7, 3, 10).fill(0xe2e8f0);
}

function drawWarning(g: Graphics): void {
  g.circle(12, 12, 9).fill(0xdc2626);
  g.rect(10.5, 6, 3, 8).fill(0xffffff).circle(12, 17, 1.6).fill(0xffffff);
}

function drawTerrain(width: number, height: number, tiles: Terrain[]): Graphics {
  const g = new Graphics();
  const at = (x: number, y: number): Terrain => tiles[y * width + x] ?? 'ocean';
  const isWater = (x: number, y: number) => x < 0 || y < 0 || x >= width || y >= height || at(x, y) === 'ocean';
  const nearLand = (x: number, y: number) => {
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) if (!isWater(x + dx, y + dy)) return true;
    return false;
  };
  const grass = [0x4d9a4a, 0x53a14f, 0x5aa955];
  const peaks: [number, number][] = [];

  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const t = at(x, y);
      const px = x * TILE;
      const py = y * TILE;
      const h = hash(x, y);
      if (t === 'ocean') {
        g.rect(px, py, TILE, TILE).fill(nearLand(x, y) ? 0x2d8fc4 : h < 0.5 ? 0x1f6fa8 : 0x1d68a0);
        if (h > 0.7) {
          g.moveTo(px + 6, py + 16).quadraticCurveTo(px + 11, py + 12, px + 16, py + 16);
          g.quadraticCurveTo(px + 21, py + 20, px + 26, py + 16).stroke({ width: 1.5, color: 0xffffff, alpha: 0.18 });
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
      if (t === 'mountain') peaks.push([x, y]);
      else if (h > 0.82) g.circle(px + 8 + h * 14, py + 10 + h * 10, 1.6).fill(h > 0.93 ? 0xfde68a : 0x3f7f3d);
    }
  }
  // Peaks last, so they can overlap neighbouring cells a little.
  for (const [x, y] of peaks) {
    const px = x * TILE;
    const py = y * TILE;
    const h = hash(x, y);
    const top = py - 6 - h * 6;
    const cx = px + TILE / 2 + (h - 0.5) * 6;
    g.poly([px - 4, py + TILE, cx, top, px + TILE + 4, py + TILE]).fill(0x7b8794);
    g.poly([cx, top, px + TILE + 4, py + TILE, cx + 4, py + TILE]).fill(0x5f6b78);
    g.poly([cx, top, cx + 6, top + 9, cx + 1, top + 7, cx - 5, top + 10]).fill(0xf1f5f9);
  }
  return g;
}
