// A player's economy at this moment, for the statistics view: what the buildings make and
// use per minute of game time, and what holds them back. Read-only; the simulation itself
// is in rules.ts.
import { FOOD_PER_RESIDENT, HOUSE_INTERVAL_MS, HOUSE_NEEDS, RECIPES, SLOW_GATHER_MS, productionMs, upkeepFor } from './config.ts';
import { meadowFactor, meadowFullFor, usesMeadow } from './forest.ts';
import { houseTax, population, storageCapacity } from './rules.ts';
import { BUILDING_TYPES, RESOURCES, type BuildingType, type Resource, type World } from './types.ts';

const MINUTE_MS = 60_000;

export interface Flow {
  /** Units per minute of game time from running producers, or money from houses. */
  produced: number;
  /** Units per minute eaten by houses or used up by workshops. */
  consumed: number;
}

export interface Economy {
  flows: Record<Resource, Flow>;
  residents: number;
  capacity: number;
  /** Buildings of each type and the sum of their levels. */
  buildings: Record<BuildingType, { count: number; levels: number }>;
  /** Producers waiting for storage space. */
  blocked: number;
  /** Workshops waiting for their ingredients. */
  starved: number;
  paused: number;
  /** Houses that did not get enough food at their last meal. */
  hungry: number;
  /** Buildings whose last upkeep could not be paid. */
  unpaid: number;
}

export function economy(world: World, playerId: string): Economy {
  const flows = Object.fromEntries(RESOURCES.map((r) => [r, { produced: 0, consumed: 0 }])) as Record<Resource, Flow>;
  const buildings = Object.fromEntries(BUILDING_TYPES.map((t) => [t, { count: 0, levels: 0 }])) as Economy['buildings'];
  let blocked = 0;
  let starved = 0;
  let paused = 0;
  let hungry = 0;
  let unpaid = 0;
  const meals = MINUTE_MS / HOUSE_INTERVAL_MS;
  const research = world.players.find((p) => p.id === playerId)?.research ?? [];

  for (const b of world.buildings) {
    if (b.owner !== playerId) continue;
    buildings[b.type].count++;
    buildings[b.type].levels += b.level;
    // Upkeep is money spent every minute; paused producers cost nothing.
    if (!('paused' in b && b.paused)) flows.money.consumed += upkeepFor(research, b.type, b.level);
    if (b.unpaid) unpaid++;
    if (b.type === 'warehouse' || b.type === 'library' || b.type === 'harbor' || b.type === 'caravan' || b.type === 'market' || b.type === 'chapel') continue;
    if (b.type === 'house') {
      const n = b.residents;
      if (b.lastMeal === 'hungry') {
        hungry++;
        continue;
      }
      // Residents eat fish and bread half and half when they can (rules.ts, feedHouse).
      const food = n * FOOD_PER_RESIDENT * meals;
      flows.fish.consumed += food / 2;
      flows.bread.consumed += food / 2;
      const met = b.needsMet ?? Math.min(b.level, 2);
      flows.money.produced += n * houseTax(met, b.lastMeal === 'both-kinds') * meals;
      for (let level = 3; level <= met; level++) {
        for (const [resource, rate] of Object.entries(HOUSE_NEEDS[level]?.goods ?? {}) as [Resource, number][]) {
          flows[resource].consumed += n * rate * meals;
        }
      }
      continue;
    }
    if (b.paused) paused++;
    else if (b.unpaid) continue;
    else if (b.blocked) blocked++;
    else if (b.noOre) starved++;
    else if (b.starved) starved++;
    else {
      const recipe = RECIPES[b.type];
      // Without forest in reach a woodcutter only gathers slowly.
      const batchMs = b.type === 'woodcutter' && b.slow ? SLOW_GATHER_MS : productionMs(b.type, b.level);
      // Orchards and sheep farms as fast as their meadow allows (#42).
      const meadow = usesMeadow(b.type) && b.meadow !== undefined ? meadowFactor(b.meadow, meadowFullFor(research)) : 1;
      const batches = b.type === 'woodcutter' && b.plantingMs ? 0 : (MINUTE_MS / batchMs) * meadow;
      flows[recipe.output].produced += batches * recipe.amount;
      for (const [r, n] of Object.entries(recipe.inputs) as [Resource, number][]) flows[r].consumed += batches * n;
    }
  }

  return {
    flows,
    residents: population(world, playerId),
    capacity: storageCapacity(world, playerId),
    buildings,
    blocked,
    starved,
    paused,
    hungry,
    unpaid,
  };
}
