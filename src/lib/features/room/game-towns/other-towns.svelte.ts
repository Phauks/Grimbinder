/**
 * The towns this device doesn't have open (plan M246), for its Towns tab and for moving players:
 * each one's game, kept as it goes on there. In a room it comes from the Storytellers who run it,
 * as the open game does with several of them (storytellers/shared-link.svelte.ts). Without one,
 * each town is a saved game of this device's.
 */
import { SvelteMap } from 'svelte/reactivity';
import {
	openSession,
	SAVED_GAME_VERSION,
	toSavedGame,
	type GameSession
} from '#lib/core/engine/index.ts';
import { rulesetOf } from '#lib/core/data/ruleset/index.ts';
import { startsWithDay } from '#lib/core/data/ruleset/round-names.ts';
import type { Script } from '#lib/core/data/index.ts';
import type { GameId } from '#lib/core/model/index.ts';
import { scriptToSend } from '#lib/core/sync/room.ts';
import type { TownMove } from '#lib/core/sync/room-game-towns.ts';
import { SharedDesk, type Desk } from '#lib/core/sync/shared-desk.ts';
import { marked, type Clash, type SharedGameMessage } from '#lib/core/sync/shared-game.ts';
import { loadOfficialData } from '#lib/features/characters/game-data.svelte.ts';
import { reportError } from '#lib/features/errors/report.svelte.ts';
import { gameStore } from '#lib/features/game/game-store.ts';
import { gameStageText } from '#lib/features/game/storyteller-games.ts';
import { OpenGame } from '#lib/features/game/session.svelte.ts';
import { movePlayersBack } from '#lib/features/modes/move-players.ts';
import { t } from '#lib/i18n/locale.svelte.ts';
import { toast } from '#lib/ui/primitives/toaster.ts';
import type { RoomHost } from '../host.svelte.ts';
import { publishedTable } from '../player-nominations.svelte.ts';
import { playerName } from '../room-memory.svelte.ts';
import { needsRedrawing, redrawn } from '../room-script-pictures.ts';
import { tableState } from '../table-state.svelte.ts';
import { deskOf, deskParts, isLivePart } from '../storytellers/desk-parts.ts';
import { SharedPlay } from '../storytellers/shared-play.ts';

type Shared = Extract<SharedGameMessage, { type: 'shared-game' }>;

/** Another town's game, which nobody looks at on this device. */
class OtherTown {
	readonly game: OpenGame;
	readonly #host: RoomHost;
	readonly #parts = deskParts();
	readonly #play: SharedPlay;
	#desk = new SharedDesk(() => false);
	/** Counts what was kept beside its log, which says how far it is. */
	#kept = $state(0);

	constructor(game: OpenGame, host: RoomHost) {
		this.game = game;
		this.#host = host;
		this.#play = new SharedPlay(
			(change) => this.#send(change),
			() => ({ id: host.storytellers.me!, name: playerName.current.trim() })
		);
	}

	/** "Day 2", as its own board says it. */
	get stage(): string {
		void this.#kept;
		const { game, viewOnly } = this.game;
		return gameStageText(
			this.#id,
			game.pastDays.length,
			viewOnly,
			startsWithDay(rulesetOf(game.script))
		);
	}

	receive(message: SharedGameMessage): void {
		switch (message.type) {
			case 'share-wanted':
				return this.#share();
			case 'shared-game':
				return this.#whole(message);
			case 'shared-change': {
				if (!this.#play.on) return;
				const clashes = this.#play.hear(this.game, message);
				if (clashes) this.#clashed(clashes);
				else this.#send({ type: 'want-shared-game' });
				return;
			}
			case 'desk': {
				const { part, change, mine } = message;
				this.#keep(part, this.#desk.hear(part, change, !!mine, this.#desk.known(part)));
			}
		}
	}

	/** Its board opens here, or the room is gone: it is the game's own screens' from now on. */
	stop(): void {
		this.game.share(undefined);
		this.#play.stop();
	}

	#send(message: Parameters<RoomHost['send']>[0]): boolean {
		return this.#host.gameTowns.send(this.#id, message);
	}

	get #id(): GameId {
		return this.game.game.gameId;
	}

	/**
	 * Nobody has told the room of it yet: this device does, from its own copy. Its players' devices
	 * get their table and its script, so they needn't wait for its board to be opened.
	 */
	#share(): void {
		if (this.game.viewOnly) return;
		this.#send({
			type: 'share-game',
			id: crypto.randomUUID(),
			gameId: this.#id,
			version: SAVED_GAME_VERSION,
			log: marked(this.game.session.log, this.#host.storytellers.me!),
			desk: deskOf(this.#parts, this.game, this.#host)
		});
		const { game, characters, session } = this.game;
		const table = tableState(this.#host, game, characters, undefined, undefined, session.log);
		this.#send({ type: 'publish', ...publishedTable(this.game, table) });
		const script = $state.snapshot(game.script) as Script;
		const ready = needsRedrawing(script) ? redrawn(script) : Promise.resolve(script);
		void ready.then((ready) => this.#send({ type: 'script', script: scriptToSend(ready) }));
	}

	#whole(whole: Shared): void {
		this.#play.again();
		this.#clashed(this.#play.catchUp(this.game, whole).clashes);
		for (const [part, value] of Object.entries(whole.desk as Desk))
			this.#keep(part, this.#desk.catchUp(part, value, this.#desk.known(part)) ?? value);
		this.#play.flush();
	}

	/** What is of the moment, such as the timer, is the open game's alone on this device. */
	#keep(part: string, value: Desk[string] | undefined): void {
		if (!value || !(part in this.#parts) || isLivePart(part)) return;
		this.#parts[part].keep(this.#id, value, undefined, this.#host);
		this.#kept++;
		if (part !== 'ended') return;
		if (value.ended) this.stop();
		this.game.setViewOnly(!!value.ended);
	}

	#clashed(clashes: readonly Clash[]): void {
		if (clashes.length) toast(t('co-storytellers.cantAnyMore'));
	}
}

