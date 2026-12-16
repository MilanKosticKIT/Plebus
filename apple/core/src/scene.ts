// What client/src/scene.ts gets from main.ts, as plain data for SpriteKit: buildings with their
// bar formulas, territories, forest, ore, wild patches, area, selection and the placing ghost.
// Every part has its own version, so Swift rebuilds only what changed (the lesson of #76).
import {
  DIR_STEP,
  FOREST_WOOD,
  HOUSE_INTERVAL_MS,
  SLOW_GATHER_MS,
  TRADER_AWAY_MS,
  TRADER_DOCKED_MS,
  berthDir,
  footprintCells,
  hasBerth,
  isProducer,
  marketReach,
  meadowFactor,
  meadowFullFor,
  placementHints,
  productionMs,
  territories,
  type Building,
  type Player,
  type Terrain,
  VILLAGE_COLOR,
  VILLAGE_ID,
} from '../../../shared/src/index.ts';
import { buildingCell } from '../../../client/src/atlas.ts';
import { ATLAS_ANIMALS, SEASONS, PLANT_ROWS, SPECIES, scatterPatches, wildLayout, type PatchKind } from '../../../client/src/fields-layout.ts';
import { calm, contours, inside, signedArea, type Point } from '../../../client/src/outline.ts';
import { REGROWTH_ROWS, regrowthStage, regrowthVariant } from '../../../client/src/regrowth-stage.ts';
import type { ClientCore } from './core.ts';
import type { ForestMark, GhostView, GroundLayer, SceneBuilding, SceneView, WildSprite } from './view.ts';

/** The trader's ship or wagon comes into view this long before it arrives. */
export const SHIP_APPROACH_MS = 12_000;
/** The painted patch ground: outer, middle and inner layer, each a cell further in (drawGround). */
const GROUND_FADE = [0.4, 0.45, 0.6];
const TILE = 32;
const KINDS_WITH_GROUND: PatchKind[] = ['wheat', 'flowers', 'pasture'];


const round = (n: number) => Math.round(n * 1000) / 1000;

type Versions = SceneView['versions'];

export class SceneModel {
  private readonly c: ClientCore;
  private version = 0;
  private readonly versions: Versions = { buildings: 0, territories: 0, forest: 0, ore: 0, patches: 0, area: 0, selection: 0, placing: 0 };
  private dirty = false;
  private touched = false;
  private tiles: Terrain[] = [];
  private width = 0;
  private height = 0;
  private patchCells = new Map<number, PatchKind>();
  private keys = { territories: '', forest: '', ore: '', patches: '', area: '', selection: '', placing: '' };
  private territoryShapes: NonNullable<SceneView['territories']> = [];
  private forestMarks: ForestMark[] = [];
  private trees: NonNullable<SceneView['trees']> = [];
  private ore: NonNullable<SceneView['ore']> = [];
  private wilds: WildSprite[] = [];
  private ground: NonNullable<SceneView['ground']> = [];
  private buildings: SceneBuilding[] = [];
  private coveredTrees = new Set<number>();
  private areaView: SceneView['area'] = null;
  private selectionView: SceneView['selection'] = null;
  private placingView: SceneView['placing'] = null;

  constructor(c: ClientCore) {
    this.c = c;
  }

  /** Something that may change area, selection or ghost happened: recompute them at the next commit. */
  touch(): void {
    this.touched = true;
  }

  resetTerritories(): void {
    this.keys.territories = '';
  }

  /** The map's tiles as they came from the server: one character per cell. */
  private tilesRaw = '';

  tilesText(): string {
    return this.tilesRaw;
  }

  setMap(tiles: string): void {
    const { world } = this.c;
    this.tilesRaw = tiles;
    this.tiles = world.tiles;
    this.width = world.width;
    this.height = world.height;
    this.patchCells = scatterPatches(world.width, world.height, world.tiles);
    this.keys = { territories: '', forest: '', ore: '', patches: '', area: '', selection: '', placing: '' };
    this.buildings = [];
    this.coveredTrees = new Set();
    this.bump('buildings');
    this.updateParts();
  }

  /** A new state arrived (scene.setState, setForest, setOre, showTerritories). */
  setState(): void {
    this.buildings = this.c.world.buildings.map((b) => this.building(b));
    this.bump('buildings');
    this.updateParts();
  }

  /** Called at the end of every core call: true when Swift should fetch scene(). */
  commit(): boolean {
    if (this.touched) {
      this.touched = false;
      this.updateOverlays();
    }
    const changed = this.dirty;
    this.dirty = false;
    return changed;
  }

  private bump(part: keyof Versions): void {
    this.versions[part]++;
    this.version++;
    this.dirty = true;
  }

