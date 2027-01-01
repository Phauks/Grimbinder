/**
 * One game run by several Storytellers at once (plan M237), on equal terms (Trevor, 2026-11-03:
 * "totally equal"). Each device keeps the whole log and runs the rules itself; the room only
 * decides the order. A change names the one it was made after, so the room takes it only when
 * nothing else came first (`takeChange`). A device shows its own changes at once, and when
 * another Storyteller's came first it makes them again on top (`SharedGame.hear`), never merging
 * two histories. A change to the same part of the game at the same moment is put to the person.
 */
import {
	applyEvents,
	dispatch,
	openSession,
	type Command,
	type DispatchResult,
	type EngineContext,
	type GameEvent,
	type GameLog,
	type GameSession,
	type LogEntry
} from '#lib/core/engine/index.ts';
import type { Desk, DeskChange } from './shared-desk.ts';
import { sameChange, samePart } from './shared-change.ts';

/** A change to the shared log: a new entry, or undo, redo or a step in History to `cursor`. */
export type LogChange = { entry: LogEntry } | { cursor: number };

/** A change as it is sent: `after` is the change it was made on top of. */
export interface SharedChange {
	id: string;
	after: string;
	change: LogChange;
}

/** What a Storyteller's device tells the room while several run it. */
export type StorytellersMessage =
	/**
	 * The game they run together from now on, with what this device keeps beside its log (`desk`):
	 * the room keeps both until the game is over. Nothing when it has this game already.
	 */
	| {
			type: 'share-game';
			id: string;
			gameId: string;
			version: number;
			log: GameLog;
			desk: Desk;
	  }
	| ({ type: 'shared-change' } & SharedChange)
	/** This device lost count of the changes, so it wants the whole game again. */
	| { type: 'want-shared-game' }
	/** What changed in one part of what is kept beside the log (shared-desk.ts). */
	| { type: 'desk'; gameId: string; part: string; change: DeskChange }
	/** This Storyteller's name and avatar, and the seat they have open. */
	| { type: 'storyteller-name'; name: string; avatar?: string }
	| { type: 'storyteller-at'; seatId?: string }
	/** Takes a Storyteller off the room, or this device's own. */
	| { type: 'drop-storyteller'; id: string };

/** What each Storyteller's device hears of the game they run together. */
export type SharedGameMessage =
	/** The whole of it, as this device joins or starts again. */
	| ({ type: 'shared-game'; log: GameLog; desk: Desk } & Pick<
			SharedLogState,
			'gameId' | 'version' | 'last' | 'recent'
	  >)
	| ({ type: 'shared-change' } & SharedChange)
	/** `mine` for one this device sent, in its place in the room's order. */
	| { type: 'desk'; gameId: string; part: string; change: DeskChange; mine?: true }
	/** The room has no game of theirs yet, so the device with one sends it. */
	| { type: 'share-wanted' };

/** Where the room's copy of the log is up to; the entries are kept apart, one by one. */
export interface SharedLogState {
	gameId: string;
	/** The saved games' format (`SAVED_GAME_VERSION`) of the app that shared it: only that one can. */
	version: number;
	/** The newest change the room took, and the ones just before it. */
	last: string;
	recent: string[];
	cursor: number;
	length: number;
}

/** A device that lost the room's answer still finds its change among this many. */
const RECENT = 50;
const ID = /^[\w-]{1,64}$/;

/** The room's copy of a game's log as it starts being shared; `id` stands for all of it so far. */
export function shareLog(
	{ gameId, version }: Pick<SharedLogState, 'gameId' | 'version'>,
	log: GameLog,
	id: string
): SharedLogState {
	const { cursor, entries } = log;
	return { gameId, version, last: id, recent: [id], cursor, length: entries.length };
}

