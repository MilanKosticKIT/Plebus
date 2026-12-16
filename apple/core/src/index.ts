// Bundle entry for JavaScriptCore: defines globalThis.PlebusCore. Every function takes and
// returns strings and numbers only (JSON for objects), so the Swift bridge stays simple.
import { artCatalog } from './art.ts';
import { ClientCore } from './core.ts';
import type { CoreEvent } from './events.ts';
import type { InitData, SceneView, TerrainView } from './view.ts';

let core: ClientCore | undefined;

function need(): ClientCore {
  if (!core) throw new Error('PlebusCore.create was not called');
  return core;
}

const json = (value: unknown) => JSON.stringify(value);

export const PlebusCore = {
  create(init: string): void {
    core = new ClientCore(JSON.parse(init) as InitData);
  },
  server(raw: string, now: number): string {
    return json(need().server(raw, now));
  },
  event(e: string, now: number): string {
    return json(need().event(JSON.parse(e) as CoreEvent, now));
  },
  connection(online: boolean, now: number): string {
    return json(need().connection(online, now));
  },
  view(now: number): string {
    return json(need().view(now));
  },
  /** `known`: the SceneView.versions Swift already has ('' for none); unchanged heavy parts come back null. */
  scene(known: string): string {
    return json(need().scene.view(known ? (JSON.parse(known) as SceneView['versions']) : undefined));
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