  private updateParts(): void {
    this.updateCovered();
    this.updateTerritories();
    this.updateForest();
    this.updateOre();
    this.updatePatches();
    this.updateOverlays();
  }

  private updateOverlays(): void {
    this.updateArea();
    this.updateSelection();
    this.updatePlacing();
  }

  /** The scene; parts whose version Swift already has (`known`) are null. */
  view(known?: Partial<Versions>): SceneView {
    const { c } = this;
    const fresh = (part: keyof Versions) => known?.[part] !== this.versions[part];
    return {
      version: this.version,
      versions: { ...this.versions },
      myId: c.myId ?? null,
      width: this.width,
      height: this.height,
      buildings: this.buildings,
      territories: fresh('territories') ? this.territoryShapes : null,
      forest: fresh('forest') ? this.forestMarks : null,
      trees: fresh('forest') ? this.trees : null,
      ore: fresh('ore') ? this.ore : null,
      wilds: fresh('patches') ? this.wilds : null,
      ground: fresh('patches') ? this.ground : null,
      area: this.areaView,
      selection: this.selectionView,
      placing: this.placingView,
      pace: c.pace(),
      at: c.receivedAt,
    };
  }

  // --- buildings (createBuildingView, barFor, animateTrader) ---

  private player(id: string): Player | undefined {
    return this.c.world.players.find((p) => p.id === id);
  }