/** The room's copy after `sent`, or undefined when another change came first or it makes no sense. */
export function takeChange(state: SharedLogState, sent: SharedChange): SharedLogState | undefined {
	if (sent.after !== state.last || typeof sent.id !== 'string' || !ID.test(sent.id)) return;
	if (state.recent.includes(sent.id) || typeof sent.change !== 'object' || !sent.change) return;
	const recent = [...state.recent, sent.id].slice(-RECENT);
	if ('entry' in sent.change) {
		if (!Array.isArray(sent.change.entry?.events)) return;
		const length = state.cursor + 1;
		return { ...state, last: sent.id, recent, cursor: length, length };
	}
	const { cursor } = sent.change;
	if (!Number.isInteger(cursor) || cursor < 1 || cursor > state.length) return;
	return { ...state, last: sent.id, recent, cursor };
}

/** The game with a change the room took. */
function withChange({ log, game }: GameSession, change: LogChange): GameSession {
	if ('cursor' in change) return openSession({ ...log, cursor: change.cursor });
	const entries = [...log.entries.slice(0, log.cursor), change.entry];
	return {
		log: { entries, cursor: entries.length },
		game: applyEvents(game, change.entry.events)!
	};
}

/** A change of this device's the room hasn't taken yet. */
interface Waiting {
	id: string;
	/** What was done, to do again when something else came first; none for a step in History. */
	command?: Command;
	change: LogChange;
	/** The ids and chances it drew, so doing it again draws the same. */
	drawn: Drawn;
}

interface Drawn {
	ids: string[];
	randoms: number[];
}

/** Something this device did that another Storyteller's change got in the way of. */
export interface Clash {
	command: Command;
	/** What it did, in this device's words. */
	mine: LogEntry;
	/** The change to the same thing that came first; none when it can't be done any more. */
	first?: LogEntry;
}

/** Draws what was drawn before, then anew, keeping everything drawn. */
function drawing(ctx: EngineContext, before?: Drawn): { ctx: EngineContext; drawn: Drawn } {
	const drawn: Drawn = { ids: [], randoms: [] };
	const keep = <T>(list: T[], old: T[] | undefined, next: () => T): T => {
		const value = old?.[list.length] ?? next();
		list.push(value);
		return value;
	};
	return {
		drawn,
		ctx: {
			...ctx,
			newId: () => keep(drawn.ids, before?.ids, () => ctx.newId()),
			random: () => keep(drawn.randoms, before?.randoms, () => ctx.random())
		}
	};
}

/** The Storyteller whose device it is. */
export interface SharedBy {
	id: string;
	name?: string;
}

const signed = (entry: LogEntry, { id, name }: SharedBy): LogEntry => ({
	...entry,
	...(name && { by: name }),
	byId: id
});

/** A log about to be shared: what nobody is named on was all done on the device of `id`. */
export const marked = (log: GameLog, id: string): GameLog => ({
	...log,
	entries: log.entries.map((entry) => (entry.byId ? entry : signed(entry, { id })))
});

const eventsOf = (change: LogChange): readonly GameEvent[] =>
	'entry' in change ? change.entry.events : [];

/** The shared game on one Storyteller's device. */
export class SharedGame {
	/** The game as the room has it. */
	#taken: GameSession;
	#last: string;
	#waiting: Waiting[] = [];
	/** The game as this device shows it: with its own changes still on their way. */
	#shown: GameSession;
	#ctx: EngineContext;
	/** Who this device's Storyteller is, on each entry they make. */
	readonly #by: SharedBy;

	constructor(log: GameLog, last: string, ctx: EngineContext, by: SharedBy) {
		this.#taken = this.#shown = openSession(log);
		this.#last = last;
		this.#ctx = ctx;
		this.#by = by;
	}

	get session(): GameSession {
		return this.#shown;
	}

	/** Goes on with the characters and clock of another screen that has the game open. */
	movedTo(ctx: EngineContext): this {
		this.#ctx = ctx;
		return this;
	}

