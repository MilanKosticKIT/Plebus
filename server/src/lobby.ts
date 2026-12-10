import type { ClientMessage, GameInfo, ServerMessage } from '../../shared/src/index.ts';
import { GameServer, type GameAction } from './game-server.ts';
import { newSaveId, type SaveStore } from './saves.ts';

/** How many games may run at the same time. */
export const MAX_GAMES = 8;
/** A game nobody plays and nobody looks at is closed after this long (e.g. started and left). */
export const EMPTY_GAME_MS = 60_000;

/** A browser connection, as far as the lobby cares. */
export interface Client {
  send(msg: ServerMessage): void;
}

/** Where a connection is: the game it looks at and, once joined or resumed, its player there. */
interface Seat {
  gameId?: string;
  playerId?: string;
}

/**
 * All running games and who is in which. Each game runs on its own; a browser looks at one game
 * at a time, picked from the list every browser sees. Knows nothing about sockets or the network.
 */
export class Lobby {
  readonly games = new Map<string, GameServer>();
  private readonly seats = new Map<Client, Seat>();
  /** Since when a game has had neither players nor viewers. */
  private readonly emptySince = new Map<string, number>();
  private readonly running: SaveStore;
  private readonly saves: SaveStore;
  private readonly log: (line: string) => void;

  constructor(running: SaveStore, saves: SaveStore, log: (line: string) => void = console.log) {
    this.running = running;
    this.saves = saves;
    this.log = log;
  }

  /**
   * Continues every game that was running before a restart. `legacy` is the single running game of
   * versions before several games (data/current.json): it moves over to the running games.
   */
  restore(legacy?: SaveStore): void {
    const old = legacy?.read('current');
    if (old) {
      const game = GameServer.fromSave(old, old.gameId);
      this.running.write(this.fileOf(game.gameId), game.toSave('Running game'));
      legacy!.delete('current');
      this.log('Moved the running game from current.json to the running games');
    }
    for (const { id } of this.running.list()) {
      const data = this.running.read(id);
      if (!data) continue;
      const game = GameServer.fromSave(data, data.gameId ?? id);
      this.games.set(game.gameId, game);
      this.log(`Continuing "${data.name}" (seed ${data.world.settings.seed}, ${data.world.players.length} players)`);
    }
  }

  /** The running game's file id: the game id, made file-safe. */
  private fileOf(gameId: string): string {
    return gameId.toLowerCase().replace(/[^a-z0-9-]/g, '-').slice(0, 80) || 'game';
  }

  list(): GameInfo[] {
    return [...this.games.values()]
      .map((game) => {
        const { settings, players, time, pausedBy } = game.world;
        return {
          id: game.gameId,
          settings,
          time,
          players: players.map(({ name, color }) => ({ name, color })),
          paused: pausedBy !== undefined,
        };
      })
      .sort((a, b) => b.time - a.time);
  }

  connect(client: Client): void {
    this.seats.set(client, {});
    client.send({ t: 'games', games: this.list() });
  }

  disconnect(client: Client): void {
    this.seats.delete(client);
  }

  private broadcastGames(): void {
    const msg: ServerMessage = { t: 'games', games: this.list() };
    for (const client of this.seats.keys()) client.send(msg);
  }

  /** Sends to every connection looking at the game. */
  private toGame(gameId: string, msg: ServerMessage): void {
    for (const [client, seat] of this.seats) if (seat.gameId === gameId) client.send(msg);
  }

  /**
   * Who may pause and resume the game (#49): player 1, or while they are not connected the
   * next player in joining order who is, so a game never stays stuck in a pause.
   */
  host(game: GameServer): string | undefined {
    const online = new Set([...this.seats.values()].filter((s) => s.gameId === game.gameId).map((s) => s.playerId));
    return game.world.players.find((p) => online.has(p.id))?.id;
  }

  private state(game: GameServer): ServerMessage {
    return game.stateMessage(this.host(game));
  }

  /** Puts the connection in front of a game: it gets the map and the state, and has no player yet. */
  private watch(client: Client, game: GameServer): void {
    this.seats.set(client, { gameId: game.gameId });
    client.send(game.mapMessage());
    client.send(this.state(game));
  }

  /** Starts a game next to the others; the connection that started it looks at it. */
  private start(client: Client, game: GameServer, reason: string): void {
    this.games.set(game.gameId, game);
    this.log(reason);
    this.saveGame(game);
    this.watch(client, game);
    this.broadcastGames();
  }

  /** Ends a game for everyone in it; it is kept as an autosave. */
  private close(gameId: string): void {
    const game = this.games.get(gameId);
    if (!game) return;
    if (game.world.players.length > 0) {
      this.saves.write(newSaveId(`autosave-${this.fileOf(gameId).slice(0, 8)}`), game.toSave('Autosave'));
    }
    this.games.delete(gameId);
    this.emptySince.delete(gameId);
    this.running.delete(this.fileOf(gameId));
    for (const [client, seat] of this.seats) {
      if (seat.gameId !== gameId) continue;
      this.seats.set(client, {});
      client.send({ t: 'noGame', reason: 'closed' });
    }
    this.log(`Game ${gameId} ended; kept as autosave`);
    this.broadcastGames();
  }