  private building(b: Building): SceneBuilding {
    const color = this.player(b.owner)?.color ?? (b.owner === VILLAGE_ID ? VILLAGE_COLOR : '#888888');
    const cell = buildingCell(b.type, b.level);
    const view: SceneBuilding = {
      id: b.id,
      type: b.type,
      level: b.level,
      x: b.x,
      y: b.y,
      color,
      key: `${b.type}|${color}`,
      art: { file: cell.file, col: cell.col, row: cell.row },
      bar: null,
      status: null,
      trader: null,
      berth: null,
    };
    // The NPC village (#24) stands still: no progress bars.
    if (b.type === 'warehouse' || b.type === 'library' || b.owner === VILLAGE_ID) return view;
    if (b.type === 'house') {
      view.bar = {
        a: b.timerMs / HOUSE_INTERVAL_MS,
        b: 1 / HOUSE_INTERVAL_MS,
        color: b.lastMeal === 'hungry' ? '#f87171' : b.lastMeal === 'both-kinds' ? '#facc15' : '#4ade80',
      };
      view.status = b.lastMeal === 'hungry' ? 'warning' : null;
      return view;
    }
    if (b.type === 'harbor' || b.type === 'caravan') {
      view.berth = this.traderSide(b);
      const trader = this.player(b.owner)?.traders[b.type];
      if (!trader) return view;
      view.trader = { docked: trader.docked, timerMs: trader.timerMs, approachMs: SHIP_APPROACH_MS };
      view.bar = trader.docked
        ? { a: trader.timerMs / TRADER_DOCKED_MS, b: -1 / TRADER_DOCKED_MS, color: '#facc15' }
        : { a: 1 - trader.timerMs / TRADER_AWAY_MS, b: 1 / TRADER_AWAY_MS, color: '#94a3b8' };
      return view;
    }
    if (!isProducer(b)) return view;
    const duration = productionMs(b.type, b.level);
    const running = !b.paused && !b.unpaid && !b.blocked && !b.starved && !b.plantingMs;
    const batch = b.type === 'woodcutter' && b.slow ? SLOW_GATHER_MS : duration;
    // Orchards and sheep farms run as fast as their meadow allows (#42).
    const meadowPace = b.meadow !== undefined ? meadowFactor(b.meadow, meadowFullFor(this.player(b.owner)?.research ?? [])) : 1;
    const stuck = b.blocked || b.starved || b.unpaid || b.noOre || b.meadow === 0;
    view.bar = {
      a: b.progressMs / batch,
      // t is game time already (real time × speed); the browser's `elapsed` likewise.
      b: running ? meadowPace / batch : 0,
      color: stuck ? '#f87171' : b.paused ? '#94a3b8' : '#38bdf8',
    };
    view.status = b.paused ? 'pause' : stuck ? 'warning' : null;
    return view;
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

  // --- trees, forest, ore ---

  private updateCovered(): void {
    const covered = new Set<number>();
    for (const b of this.c.world.buildings) for (const [x, y] of footprintCells(b)) covered.add(y * this.width + x);
    this.coveredTrees = covered;
  }

  private woodAt(cell: number): number {
    return this.c.world.forest[cell]?.wood ?? (this.tiles[cell] === 'forest' ? FOREST_WOOD : 0);
  }

  private updateForest(): void {
    const { forest } = this.c.world;
    const covered = this.coveredTrees;
    const key =
      Object.entries(forest)
        .map(([cell, e]) => `${cell}:${covered.has(Number(cell)) ? 'c' : e.plantMs !== undefined ? `p${regrowthStage(e, true)}` : e.wood}`)
        .join(',') + `|${[...covered].filter((cell) => this.tiles[cell] === 'forest').join(',')}`;
    if (key === this.keys.forest) return;
    this.keys.forest = key;
    // Map trees: hidden under buildings, on bare cells, and where painted regrowth shows; thinner with less wood (updateTree).
    const cells = new Set([...Object.keys(forest).map(Number), ...covered]);
    this.trees = [...cells]
      .filter((cell) => this.tiles[cell] === 'forest')
      .sort((a, b) => a - b)
      .map((cell) => {
        const wood = this.woodAt(cell);
        const entry = forest[cell];
        const painted = entry !== undefined && regrowthStage(entry, true) !== undefined;
        return { cell, visible: wood > 0 && !covered.has(cell) && !painted, factor: wood >= 6 ? 1 : wood >= 3 ? 0.82 : 0.64 };
      })
      .filter((t) => !t.visible || t.factor !== 1);
    // Painted regrowth on every changed cell (placeRegrowth); the shapes of setForest as fallback.
    this.forestMarks = [];
    for (const [k, entry] of Object.entries(forest)) {
      const cell = Number(k);
      if (covered.has(cell)) continue;
      const stage = regrowthStage(entry, this.tiles[cell] === 'forest');
      const shape: ForestMark['shape'] =
        entry.plantMs !== undefined ? 'seedlings' : entry.wood <= 0 ? 'stumps' : this.tiles[cell] !== 'forest' ? 'young' : null;
      if (!stage && !shape) continue;
      this.forestMarks.push({
        cell,
        art: stage ? { file: 'medieval-forest-regrowth.webp', col: regrowthVariant(cell), row: REGROWTH_ROWS[stage] } : null,
        shape,
        wood: entry.wood,
      });
    }
    this.bump('forest');
  }

  private updateOre(): void {
    const ore = this.c.world.ore ?? {};
    const key = Object.entries(ore).map(([cell, iron]) => `${cell}${iron > 0 ? '+' : '-'}`).join(',');
    if (key === this.keys.ore) return;
    this.keys.ore = key;
    this.ore = Object.entries(ore).map(([cell, iron]) => ({ cell: Number(cell), full: iron > 0, variant: Number(cell) % 4 }));
    this.bump('ore');
  }

  // --- territories (showTerritories, setTerritories) ---

  private updateTerritories(): void {
    const { world, myId } = this.c;
    const areas = territories(world);
    const key = [...areas].map(([id, cells]) => `${id}:${cells.size}`).join('|') + `@${world.nextId}/${myId}`;
    if (key === this.keys.territories) return;
    this.keys.territories = key;
    this.territoryShapes = [...areas].map(([id, cells]) => {
      const loops = contours(cells, this.width).map((loop) => calm(loop).map(([x, y]) => [round(x), round(y)] as [number, number]));
      return {
        color: id === VILLAGE_ID ? VILLAGE_COLOR : (world.players.find((p) => p.id === id)?.color ?? '#ffffff'),
        own: id === myId,
        loops,
        outer: loops.map((l) => signedArea(l) > 0),
      };
    });
    this.bump('territories');
  }

  // --- wild patches (drawPatches, drawGround, placeWild) ---

  private updatePatches(): void {
    const { forest } = this.c.world;
    const hidden = (cell: number) => this.coveredTrees.has(cell) || forest[cell] !== undefined;
    const key = [...this.patchCells.keys()].filter(hidden).join(',');
    if (key === this.keys.patches && this.wilds.length + this.ground.length > 0) return;
    this.keys.patches = key;
    const w = this.width;
    const wilds: WildSprite[] = [];
    // The animal pictures per species: the main atlas's four, then six per species (loadWildArt).
    const animalCells = SPECIES.map((_, species) => [
      ...ATLAS_ANIMALS.flatMap((s, col) => (s === species ? [{ file: `${SEASONS[0]}.webp`, col, row: 3 }] : [])),
      ...[0, 1, 2, 3, 4, 5].map((col) => ({ file: 'medieval-wilds-animals.webp', col, row: species })),
    ]);
    for (const [cell, kind] of this.patchCells) {
      if (hidden(cell)) continue;
      const x = cell % w;
      const y = Math.floor(cell / w);
      const same = (n: number, inRow: boolean) => (!inRow || Math.floor(n / w) === y) && this.patchCells.get(n) === kind && !hidden(n);
      const edge = !same(cell - w, false) || !same(cell + w, false) || !same(cell - 1, true) || !same(cell + 1, true);
      for (const item of wildLayout(kind, x * TILE, y * TILE, cell, edge, SEASONS.length, (s) => animalCells[s]!.length)) {
        const art =
          item.what === 'plant'
            ? { file: `${SEASONS[item.season]}.webp`, col: item.index, row: PLANT_ROWS[kind] }
            : animalCells[item.species]![item.pose]!;
        wilds.push({ art, x: round(item.x), y: round(item.y), size: item.size, flipX: item.flipX, anchorY: 152 / 160 });
      }
    }
    this.wilds = wilds;
    this.ground = KINDS_WITH_GROUND.map((kind) => ({ kind, file: `ground-${kind}.webp`, layers: this.groundLayers(kind, hidden) }));
    this.bump('patches');
  }

  /** scene.ts drawGround: three layers, each a cell further inside, outer loops with their holes. */
  private groundLayers(kind: PatchKind, hidden: (cell: number) => boolean): GroundLayer[] {
    const w = this.width;
    const layers: GroundLayer[] = [];
    let cells = new Set([...this.patchCells].filter(([cell, k]) => k === kind && !hidden(cell)).map(([cell]) => cell));
    for (const alpha of GROUND_FADE) {
      if (!cells.size) break;
      const loops = contours(cells, w).map((loop) => ({ outer: signedArea(loop) > 0, points: calm(loop).map(([x, y]) => [round(x), round(y)] as Point) }));
      const shapes = loops
        .filter((l) => l.outer)
        .map((l) => ({
          outer: l.points as [number, number][],
          // Meadow inside a patch (a hole) stays meadow.
          holes: loops.filter((h) => !h.outer && inside(h.points[0]!, l.points)).map((h) => h.points as [number, number][]),
        }));
      layers.push({ alpha, shapes });
      // The next layer one cell further inside.
      cells = new Set([...cells].filter((c) => cells.has(c - w) && cells.has(c + w) && c % w > 0 && cells.has(c - 1) && c % w < w - 1 && cells.has(c + 1)));
    }
    return layers;
  }

  // --- area, selection, ghost ---

  private updateArea(): void {
    const area = this.c.screen === 'game' ? this.c.area() : null;
    const key = area ? `${area.plant}|${area.cells.join(',')}` : '';
    if (key === this.keys.area) return;
    this.keys.area = key;
    this.areaView = area;
    this.bump('area');
  }

  private updateSelection(): void {
    const b = this.c.selected();
    // Around the whole footprint, a berth included.
    const cells = b ? footprintCells(b) : [];
    const key = cells.join(';');
    if (key === this.keys.selection) return;
    this.keys.selection = key;
    if (!b) this.selectionView = null;
    else {
      const xs = cells.map(([x]) => x);
      const ys = cells.map(([, y]) => y);
      this.selectionView = { x0: Math.min(...xs), y0: Math.min(...ys), x1: Math.max(...xs), y1: Math.max(...ys) };
    }
    this.bump('selection');
  }

  private updatePlacing(): void {
    const { c } = this;
    const placing = c.screen === 'game' ? c.placing : null;
    // A finger has no hover: the ghost stands on the tapped spot, or under a long press.
    const cell = c.pending ?? (c.pressing ? c.hoverCell : undefined);
    let ghost: GhostView | null = null;
    if (placing && cell) {
      const ok = c.canPlace(placing, cell.x, cell.y).ok;
      const dir = hasBerth(placing) ? berthDir(c.world, placing, cell.x, cell.y) : undefined;
      const hints =
        (placing === 'market' || placing === 'chapel') && c.myId
          ? marketReach(c.world, c.myId, cell.x, cell.y, placing).houses.flatMap((h) => footprintCells(h).map(([hx, hy]) => ({ x: hx, y: hy, ok: true })))
          : placementHints(c.world, placing, cell.x, cell.y);
      const art = buildingCell(placing, 1);
      ghost = {
        x: cell.x,
        y: cell.y,
        ok,
        berth: dir ? DIR_STEP[dir] : null,
        hints: hints.map((h) => ({ dx: h.x - cell.x, dy: h.y - cell.y, ok: h.ok })),
        art: { file: art.file, col: art.col, row: art.row },
      };
    }
    const view = placing ? { type: placing, ghost } : null;
    const key = JSON.stringify(view);
    if (key === this.keys.placing) return;
    this.keys.placing = key;
    this.placingView = view;
    this.bump('placing');
  }
}