	/**
	 * Entries this device saved that the room never heard of, as its page closed first: made again
	 * as they were, and let go if another change comes before them.
	 */
	remember(entries: readonly LogEntry[]): void {
		for (const made of entries) {
			const change = { entry: made.byId ? made : signed(made, this.#by) };
			this.#shown = withChange(this.#shown, change);
			this.#waiting.push({ id: this.#ctx.newId(), change, drawn: { ids: [], randoms: [] } });
		}
	}

	/** The newest change the room took, as this device knows. */
	get last(): string {
		return this.#last;
	}

	/** Runs a command here at once; what to send is in `toSend`. */
	run(command: Command): DispatchResult {
		return this.#run(command, this.#ctx.newId());
	}

	#run(command: Command, id: string, before?: Drawn): DispatchResult {
		const { ctx, drawn } = drawing(this.#ctx, before);
		const result = dispatch(this.#shown, command, ctx);
		if (!result.ok || result.session === this.#shown) return result;
		const { log } = result.session;
		const entry = signed(log.entries[log.cursor - 1], this.#by);
		const change = { entry };
		this.#shown = {
			...result.session,
			log: { ...log, entries: [...log.entries.slice(0, -1), entry] }
		};
		this.#waiting.push({ id, command, change, drawn });
		return { ...result, session: this.#shown };
	}

	/** Undo, redo or a step in History: one shared history, whoever made the changes. */
	goTo(cursor: number): void {
		const { log } = this.#shown;
		const target = Math.max(1, Math.min(cursor, log.entries.length));
		if (target === log.cursor) return;
		const change = { cursor: target };
		this.#shown = withChange(this.#shown, change);
		this.#waiting.push({ id: this.#ctx.newId(), change, drawn: { ids: [], randoms: [] } });
	}

	/** This device's changes the room hasn't taken, each made after the one before it. */
	get toSend(): SharedChange[] {
		let after = this.#last;
		return this.#waiting.map(({ id, change }) => {
			const sent = { id, after, change };
			after = id;
			return sent;
		});
	}

	/**
	 * A change the room took. This device's own is settled. Another Storyteller's goes first and
	 * this device's are made again on top of it, to be sent again: what comes back is what couldn't
	 * be, for the person to decide. Undefined when a change is missing, so the whole log is needed.
	 */
	hear({ id, after, change }: SharedChange): Clash[] | undefined {
		if (id === this.#last) return [];
		if (after !== this.#last) return undefined;
		this.#last = id;
		if (this.#waiting[0]?.id === id) {
			this.#waiting.shift();
			this.#take(change);
			return [];
		}
		this.#take(change);
		return this.#again([change]);
	}

	/**
	 * The room's whole log, after being away: its `recent` changes say which of this device's it
	 * took before the line dropped.
	 */
	catchUp(log: GameLog, { last, recent }: Pick<SharedLogState, 'last' | 'recent'>): Clash[] {
		const known = this.#taken.log;
		const since = log.entries
			.slice(0, log.cursor)
			.filter((entry, i) => JSON.stringify(entry) !== JSON.stringify(known.entries[i]));
		this.#taken = openSession(log);
		this.#last = last;
		const mine = new Set(this.#waiting.map((w) => JSON.stringify(w.change)));
		this.#waiting = this.#waiting.filter((w) => !recent.includes(w.id));
		return this.#again(
			since.map((entry) => ({ entry })).filter((change) => !mine.has(JSON.stringify(change)))
		);
	}

	#take(change: LogChange): void {
		this.#taken = withChange(this.#taken, change);
	}

	/** Makes this device's waiting changes again on the room's game, after the `first` ones. */
	#again(first: readonly LogChange[]): Clash[] {
		const waiting = this.#waiting;
		const clashes: Clash[] = [];
		this.#waiting = [];
		this.#shown = this.#taken;
		for (const { id, command, change, drawn } of waiting) {
			// An undo meant the change before it, which is no longer the last one.
			if (!command) continue;
			const mine = eventsOf(change);
			if (first.some((other) => sameChange(mine, eventsOf(other)))) continue;
			const other = first.find((other) => samePart(mine, eventsOf(other)));
			if ((other || !this.#run(command, id, drawn).ok) && 'entry' in change)
				clashes.push({
					command,
					mine: change.entry,
					...(other && 'entry' in other && { first: other.entry })
				});
		}
		return clashes;
	}
}
