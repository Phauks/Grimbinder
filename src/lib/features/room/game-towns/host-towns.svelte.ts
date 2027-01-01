/**
 * The towns of this device's room (plan M246, core/sync/room-game-towns.ts): the game each has, and
 * which one this device has open. Opening a town's game opens it in the room too, and what the
 * device says from then on is about that one. Small, as every game's screens load it; what keeps
 * the other towns' games is fetched once there are several (other-towns.svelte.ts).
 */
import type { GameSession } from '#lib/core/engine/index.ts';
import type { GameId } from '#lib/core/model/index.ts';
import type { ClientMessage, ServerMessage } from '#lib/core/sync/room.ts';
import type { OpenGame } from '#lib/features/game/session.svelte.ts';
import { keepTowns, townsInOneRoom } from '#lib/features/modes/game-towns.ts';
import type { RoomHost } from '../host.svelte.ts';
import type { OtherTowns } from './other-towns.svelte.ts';

export class HostTowns {
	/** The towns' games, in the towns' order; none in a room with one game. */
	games = $state.raw<readonly GameId[]>([]);
	/** What keeps the towns this device doesn't have open, once it is fetched. */
	others = $state.raw<OtherTowns>();
	/** The town the room last said this device has open. */
	#open = 0;
	/** The one it was asked to open, until it says so. */
	#asked: number | undefined;
	#game = $state.raw<OpenGame>();
	#loading: Promise<OtherTowns> | undefined;
	readonly #host: RoomHost;

	constructor(host: RoomHost) {
		this.#host = host;
	}

	get several(): boolean {
		return this.games.length > 1;
	}

	/** The town whose game is open here, from 0; undefined when none of theirs is. */
	get here(): number | undefined {
		const town = this.#game ? this.games.indexOf(this.#game.game.gameId) : -1;
		return town < 0 ? undefined : town;
	}

	/** Whether this is the game open here. */
	shows(gameId: GameId): boolean {
		return this.#game?.game.gameId === gameId;
	}

	/** Whether the room has this device where that game is, so it may say what the game is now. */
	mayShare(gameId: GameId): boolean {
		return !this.several || this.games[this.#open] === gameId;
	}

	/** Whether news of `gameId` is about another town than the one open here. */
	elsewhere(gameId: GameId): boolean {
		return this.here !== undefined && this.games[this.here] !== gameId;
	}

	/** This game's screens opened: its town is the one this device has open, if it is one of several. */
	attach(game: OpenGame): void {
		const was = this.#game?.game.gameId;
		const { gameId } = game.game;
		this.#game = game;
		game.beforeStep = (after) => this.#stepping(game, after);
		if (gameId === was) return;
		this.#host.hello({ game: gameId });
		this.others?.drop(gameId);
		const { together, ready } = this.#host.storytellers;
		if (!this.several) {
			// Others run a game here: the room says first which one.
			if (!together || ready) this.#declare();
			return;
		}
		if (this.here !== undefined) return this.#goTo(this.here, was);
		// The room hears nothing of a game from before, looked at again.
		if (game.viewOnly) return this.#host.storytellers.connected();
		if (!this.#declare()) this.#set([]);
	}

	/** Its history goes back or on: who went between the towns since then goes along. */
	#stepping(game: OpenGame, after: GameSession): void {
		const [from, to] = [game.session.log.cursor, after.log.cursor].sort((a, b) => a - b);
		const passed = after.log.entries.slice(from, to);
		const games = townsInOneRoom(game.game.gameId);
		if (!games || !passed.some((entry) => entry.command === 'MoveBetweenTowns')) return;
		const step = (others: OtherTowns, from = game.session) => others.step(games, game, from, after);
		// At once when they are here, so that the room hears of it before the table changes.
		if (this.others) return step(this.others);
		const { session } = game;
		void this.load().then((others) => step(others, session));
	}

	/** The line to the room is open again. */
	connected(): void {
		this.#asked = undefined;
		if (!this.#host.storytellers.together) this.#declare();
	}

	/** True when the message was about the towns. */
	receive(message: ServerMessage): boolean {
		if (message.type === 'from-game-town') {
			const gameId = this.games[message.town];
			if (gameId && !this.shows(gameId))
				void this.load().then((others) => others.receive(gameId, message.message));
			return true;
		}
		if (message.type !== 'game-towns') return false;
		this.games = message.games as GameId[];
		keepTowns(this.games);
		this.#open = message.open;
		if (this.#asked === message.open) this.#asked = undefined;
		const { here } = this;
		if (here !== undefined && here !== message.open && this.#asked === undefined) this.#goTo(here);
		return true;
	}

	/** Says `message` in the town whose game is `gameId`, whichever this device has open. */
	send(gameId: GameId, message: ClientMessage): boolean {
		const town = this.games.indexOf(gameId);
		return town >= 0 && this.#host.send({ type: 'in-game-town', town, message });
	}

	clear(): void {
		this.others?.stop();
		this.others = this.#loading = this.#asked = undefined;
		this.games = [];
		this.#open = 0;
	}

	/** Tells the room of the towns this device's game is one of; false when it has only the one. */
	#declare(): boolean {
		const games = this.#game && !this.#game.viewOnly && townsInOneRoom(this.#game.game.gameId);
		if (!games) return false;
		this.#set(games);
		this.#goTo(this.here!);
		for (const id of games) if (!this.shows(id)) this.send(id, { type: 'want-shared-game' });
		return true;
	}

	#set(games: readonly GameId[]): void {
		this.games = games;
		this.#open = 0;
		this.#asked = undefined;
		this.#host.send({ type: 'game-towns', games: [...games] });
	}

	/** The room sends that town as it is, which this device waits for before it says anything of it. */
	#goTo(town: number, left?: GameId): void {
		this.#host.storytellers.connected();
		if (town === this.#open && this.#asked === undefined)
			return void this.#host.send({ type: 'want-shared-game' });
		this.#asked = this.#host.send({ type: 'open-game-town', town }) ? town : undefined;
		// What changed there as this device left it went to neither.
		if (left && this.elsewhere(left)) this.send(left, { type: 'want-shared-game' });
	}

	/** What keeps the other towns' games here, fetched once. */
	load(): Promise<OtherTowns> {
		return (this.#loading ??= import('./other-towns.svelte.ts').then(
			({ OtherTowns }) => (this.others = new OtherTowns(this.#host))
		));
	}
}
