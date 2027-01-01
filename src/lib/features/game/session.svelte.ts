/**
 * The game the Storyteller has open: the engine session, its character lookup and the
 * saved copy. Every accepted command is saved straight away (saves are queued, so they
 * land in order), which is what lets a reload or a PWA update reopen the game exactly.
 *
 * Rules warnings are returned to the caller, which shows them as toasts so nothing on the
 * board moves (no layout reflow). Refusals change nothing.
 */
import type { GameData, Script } from '#lib/core/data/index.ts';
import {
	canRedo,
	canUndo,
	createGame,
	dispatch,
	MemoryGameStore,
	openSession,
	redo,
	type SavedGame,
	systemContext,
	toSavedGame,
	type Command,
	type DispatchResult,
	type EngineContext,
	type EngineError,
	type EngineWarning,
	type GameSession,
	type GameStore
} from '#lib/core/engine/index.ts';
import {
	characterLookup,
	type CharacterLookup,
	type Game,
	type GameId
} from '#lib/core/model/index.ts';
import { reportError } from '#lib/features/errors/report.svelte.ts';
import { rooms, seatLayouts } from '#lib/features/board/device-notes.ts';
import { endedGames } from '#lib/features/board/game-progress.ts';
import { shownCharacters } from '#lib/features/scripts/shown-script.ts';
import { gameSettings } from '#lib/features/game-settings/game-settings.svelte.ts';
import { allowedOffScriptIn, duplicatesAllowedIn } from '#lib/features/modes/game-mode.ts';
import { gameStore } from './game-store.ts';
import { markReplaced, takeNextGame } from './next-game.ts';
import { savedGameChanges } from './saved-game-changes.ts';

export type RunResult = { ok: true; warnings: EngineWarning[] } | { ok: false; error: EngineError };

/**
 * The game while other Storytellers change it too (features/room/storytellers): every change goes
 * through here, and `session` is the game with theirs in it.
 */
export interface SharedPlay {
	readonly session: GameSession;
	run(command: Command): DispatchResult;
	goTo(cursor: number): void;
}

