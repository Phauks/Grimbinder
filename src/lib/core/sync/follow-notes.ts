/**
 * A followed player's own notes and guesses, as their device sends them to whoever follows them,
 * where the player chose to (room-follow.ts). The room passes them on and keeps nothing. A note
 * whose text the player hid is never in them.
 */
import type { SeatId } from '#lib/core/model/index.ts';
import type { CharacterId } from '#lib/core/data/index.ts';
import { parsePlayersPhase, type PlayersPhase } from '#lib/core/rules/game-phase.ts';

/** One of the player's notes: on a seat, or on the game. */
export interface FollowedNote {
	id: string;
	title: string;
	text: string;
	seatId?: SeatId;
	/** When it was written (epoch ms, the player's own clock), and where the game was up to. */
	at?: number;
	stage?: PlayersPhase;
}

export interface FollowedNotes {
	/** Oldest first. */
	notes: FollowedNote[];
	/** Each seat's guessed characters, or guessed types, main guess first. */
	guesses: Record<SeatId, CharacterId[]>;
}

const MAX_NOTES = 200;
const MAX_TITLE = 200;
const MAX_TEXT = 4000;
const MAX_ID = 64;
/** All the words together: well under what a device may send the room in one message. */
const MAX_ALL = 12_000;
const MAX_SEATS = 40;
const MAX_GUESSES = 3;

const isRecord = (v: unknown): v is Record<string, unknown> =>
	typeof v === 'object' && v !== null && !Array.isArray(v);
const isId = (v: unknown): v is string => typeof v === 'string' && !!v && v.length <= MAX_ID;
const words = (v: unknown, most: number) => (typeof v === 'string' ? v.slice(0, most) : '');

function readNote(raw: unknown): FollowedNote[] {
	if (!isRecord(raw) || !isId(raw.id) || raw.hidden === true) return [];
	const title = words(raw.title, MAX_TITLE);
	const text = words(raw.text, MAX_TEXT);
	if (!title.trim() && !text.trim()) return [];
	const stage = parsePlayersPhase(raw.stage);
	return [
		{
			id: raw.id,
			title,
			text,
			...(isId(raw.seatId) && { seatId: raw.seatId as SeatId }),
			...(typeof raw.at === 'number' && Number.isFinite(raw.at) && { at: raw.at }),
			...(stage && { stage })
		}
	];
}

/** Notes and guesses as a device sent them, each part checked: the newest notes that fit. */
export function readFollowedNotes(raw: unknown): FollowedNotes {
	const sent = isRecord(raw) ? raw : {};
	const all = (Array.isArray(sent.notes) ? sent.notes.slice(-MAX_NOTES) : []).flatMap(readNote);
	let left = MAX_ALL;
	const notes = all
		.toReversed()
		.filter((note) => (left -= note.title.length + note.text.length) >= 0)
		.toReversed();
	const guesses = Object.entries(isRecord(sent.guesses) ? sent.guesses : {})
		.slice(0, MAX_SEATS)
		.flatMap(([seatId, list]): [string, CharacterId[]][] => {
			const ids = Array.isArray(list) ? list.filter(isId).slice(0, MAX_GUESSES) : [];
			return isId(seatId) && ids.length ? [[seatId, ids as CharacterId[]]] : [];
		});
	return { notes, guesses: Object.fromEntries(guesses) };
}
