// Helpers for tests about other rules than the ones they bypass.
import { EXPERIENCE_MS, LIBRARY_LEVELS, build as buildRaw, costFor, upgrade as upgradeRaw, type BuildingType, type House, type Resource, type Result, type World } from '../src/index.ts';

/**
 * Upgrades like the game, but a producer counts as experienced (#113) and the library finds
 * the residents its next level needs in a house off the map, removed again right after.
 * Tests of experience and of the library's residents use the real `upgrade`.
 */
export function upgrade(world: World, playerId: string, buildingId: number, free = false): Result {
  const building = world.buildings.find((b) => b.id === buildingId);
  if (building && 'progressMs' in building) building.workedMs = EXPERIENCE_MS;
  if (building?.type !== 'library') return upgradeRaw(world, playerId, buildingId, free);
  const residents = LIBRARY_LEVELS[building.level + 1]?.residents ?? 0;
  const house: House = { id: -1, owner: playerId, type: 'house', x: -10, y: -10, level: 1, residents, timerMs: 0, lastMeal: 'none' };
  world.buildings.push(house);
  try {
    return upgradeRaw(world, playerId, buildingId, free);
  } finally {
    world.buildings.splice(world.buildings.indexOf(house), 1);
  }
}

/** Builds like the game, with its cost added to the stock first: the stock stays what the test set. */
export function buildPaid(world: World, playerId: string, type: BuildingType, x: number, y: number): Result {
  const player = world.players.find((p) => p.id === playerId)!;
  for (const [r, n] of Object.entries(costFor(type, 1)) as [Resource, number][]) player.stock[r] += n;
  return buildRaw(world, playerId, type, x, y);
}
