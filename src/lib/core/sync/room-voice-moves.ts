/**
 * The history of who went where by day in online play (Trevor, 2026-12-17: "see a history of
 * who went where"), for the Storyteller only. The room keeps it beside the voice state and adds
 * to it whenever someone changes room: by moving themselves, or by the Storyteller moving them,
 * closing their room or calling night.
 */
import { roomOf, TOWN, type VoiceState } from './room-voice.ts';

/** The room keeps at most this many moves; the oldest go first. */
export const MAX_MOVES = 300;

/** One person changing room. Rooms go by name as it was then (a room may close later). */
export interface VoiceMove {
	who: string;
	/** The room's name, or TOWN. */
	from: string;
	to: string;
	/** Milliseconds since 1970. */
	at: number;
	/** They moved themselves, or the Storyteller moved them. */
	by: 'self' | 'storyteller';
}

function nameOf(voice: VoiceState, id: string): string {
	return id === TOWN ? TOWN : (voice.rooms.find((room) => room.id === id)?.name ?? TOWN);
}

/** Everyone whose room differs between `before` and `after`, in member id order. */
export function movesBetween(
	before: VoiceState,
	after: VoiceState,
	at: number,
	by: VoiceMove['by']
): VoiceMove[] {
	const who = [...new Set([...Object.keys(before.at), ...Object.keys(after.at)])].sort();
	const moves: VoiceMove[] = [];
	for (const id of who) {
		const from = roomOf(before, id);
		const to = roomOf(after, id);
		if (from !== to)
			moves.push({ who: id, from: nameOf(before, from), to: nameOf(after, to), at, by });
	}
	return moves;
}

/** `history` with `moves` added, cut to MAX_MOVES. */
export function withMoves(history: readonly VoiceMove[], moves: readonly VoiceMove[]): VoiceMove[] {
	return [...history, ...moves].slice(-MAX_MOVES);
}
