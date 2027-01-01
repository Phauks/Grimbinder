/**
 * What people write in a room, looked over for the words the app stops (core/words): the app
 * asks before it sends (features/room/room-socket.svelte.ts), and the room again on arrival.
 */
import { stoppedIn } from '../words/stopped-words.ts';

type Field = (message: Record<string, unknown>) => unknown;
const text: Field = (m) => m.text;
const name: Field = (m) => m.name;

/** Each message that carries words for others in the room, and where they are in it. */
const WRITTEN: Record<string, Field> = {
	request: name,
	message: text,
	'message-edit': text,
	'storyteller-message': text,
	'voice-chat': text,
	'voice-chat-edit': text,
	'voice-open-room': name,
	'rename-town': name,
	'name-count': name,
	'take-room': name,
	'count-off': (m) => m.first,
	'open-vote': (m) => m.ability,
	'open-script-vote': (m) => m.options,
	listing: (m) => m.listing,
	feedback: (m) => m.feedback,
	'night-info': (m) => m.info,
	'secret-choice': (m) => m.rule,
	'party-act': (m) => m.action,
	'table-act': (m) => m.act,
	'table-press': text,
	'waiting-voice': (m) => ({ word: stoppedInMessage(m.message) })
};

/** The word that keeps this message to the room from being sent; undefined when it may go. */
export function stoppedInMessage(message: unknown): string | undefined {
	if (typeof message !== 'object' || message === null) return undefined;
	const { type } = message as { type?: unknown };
	const field =
		typeof type === 'string' && Object.hasOwn(WRITTEN, type) ? WRITTEN[type] : undefined;
	return field && stoppedIn(field(message as Record<string, unknown>));
}

/** To the device whose message the room turned down for `word`. Older apps ignore it. */
export interface WordStopped {
	type: 'word-stopped';
	word: string;
}

/** The Storyteller's own names for the seats: one with such a word is left blank for the others. */
export function withoutStoppedNames<S extends { playerName?: unknown }>(seats: S[]): S[] {
	return seats.map((seat) =>
		stoppedIn(seat.playerName) ? { ...seat, playerName: undefined } : seat
	);
}
