/**
 * When each of the Storyteller's notes was first written (M168, Trevor 2026-12-23: notes "by
 * day and night"), read from the game's log: the notes themselves carry no time. Editing a note
 * or giving it to someone else keeps when it was written.
 */
import type { NoteOwner } from './commands.ts';
import { appliedEntries } from './applied-entries.ts';
import type { GameLog } from './log.ts';

export interface NoteWritten {
	/** Its place among the log's entries: a later note has a higher one. */
	order: number;
	/** Milliseconds since the epoch. */
	at: number;
	/** The days begun by then, as `game.pastDays.length`. */
	days: number;
}

/** One note among all of the game's, as ids repeat between the game's and each player's. */
export const noteKey = (owner: NoteOwner, noteId: string): string => `${owner}/${noteId}`;

/** When every note in the game now was written, by `noteKey`. */
export function notesWritten(log: GameLog): Map<string, NoteWritten> {
	const written = new Map<string, NoteWritten>();
	let days = 0;
	for (const [order, { at, events }] of appliedEntries(log).entries()) {
		/** The note a `MoveNote` takes off one owner before it gives it to the next. */
		let moved: NoteWritten | undefined;
		const save = (key: string) => {
			if (!written.has(key)) written.set(key, moved ?? { order, at, days });
		};
		const remove = (key: string) => {
			moved = written.get(key);
			written.delete(key);
		};
		for (const event of events) {
			if (event.type === 'DayStarted') days += 1;
			else if (event.type === 'GameNoteSet') save(noteKey('game', event.note.noteId));
			else if (event.type === 'SeatNoteSaved') save(noteKey(event.seatId, event.note.noteId));
			else if (event.type === 'GameNoteDeleted') remove(noteKey('game', event.noteId));
			else if (event.type === 'SeatNoteDeleted') remove(noteKey(event.seatId, event.noteId));
		}
	}
	return written;
}
