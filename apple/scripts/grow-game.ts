// A grown game for checking the app's late screens (research book, market, village trader,
// Upgrade free) without touching a game on dev or prod. The balancing bot plays until it has a
// library, a market and a trade post, then the save goes into <data dir>/running/ for a local
// server; the player "Pruefer" gets full village reputation and 5000 money.
//
//   node apple/scripts/grow-game.ts /tmp/plebus-data
//   PORT=8090 HOST=127.0.0.1 DATA_DIR=/tmp/plebus-data node server/src/main.ts
//   xcrun simctl launch booted ch.milan-kostic.plebus -plebus.url ws://127.0.0.1:8090/ws
//
// The app resumes with token "pruefer-local-token" (game id below) once it is in its stored
// sessions (`plebus.known` and `plebus.current` in the simulator's defaults, JSON data).
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { botTurn, createBot } from '../../shared/src/bot.ts';
import { DEFAULT_SETTINGS, addPlayer, advance, createWorld, population, type GameSettings } from '../../shared/src/index.ts';
import { addReputation } from '../../shared/src/village-trade.ts';
import { placeVillage } from '../../shared/src/village.ts';

const dataDir = process.argv[2] ?? 'data-grown';
export const GAME_ID = '0f0f0f0f-1111-4222-8333-444455556666';
export const TOKEN = 'pruefer-local-token';

const settings: GameSettings = { ...DEFAULT_SETTINGS, seed: 4242, mapType: 'island', mapSize: 'medium', start: 'middle', peopleGoal: 0, goldGoal: 0 };
const world = createWorld(settings);
placeVillage(world);
const player = addPlayer(world, 'p1', 'Pruefer', '#3e8ef7');
const bot = createBot('p1');
const has = (type: string) => world.buildings.some((b) => b.owner === 'p1' && b.type === type);

let nextTurn = 0;
while (world.time < 400 * 60_000) {
  if (world.time >= nextTurn) {
    nextTurn += 2000;
    botTurn(world, bot);
  }
  advance(world, 1000);
  const ready = (has('harbor') || has('caravan')) && has('market') && player.libraryLevel >= 2;
  if (ready && world.time > 90 * 60_000) break;
}
addReputation(world, player, 100);
player.stock.money += 5000;

const { tiles: _tiles, ...rest } = world;
mkdirSync(join(dataDir, 'running'), { recursive: true });
writeFileSync(
  join(dataDir, 'running', `${GAME_ID}.json`),
  JSON.stringify({ version: 2, name: 'Running game', savedAt: new Date().toISOString(), gameId: GAME_ID, world: rest, tokens: { [TOKEN]: 'p1' } }),
);
console.log(`Minute ${Math.round(world.time / 60_000)}: ${population(world, 'p1')} residents, library ${player.libraryLevel} → ${dataDir}/running/`);