  handle(client: Client, msg: ClientMessage): void {
    const error = (message: string) => client.send({ t: 'error', message });
    const seat = this.seats.get(client) ?? {};
    const game = seat.gameId === undefined ? undefined : this.games.get(seat.gameId);

    switch (msg.t) {
      case 'listSaves':
        return client.send({ t: 'saves', saves: this.saves.list() });
      case 'listGames':
        return client.send({ t: 'games', games: this.list() });
      case 'newGame':
        if (this.games.size >= MAX_GAMES) return error(`${MAX_GAMES} games are running already; end one first`);
        return this.start(client, GameServer.create(msg.settings), `New game: ${JSON.stringify(msg.settings)}`);
      case 'loadGame': {
        if (this.games.size >= MAX_GAMES) return error(`${MAX_GAMES} games are running already; end one first`);
        const data = this.saves.read(msg.id);
        if (!data) return error('This save no longer exists');
        return this.start(client, GameServer.fromSave(data), `Loaded "${data.name}"`);
      }
      case 'watch': {
        const next = this.games.get(msg.id);
        if (!next) {
          client.send({ t: 'games', games: this.list() });
          return error('This game has ended');
        }
        return this.watch(client, next);
      }
      case 'leaveGame':
        this.seats.set(client, {});
        return client.send({ t: 'noGame' });
      case 'resume': {
        // The token's game, which may be another one than the connection looks at.
        const home = game?.resume(msg.token) ? game : [...this.games.values()].find((g) => g.resume(msg.token));
        const playerId = home?.resume(msg.token);
        if (!home || !playerId) return client.send({ t: 'forgotten' });
        if (home !== game) this.watch(client, home);
        this.seats.set(client, { gameId: home.gameId, playerId });
        return client.send({ t: 'welcome', token: msg.token, playerId });
      }
    }

    if (!game) return error('No game is running');

    switch (msg.t) {
      case 'closeGame':
        return this.close(game.gameId);
      case 'saveGame':
        this.saves.write(newSaveId(msg.name), game.toSave(msg.name));
        return client.send({ t: 'saved', name: msg.name });
      case 'join': {
        if (seat.playerId) return error('You are already in the game');
        const joined = game.join(msg.name, msg.color);
        if ('error' in joined) return error(joined.error);
        this.seats.set(client, { gameId: game.gameId, playerId: joined.playerId });
        client.send({ t: 'welcome', ...joined });
        this.toGame(game.gameId, this.state(game));
        this.broadcastGames();
        return;
      }
    }

    if (!seat.playerId) return error('Join the game first');
    if (msg.t === 'pauseGame') return this.pause(game, seat.playerId, msg.paused, error);
    const result = game.handle(seat.playerId, msg as GameAction);
    if (!result.ok) return error(result.error);
    this.toGame(game.gameId, this.state(game));
  }

  /** Advances every game by `dt` ms of real time and sends each its state; closes games left empty. */
  tick(dt: number, now = Date.now()): void {
    const watched = new Set([...this.seats.values()].map((s) => s.gameId));
    for (const game of [...this.games.values()]) {
      game.tick(dt);
      this.toGame(game.gameId, this.state(game));
      if (game.world.players.length > 0 || watched.has(game.gameId)) {
        this.emptySince.delete(game.gameId);
      } else if (now - (this.emptySince.get(game.gameId) ?? (this.emptySince.set(game.gameId, now), now)) >= EMPTY_GAME_MS) {
        this.close(game.gameId);
      }
    }
  }

  /** A player pauses or resumes their game; only the host may (#49). */
  private pause(game: GameServer, playerId: string, paused: boolean, error: (message: string) => void): void {
    const host = this.host(game);
    const name = (id: string | undefined) => game.world.players.find((p) => p.id === id)?.name ?? 'the host';
    if (playerId !== host) return error(`Only ${name(host)} can pause or resume the game`);
    if ((game.world.pausedBy !== undefined) === paused) return;
    game.setPaused(paused ? playerId : undefined);
    this.log(`Game ${game.gameId} ${paused ? 'paused' : 'resumed'} by ${name(playerId)}`);
    this.saveGame(game);
    this.toGame(game.gameId, this.state(game));
    this.broadcastGames();
  }

  private saveGame(game: GameServer): void {
    this.running.write(this.fileOf(game.gameId), game.toSave('Running game'));
  }

  /** Saves every running game, so they survive a restart. */
  saveAll(): void {
    for (const game of this.games.values()) this.saveGame(game);
  }
}