export class OpenGame {
	#session = $state.raw<GameSession>() as GameSession;
	readonly #characters: CharacterLookup;
	/** Bumped when the script's own characters change, so what reads `characters` updates. */
	#charactersVersion = $state(0);
	readonly #shown = $derived.by(() => {
		void this.#charactersVersion;
		return shownCharacters(this.#characters, this.#session.game.script);
	});
	#script: unknown;
	readonly #ctx: EngineContext;
	readonly #store: GameStore;
	#saving: Promise<void> = Promise.resolve();
	/** The newest session waiting for the save before it to land. */
	#unsaved: GameSession | undefined;
	#shared: SharedPlay | undefined;

	private constructor(
		session: GameSession,
		characters: CharacterLookup,
		store: GameStore,
		ctx?: EngineContext
	) {
		this.#characters = characters;
		this.#script = session.game.script;
		this.session = session;
		this.#ctx = ctx ?? systemContext(characters);
		this.#store = store;
	}

	/**
	 * Starts and saves a new game with `playerCount` empty seats, run by `storytellerName`
	 * when given, in one of this device's rooms (`room.room`: a room's id, false for none, or
	 * left out for the one New game offers first): each seat with a spot there sits on it.
	 */
	static async create(
		data: Pick<GameData, 'characters'>,
		script: Script,
		playerCount: number,
		store: GameStore = gameStore(),
		ctx?: EngineContext,
		storytellerName?: string,
		room: { room?: string | false } = {}
	): Promise<OpenGame> {
		const characters = characterLookup(data, script);
		const context = ctx ?? systemContext(characters);
		const created = createGame(
			{ type: 'CreateGame', script, playerCount, ...(storytellerName ? { storytellerName } : {}) },
			context
		);
		if (!created.ok) throw new Error(created.error.message);
		const game = new OpenGame(created.session, characters, store, context);
		await game.save();
		await game.#takePlayers(store);
		const roomId = room.room ?? rooms.chosen()?.id;
		if (roomId) rooms.startIn(game.game.gameId, roomId);
		return game;
	}

	/**
	 * A game started from Game info's New game seats the players from the game it replaces,
	 * in their order, and ends that game (to History) or drops it if it never began. True when
	 * it kept any player.
	 */
	async #takePlayers(store: GameStore): Promise<boolean> {
		const next = takeNextGame();
		if (!next || next.from === this.game.gameId) return false;
		const kept = next.names.some(Boolean);
		this.game.seating.forEach((seatId, i) => {
			const playerName = next.names[i];
			if (playerName) this.run({ type: 'RenameSeat', seatId, playerName });
		});
		if (!next.from) return kept;
		markReplaced(next.from);
		if (next.drop) {
			await store.delete(next.from);
			seatLayouts.forget(next.from);
			gameSettings.forget(next.from);
			endedGames.reopen(next.from);
		} else if (!endedGames.read()[next.from]) {
			// An ended game keeps its end, winner and reason.
			endedGames.end(next.from);
		}
		return kept;
	}

	/** Opens a saved game; undefined when there is no such game. Throws `SavedGameError`. */
	static async open(
		data: Pick<GameData, 'characters'>,
		gameId: GameId,
		store: GameStore = gameStore(),
		ctx?: EngineContext
	): Promise<OpenGame | undefined> {
		const saved = await store.load(gameId);
		if (!saved) return undefined;
		const session = openSession(saved.log);
		const characters = characterLookup(data, session.game.script);
		const game = new OpenGame(session, characters, store, ctx);
		if (endedGames.read()[gameId]) game.setViewOnly(true);
		savedGameChanges.opened(gameId);
		return game;
	}

	/**
	 * Someone else's game, from the view-only link (Specters, Trevor 2026-10-18): it is
	 * shown as their device sends it, never saved here, and no command is accepted.
	 */
	static watch(data: Pick<GameData, 'characters'>, saved: SavedGame): OpenGame {
		const session = openSession(saved.log);
		const game = new OpenGame(
			session,
			characterLookup(data, session.game.script),
			new MemoryGameStore()
		);
		game.watching = true;
		game.setViewOnly(true);
		return game;
	}

	get session(): GameSession {
		return this.#session;
	}

	set session(next: GameSession) {
		this.#session = next;
		this.#followScript(next.game.script);
	}

	/**
	 * Characters for the game: official ones plus its script's own, these in the reader's
	 * language. The engine keeps the script's own words (`#ctx`).
	 */
	get characters(): CharacterLookup {
		// Read here too: with nothing translated `#shown` is the same lookup after a change.
		void this.#charactersVersion;
		return this.#shown;
	}

	/**
	 * Keeps the lookup on the script's own characters when the script changes during the game
	 * (the Storyteller setting how one goes in the bag, backlog L25). The same map, so the
	 * engine context built on it sees the change too.
	 */
	#followScript(script: Game['script']): void {
		if (script === this.#script) return;
		this.#script = script;
		if (!(this.#characters instanceof Map)) return;
		for (const entry of script.entries) {
			if (entry.kind === 'custom') this.#characters.set(entry.character.id, entry.character);
		}
		this.#charactersVersion++;
	}

	watching = false;

	/**
	 * Shows a newer copy of a watched game. False when its script changed, so its characters
	 * must be looked up again (`watch`).
	 */
	follow(saved: SavedGame): boolean {
		const session = openSession(saved.log);
		if (JSON.stringify(session.game.script) !== JSON.stringify(this.game.script)) return false;
		this.session = session;
		this.#savedCursor = session.log.cursor;
		return true;
	}

	/** Why a command is refused while the game can't be changed here. */
	get readOnlyMessage(): string {
		return this.watching
			? 'Only the Storyteller can change this game.'
			: 'The game is over. Reopen it to change it.';
	}

	/**
	 * An ended game opens to look around in (Trevor, 2026-10-17): no command is accepted,
	 * and stepping through History (`goTo`, undo, redo) only changes what is shown, never
	 * the saved game. Reopening the game leaves this mode at the saved point.
	 */
	viewOnly = $state(false);
	#savedCursor = 0;

	/** Where the saved game is in its History, whatever an ended game is showing. */
	get savedCursor(): number {
		return this.viewOnly ? this.#savedCursor : this.session.log.cursor;
	}

	setViewOnly(on: boolean): void {
		if (on === this.viewOnly) return;
		if (on) this.#savedCursor = this.session.log.cursor;
		else if (this.session.log.cursor !== this.#savedCursor)
			this.session = openSession({ ...this.session.log, cursor: this.#savedCursor });
		this.viewOnly = on;
	}

	get game(): Game {
		return this.session.game;
	}

	/** Goes on with this log in place of its own. */
	async replace(log: GameSession['log']): Promise<void> {
		this.session = openSession(log);
		await this.save();
	}

	/** Plays on with others, through what `play` makes, or on this device alone again. */
	share(play: ((ctx: EngineContext) => SharedPlay) | undefined): void {
		this.#shared = play?.(this.#ctx);
		this.showShared();
	}

	/** Another Storyteller runs it too, so the room has it as it is now. */
	get shared(): boolean {
		return !!this.#shared;
	}

	/** Shows and keeps the shared game as it is now, after another Storyteller changed it. */
	showShared(): void {
		if (!this.#shared || this.#shared.session === this.session) return;
		this.session = this.#shared.session;
		void this.save();
	}

	/** Runs a command and saves the result. */
	run(command: Command): RunResult {
		if (this.viewOnly)
			return {
				ok: false,
				error: { code: 'no-game', message: this.readOnlyMessage }
			};
		const result = this.#shared?.run(command) ?? dispatch(this.session, command, this.#ctx);
		if (!result.ok) return result;
		if (result.session !== this.session) {
			this.session = result.session;
			void this.save();
		}
		// A character a special rule put in play from off the script is not flagged (Trevor,
		// 2026-10-23).
		// Nor a second seat with the same character under Duplicate Characters (2026-10-24).
		const allowed = allowedOffScriptIn(this.game);
		const duplicates = duplicatesAllowedIn(this.game);
		const warnings = result.warnings.filter(
			(w) =>
				!(
					(w.code === 'not-on-script' &&
						w.characters?.length &&
						w.characters.every((id) => allowed.has(id))) ||
					(w.code === 'already-in-play' &&
						duplicates &&
						w.characters?.every((id) => {
							const type = this.#characters.get(id)?.type;
							return type !== undefined && !duplicates.notTypes?.includes(type);
						}))
				)
		);
		return { ok: true, warnings };
	}

	get canUndo(): boolean {
		return canUndo(this.session);
	}

	get canRedo(): boolean {
		return canRedo(this.session);
	}

	undo(): void {
		if (this.canUndo) this.goTo(this.session.log.cursor - 1);
	}

	redo(): void {
		if (this.canRedo) this.goTo(this.session.log.cursor + 1);
	}

	/** Told before `goTo` changes the game, with the game as it is to be. */
	beforeStep: ((after: GameSession) => void) | undefined;

	/**
	 * Rolls the game back (or forward again) to just after `cursor` entries of its history,
	 * in one step. Entries after it stay in the log as the redo stack until a new change
	 * replaces them. The first entry (the new game) is always kept.
	 */
	goTo(cursor: number): void {
		const target = Math.max(1, Math.min(cursor, this.session.log.entries.length));
		if (target === this.session.log.cursor) return;
		// One step on is only that entry; anywhere else is replayed from the start.
		const { log } = this.session;
		const next =
			target === log.cursor + 1 ? redo(this.session) : openSession({ ...log, cursor: target });
		if (!this.viewOnly) this.beforeStep?.(next);
		if (this.#shared && !this.viewOnly) {
			this.#shared.goTo(target);
			return this.showShared();
		}
		this.session = next;
		void this.save();
	}

	/**
	 * Queues a save of the current session; resolves once it (and earlier ones) landed. An
	 * ended game being looked at is never saved. Changes made while a save is being written are
	 * saved together once it lands, as one write of the newest session (memory sweep, 2026-10-31):
	 * each write is the whole game.
	 */
	save(): Promise<void> {
		if (this.viewOnly) return this.#saving;
		const queued = this.#unsaved !== undefined;
		this.#unsaved = this.session;
		if (queued) return this.#saving;
		this.#saving = this.#saving
			.then(() => {
				const session = this.#unsaved!;
				this.#unsaved = undefined;
				return this.#store.save(toSavedGame(session, this.#ctx.now()));
			})
			// A failed save is reported (corner card) and the next command saves again.
			.catch((e: unknown) => void reportError(e, { area: 'grimoire' }));
		return this.#saving;
	}
}
