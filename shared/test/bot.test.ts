import { describe, expect, it } from 'vitest';
import { botTurn, createBot } from '../src/bot.ts';
import { addPlayer, advance, territories, type Terrain, type World } from '../src/index.ts';

/**
 * 70 × 30 cells: meadow with forest and mountains around the start on the left (what a main
 * base needs) and a lake only far to the right, out of reach of the starting territory.
 */
function farLake(): World {
  const width = 70;
  const height = 30;
  const tiles: Terrain[] = [];
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      let t: Terrain = 'grass';
      if (x >= 2 && x <= 8 && y >= 4 && y <= 12) t = 'forest';
      if (x >= 12 && x <= 14 && y >= 20 && y <= 22) t = 'mountain';
      if (x >= 55 && x <= 62 && y >= 10 && y <= 18) t = x === 55 || x === 62 || y === 10 || y === 18 ? 'shallow' : 'ocean';
      tiles.push(t);
    }
  }
  return {
    settings: { seed: 1, mapType: 'land', mapSize: 'small', start: 'much', peopleGoal: 0, goldGoal: 0 },
    speed: 1,
    width,
    height,
    tiles,
    time: 0,
    nextId: 1,
    players: [],
    buildings: [],
    winner: null,
    forest: {},
  };
}

describe('bot and territory', () => {
  it('starts with its main base, grows its territory towards the water it needs, then builds a fishery there', () => {
    const world = farLake();
    const player = addPlayer(world, 'bot', 'Bot', '#f5a524');
    player.stock.stone = 400;
    player.stock.wood = 400;
    player.stock.money = 2000;
    const bot = createBot('bot');
    for (let t = 0; t < 60 * 60 && !world.buildings.some((b) => b.type === 'fishery'); t++) {
      if (t % 5 === 0) botTurn(world, bot);
      // Keep it supplied: this test is about where it builds, not about its economy.
      player.stock.stone = Math.max(player.stock.stone, 200);
      player.stock.wood = Math.max(player.stock.wood, 200);
      player.stock.money = Math.max(player.stock.money, 500);
      advance(world, 1000);
    }
    expect(world.buildings[0]).toMatchObject({ type: 'warehouse', main: true });
    const fishery = world.buildings.find((b) => b.type === 'fishery');
    expect(fishery, 'a fishery within an hour').toBeDefined();
    expect(fishery!.x).toBeGreaterThan(45);
    const warehouses = world.buildings.filter((b) => b.type === 'warehouse');
    expect(warehouses.length).toBeGreaterThanOrEqual(3);
    // Every building stands inside the bot's territory.
    const own = territories(world).get('bot')!;
    for (const b of world.buildings) expect(own.has(b.y * world.width + b.x)).toBe(true);
  });
});