export class OtherTowns {
	readonly #towns = new SvelteMap<GameId, OtherTown>();
	/** One after another, as each waits for its game to open. */
	#last: Promise<void> = Promise.resolve();
	readonly #host: RoomHost;

	constructor(host: RoomHost) {
		this.#host = host;
	}

	/** That town's game, once it is here. */
	of(gameId: GameId): OpenGame | undefined {
		return this.#towns.get(gameId)?.game;
	}

	/** How far it is. */
	stage(gameId: GameId): string | undefined {
		return this.#towns.get(gameId)?.stage;
	}

	/** Opens these saved games of this device's, those it has. */
	load(gameIds: readonly GameId[]): Promise<void> {
		return this.#next(async () => {
			for (const id of gameIds) await this.#open(id);
		});
	}

	receive(gameId: GameId, message: { type: string }): Promise<void> {
		return this.#next(async () => {
			const news = message as SharedGameMessage;
			if (news.type === 'shared-game') {
				// Another build's game can't be read here; opening it says so.
				if (news.version !== SAVED_GAME_VERSION) return;
				if (!(await this.#open(gameId)))
					await gameStore().save(toSavedGame(openSession(news.log), Date.now()));
			}
			(await this.#open(gameId))?.receive(news);
		});
	}

	/** `game`, one of these towns', goes from `from` to `after` in its history, and the others with it. */
	step(games: readonly GameId[], game: OpenGame, from: GameSession, after: GameSession): void {
		const { gameId } = game.game;
		const towns = games.map((id) => (id === gameId ? game : this.of(id)));
		const all = towns.filter((town) => !!town);
		const send = this.#host.gameTowns.several
			? (moves: TownMove[]) => this.#host.send({ type: 'move-between-towns', moves })
			: undefined;
		const make = (towns: OpenGame[]) =>
			movePlayersBack(towns, games.indexOf(gameId), from, after.game, send);
		if (all.length === games.length) return make(all);
		void this.load(games.filter((id) => id !== gameId)).then(() => {
			const now = games.flatMap((id) => (id === gameId ? game : (this.of(id) ?? [])));
			if (now.length === games.length) make(now);
		});
	}

	/** Lets go of a town, as its own screens open here. */
	drop(gameId: GameId): void {
		this.#towns.get(gameId)?.stop();
		this.#towns.delete(gameId);
	}

	stop(): void {
		for (const gameId of [...this.#towns.keys()]) this.drop(gameId);
	}

	async #open(gameId: GameId): Promise<OtherTown | undefined> {
		const known = this.#towns.get(gameId);
		if (known || this.#host.gameTowns.shows(gameId)) return known;
		const game = await OpenGame.open(await loadOfficialData(), gameId);
		// Its own screens may have opened meanwhile.
		if (!game || this.#host.gameTowns.shows(gameId)) return undefined;
		const town = new OtherTown(game, this.#host);
		this.#towns.set(gameId, town);
		return town;
	}

	#next(run: () => Promise<void>): Promise<void> {
		return (this.#last = this.#last
			.then(run)
			.catch((e: unknown) => void reportError(e, { area: 'grimoire' })));
	}
}
