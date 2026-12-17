// Bundle entry for JavaScriptCore: defines globalThis.PlebusCore. Every function takes and
// returns strings and numbers only (JSON for objects), so the Swift bridge stays simple.
import { artCatalog } from './art.ts';
import { ClientCore } from './core.ts';
import type { CoreEvent } from './events.ts';
import type { InitData, Output, SceneView, TerrainView } from './view.ts';

let core: ClientCore | undefined;
/** The scene versions Swift has: what this entry last handed out (scene() or an output). */
let sceneHas: SceneView['versions'] | undefined;

function need(): ClientCore {
  if (!core) throw new Error('PlebusCore.create was not called');
  return core;
}

const json = (value: unknown) => JSON.stringify(value);

/** One round trip (#103): the changed view and scene delta travel inside the output. */
function withViews(out: Output, now: number): string {
  const c = need();
  if (out.terrainChanged) sceneHas = undefined;
  if (out.viewChanged) out.view = c.view(now);
  if (out.sceneChanged || out.terrainChanged) {
    out.scene = c.scene.view(sceneHas);
    sceneHas = out.scene.versions;
  }
  return json(out);
}

export const PlebusCore = {
  create(init: string): void {
    core = new ClientCore(JSON.parse(init) as InitData);
    sceneHas = undefined;
  },
  server(raw: string, now: number): string {
    return withViews(need().server(raw, now), now);
  },
  event(e: string, now: number): string {
    return withViews(need().event(JSON.parse(e) as CoreEvent, now), now);
  },
  connection(online: boolean, now: number): string {
    return withViews(need().connection(online, now), now);
  },
  view(now: number): string {
    return json(need().view(now));
  },
  /** `known`: the SceneView.versions Swift already has ('' for none); unchanged heavy parts come back null. */
  scene(known: string): string {
    const view = need().scene.view(known ? (JSON.parse(known) as SceneView['versions']) : undefined);
    sceneHas = view.versions;
    return json(view);
  },
  terrain(): string {
    const c = need();
    const { world } = c;
    const view: TerrainView = { key: c.terrainKey, width: world.width, height: world.height, tiles: c.scene.tilesText(), seed: world.settings.seed };
    return json(view);
  },
  art(): string {
    return json(artCatalog());
  },
};

(globalThis as unknown as { PlebusCore: typeof PlebusCore }).PlebusCore = PlebusCore;
