import { describe, expect, it } from 'vitest';
import { PLAYER_COLORS } from '../../shared/src/index.ts';
import { GameServer, parseClientMessage } from '../src/game-server.ts';

const [RED, BLUE, ORANGE, PURPLE] = PLAYER_COLORS as [string, string, string, string];

describe('GameServer sessions', () => {
  it('lets a player join and resume with the token', () => {
    const game = GameServer.fresh(1);
    const joined = game.join('  Ann ', RED);
    if ('error' in joined) throw new Error(joined.error);
    expect(game.world.players[0]).toMatchObject({ id: joined.playerId, name: 'Ann', color: RED });
    expect(game.resume(joined.token)).toBe(joined.playerId);
    expect(game.resume('unknown')).toBeUndefined();
  });

  it('rejects taken names and colours, bad names and a fifth player', () => {
    const game = GameServer.fresh(1);
    game.join('Ann', RED);
    expect(game.join('ann', BLUE)).toEqual({ error: 'Name is taken' });
    expect(game.join('Bob', RED)).toEqual({ error: 'Colour is taken' });
    expect(game.join('<script>', BLUE)).toHaveProperty('error');
    expect(game.join('Bob', '#123456')).toEqual({ error: 'Unknown colour' });
    game.join('Bob', BLUE);
    game.join('Cid', ORANGE);
    game.join('Dee', PURPLE);
    expect(game.world.players).toHaveLength(4);
  });

  it('keeps players and tokens through a save and load, without tokens in the state', () => {
    const game = GameServer.fresh(5);
    const joined = game.join('Ann', RED);
    if ('error' in joined) throw new Error(joined.error);
    const restored = GameServer.fromSave(JSON.parse(JSON.stringify(game.toSave())));
    expect(restored.resume(joined.token)).toBe(joined.playerId);
    expect(restored.world.tiles).toEqual(game.world.tiles);
    expect(JSON.stringify(restored.stateMessage())).not.toContain(joined.token);
  });

  it('sends the map as one character per cell', () => {
    const msg = GameServer.fresh(3).mapMessage();
    if (msg.t !== 'map') throw new Error('wrong message');
    expect(msg.tiles).toHaveLength(msg.width * msg.height);
    expect(msg.tiles).toMatch(/^[gom]+$/);
  });
});

describe('parseClientMessage', () => {
  it('accepts valid messages', () => {
    expect(parseClientMessage('{"t":"build","type":"farm","x":3,"y":4}')).toEqual({ t: 'build', type: 'farm', x: 3, y: 4 });
    expect(parseClientMessage('{"t":"upgrade","id":7}')).toEqual({ t: 'upgrade', id: 7 });
  });

  it.each([
    'not json',
    'null',
    '{"t":"build","type":"castle","x":1,"y":1}',
    '{"t":"build","type":"farm","x":1.5,"y":1}',
    '{"t":"upgrade","id":"7"}',
    '{"t":"hack"}',
  ])('rejects %s', (raw) => {
    expect(parseClientMessage(raw)).toBeUndefined();
  });
});
