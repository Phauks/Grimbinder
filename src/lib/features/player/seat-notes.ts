/**
 * A player's own notes on each seat of their grim (Trevor, 2026-10-24: "allow players to write
 * notes directly from the grim screen relating to players", as the Storyteller has notes per
 * player). Kept on this phone only, per room, like guesses (grim-guesses.ts); seat ids are new
 * in every game, so a new game starts with none.
 *
 * Each seat keeps several titled notes, as the game's notes (Trevor, 2026-10-26: "to allow
 * for multiple notes per player").
 *
 * Saved with `schemaVersion`, and only the current version is read (no migrations, Trevor
 * 2026-11-10): notes in any other format start empty.
 */
import { readStored, writeStored } from '#lib/ui/stored.ts';
import { readNoteTime } from './note-time.ts';
import type { PlayerNote } from './notebook.ts';

export const SEAT_NOTES_VERSION = 2;

/** Seat id to the player's notes on it, oldest first; a seat with none has no entry. */
export type SeatNotes = Record<string, PlayerNote[]>;

/** A note as written: no `noteId` adds it, with the time it was written. */
export type WrittenNote = Omit<PlayerNote, 'noteId'> & { noteId?: string };

/** A room holds at most this many players, so notes on seats beyond it are dropped. */
const MAX_SEATS = 40;
/** Plenty for one player; older notes beyond it are dropped. */
const MAX_NOTES = 20;
/** A few paragraphs; anything longer is cut, so one note can't fill the device's storage. */
const MAX_NOTE = 4000;
const MAX_TITLE = 200;

const key = (room: string) => `grim-games:play:seat-notes:${room}`;

const isRecord = (v: unknown): v is Record<string, unknown> =>
	typeof v === 'object' && v !== null && !Array.isArray(v);

/** A seat's notes; ones that are not notes, or have nothing in them, are dropped. */
function readNotes(raw: unknown): PlayerNote[] {
	if (!Array.isArray(raw)) return [];
	const seen = new Set<string>();
	const notes = raw.flatMap((item): PlayerNote[] => {
		if (!isRecord(item) || typeof item.noteId !== 'string' || seen.has(item.noteId)) return [];
		const title = typeof item.title === 'string' ? item.title.slice(0, MAX_TITLE) : '';
		const text = typeof item.text === 'string' ? item.text.slice(0, MAX_NOTE) : '';
		if (!title.trim() && !text.trim()) return [];
		seen.add(item.noteId);
		return [
			{ noteId: item.noteId, title, text, hidden: item.hidden === true, ...readNoteTime(item) }
		];
	});
	return notes.slice(-MAX_NOTES);
}

export function parseSeatNotes(raw: unknown): SeatNotes {
	if (!isRecord(raw)) return {};
	const { schemaVersion, notes } = raw;
	if (schemaVersion !== SEAT_NOTES_VERSION || !isRecord(notes)) return {};
	const entries = Object.entries(notes).flatMap(([seatId, value]): [string, PlayerNote[]][] => {
		const list = readNotes(value);
		return list.length ? [[seatId, list]] : [];
	});
	return Object.fromEntries(entries.slice(-MAX_SEATS));
}

/**
 * The notes with this note written on `seatId`: replaced in place, keeping when it was first
 * written, or added at the end with the next free id. A note left with nothing in it is dropped.
 */
export function withSeatNote(notes: SeatNotes, seatId: string, note: WrittenNote): SeatNotes {
	const { [seatId]: list = [], ...rest } = notes;
	const noteId =
		note.noteId ??
		`n${list.reduce((max, n) => Math.max(max, Number(n.noteId.slice(1)) || 0), 0) + 1}`;
	const next = list.some((n) => n.noteId === noteId)
		? list.map((n) => (n.noteId === noteId ? { ...n, ...note, noteId } : n))
		: [...list, { ...note, noteId }];
	return parseSeatNotes({ schemaVersion: SEAT_NOTES_VERSION, notes: { ...rest, [seatId]: next } });
}

/** The notes without `seatId`'s note `noteId`. */
export function withoutSeatNote(notes: SeatNotes, seatId: string, noteId: string): SeatNotes {
	const { [seatId]: list = [], ...rest } = notes;
	const next = list.filter((n) => n.noteId !== noteId);
	return parseSeatNotes({
		schemaVersion: SEAT_NOTES_VERSION,
		notes: next.length ? { ...rest, [seatId]: next } : rest
	});
}

export function readSeatNotes(room: string): SeatNotes {
	return parseSeatNotes(readStored(key(room)));
}

export function writeSeatNotes(room: string, notes: SeatNotes): void {
	writeStored(key(room), { schemaVersion: SEAT_NOTES_VERSION, notes });
}
