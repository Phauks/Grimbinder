/**
 * Spectators guess who is evil while they watch (plan M174; Trevor, 2026-12-23). A guess stays
 * between its spectator and the room until the game is over: no view of the Storyteller, a
 * player or another spectator says that anyone guessed. Then everyone in the room sees them all.
 * The room never knows who was right: a device scores them from the grimoire once it has it.
 */
import type { SeatId } from '#lib/core/model/index.ts';
import { numberedNames } from './room-names.ts';
import type { RoomState } from './room.ts';
import { grimViewersOf } from './shared-grimoire.ts';

/** When a guess was made; the day at large and its Town stage are the one day. */
export interface GuessTime {
	kind: 'night' | 'day';
	number: number;
}

/** Who a spectator held to be evil at one time, and which of them the game's Demon. */
export interface Guess extends GuessTime {
	picks: SeatId[];
	lead?: SeatId;
}

/** Each spectator's guesses in the game on the table, oldest first, by member id. */
export interface RoomGuesses {
	gameId: string;
	by: Record<string, Guess[]>;
}

/** One spectator's last guess, as everyone sees it after the game. */
export interface GuessResult {
	/** Absent for someone who gave the room no name. */
	name?: string;
	/** This device's own. */
	mine?: true;
	picks: SeatId[];
	lead?: SeatId;
	/** Since when they held exactly these picks. */
	since: GuessTime;
}

/** A guess is kept for each night and day; past this many the oldest go. */
const MAX_KEPT = 12;

const isOver = (room: RoomState) => !!room.ended && room.ended.gameId === room.gameId;

/** The seats a guess may name: Travellers are left out, as nobody deals them a side at the start. */
export function guessSeats<S extends { traveller?: unknown }>(seats: readonly S[]): S[] {
	return seats.filter((s) => s.traveller === undefined);
}

/** The most seats one guess may hold: always fewer than half the table. */
export const mostPicks = (seats: number) => Math.max(1, Math.floor((seats - 1) / 2));

function guessTime(room: RoomState): GuessTime | undefined {
	const now = room.public?.now;
	if (!now || now.kind === 'setup') return undefined;
	return { kind: now.kind === 'night' ? 'night' : 'day', number: now.number };
}

/**
 * Whether this member may guess now: watching, with no seat and no Grim view (they would be
 * copying the answers), in a game that has begun and isn't over.
 */
export function mayGuess(room: RoomState, memberId: string): boolean {
	const member = room.members.find((m) => m.memberId === memberId);
	return (
		!!member &&
		member.seatId === undefined &&
		!isOver(room) &&
		!!guessTime(room) &&
		!grimViewersOf(room).includes(memberId)
	);
}

const samePicks = (a: readonly SeatId[], b: readonly SeatId[]) =>
	a.length === b.length && a.every((seat) => b.includes(seat));

/** A spectator's guess for the night or day it is now, in place of their last one for it. */
export function takeGuess(
	room: RoomState,
	memberId: string,
	message: { gameId?: unknown; picks?: unknown; lead?: unknown }
): RoomState {
	const time = guessTime(room);
	if (!time || !room.gameId || message.gameId !== room.gameId || !mayGuess(room, memberId)) {
		return room;
	}
	if (!Array.isArray(message.picks)) return room;
	const seats = guessSeats(room.public?.seats ?? []).map((s) => s.seatId);
	const wanted = message.picks;
	const picks = seats.filter((seat) => wanted.includes(seat));
	if (picks.length !== wanted.length || picks.length > mostPicks(seats.length)) return room;
	const guess: Guess = { ...time, picks };
	const lead = picks.find((seat) => seat === message.lead);
	if (lead) guess.lead = lead;
	const all = room.guesses?.gameId === room.gameId ? room.guesses.by : {};
	const earlier = (all[memberId] ?? []).filter(
		(g) => g.kind !== time.kind || g.number !== time.number
	);
	return {
		...room,
		guesses: {
			gameId: room.gameId,
			by: { ...all, [memberId]: [...earlier, guess].slice(-MAX_KEPT) }
		}
	};
}

/** Only the guesses of `gameId`: the last game's go as the next one comes to the room. */
export function keepGuessesOf(room: RoomState, gameId: string): RoomState {
	if (!room.guesses || room.guesses.gameId === gameId) return room;
	const { guesses: _last, ...rest } = room;
	void _last;
	return rest;
}

/** What one device is told of guesses: its own while it watches, and everyone's after the game. */
export function guessView(
	room: RoomState,
	memberId?: string
): { guesses?: Guess[]; guessed?: GuessResult[] } {
	const by = room.guesses && room.guesses.gameId === room.gameId ? room.guesses.by : {};
	if (!isOver(room)) {
		if (memberId === undefined || !mayGuess(room, memberId)) return {};
		return { guesses: by[memberId] ?? [] };
	}
	const names = numberedNames(room);
	const guessed = room.members.flatMap((m): GuessResult[] => {
		const all = by[m.memberId] ?? [];
		const last = all.at(-1);
		// Someone who sat down since knows more than a spectator does.
		if (!last?.picks.length || m.seatId !== undefined) return [];
		let since = last;
		for (const guess of all.toReversed()) {
			if (!samePicks(guess.picks, last.picks)) break;
			since = guess;
		}
		const name = names[m.memberId] ?? m.name;
		return [
			{
				...(name === undefined ? {} : { name }),
				...(m.memberId === memberId ? { mine: true as const } : {}),
				picks: last.picks,
				...(last.lead ? { lead: last.lead } : {}),
				since: { kind: since.kind, number: since.number }
			}
		];
	});
	return guessed.length ? { guessed } : {};
}

/** Guesses kept on a device, as `guessView` gave them; anything malformed is left out. */
export function parseGuessResults(raw: unknown): GuessResult[] {
	if (!Array.isArray(raw)) return [];
	return raw.filter((entry): entry is GuessResult => {
		const { picks, since, name } = (entry ?? {}) as Partial<Record<keyof GuessResult, unknown>>;
		const { kind, number } = (since ?? {}) as { kind?: unknown; number?: unknown };
		return (
			Array.isArray(picks) &&
			picks.every((seat) => typeof seat === 'string') &&
			(kind === 'night' || kind === 'day') &&
			typeof number === 'number' &&
			(name === undefined || typeof name === 'string')
		);
	});
}
