import { describe, expect, it } from 'vitest';
import {
	addNote,
	deleteNote,
	emptyNotebook,
	isBlankNote,
	mergeNotebooks,
	readNotebook,
	NOTEBOOK_VERSION,
	scriptKey,
	updateNote,
	type PlayerNotebook
} from './notebook.ts';

/** A notebook holding one empty note, `n1`, as "+ New note" leaves it. */
const oneNote = (now = 0) => addNote(emptyNotebook('edition:tb', now)).book;

describe('player notebook', () => {
	it('keys official editions by id and custom scripts by name', () => {
		expect(scriptKey({ edition: 'tb', name: 'Trouble Brewing' })).toBe('edition:tb');
		expect(scriptKey({ name: ' My Script ' })).toBe('script:my script');
	});

	it('starts with no notes', () => {
		expect(emptyNotebook('edition:tb', 0)).toEqual({
			schemaVersion: NOTEBOOK_VERSION,
			scriptKey: 'edition:tb',
			notes: [],
			updatedAt: 0
		});
	});

	it('drops blank notes', () => {
		const old = {
			schemaVersion: 6,
			scriptKey: 'edition:bmr',
			notes: [
				{ noteId: 'n1', title: '', text: ' ', hidden: false },
				{ noteId: 'n2', title: 'Bluff', text: '', hidden: false }
			],
			updatedAt: 1
		};
		expect(readNotebook(old)?.notes).toEqual([
			{ noteId: 'n2', title: 'Bluff', text: '', hidden: false }
		]);
		expect(isBlankNote({ title: ' ', text: '\n' })).toBe(true);
		expect(isBlankNote({ title: '', text: 'x' })).toBe(false);
	});

	it('adds, edits and deletes titled notes with ids that never repeat', () => {
		let book = oneNote();
		const first = addNote(book);
		book = updateNote(first.book, first.noteId, { title: 'Bluffs', text: 'Card Counter, Deputy' });
		expect(book.notes[1]).toEqual({
			noteId: 'n2',
			title: 'Bluffs',
			text: 'Card Counter, Deputy',
			hidden: false
		});
		book = deleteNote(book, 'n1');
		const second = addNote(book);
		expect(second.noteId).toBe('n3');
	});

	it('reads a saved notebook and refuses data it does not understand', () => {
		const book = updateNote(oneNote(5), 'n1', { title: 'Evil team' });
		expect(readNotebook(JSON.parse(JSON.stringify(book)))).toEqual(book);
		expect(readNotebook({ schemaVersion: 99, scriptKey: 'edition:tb' })).toBeUndefined();
		expect(readNotebook('nope')).toBeUndefined();
		expect(readNotebook({ schemaVersion: 4 })).toBeUndefined();
		expect(readNotebook({ schemaVersion: 5, scriptKey: 'edition:tb', notes: [] })).toBeUndefined();
	});

	it('keeps when a note was written', () => {
		const time = { at: 7, stage: { kind: 'day', number: 1 } as const };
		const { book, noteId } = addNote(emptyNotebook('edition:tb', 0), time);
		const edited = updateNote(book, noteId, { text: 'Card Counter: 0' });
		expect(edited.notes[0]).toMatchObject(time);
		expect(readNotebook(JSON.parse(JSON.stringify(edited)))).toEqual(edited);
	});

	it('keeps each note hidden or shown on its own', () => {
		const book = updateNote(oneNote(5), 'n1', { title: 'Evil team', hidden: true });
		expect(book.notes[0].hidden).toBe(true);
		expect(addNote(book).book.notes[1].hidden).toBe(false);
		expect(readNotebook(JSON.parse(JSON.stringify(book)))).toEqual(book);
	});
});

// Trevor, 2026-12-18: "account sync should sync everything", player notes included.
describe('notes from two devices', () => {
	const book = (...notes: [id: string, text: string][]): PlayerNotebook => ({
		...emptyNotebook('edition:tb', 1),
		notes: notes.map(([noteId, text]) => ({ noteId, title: '', text, hidden: false }))
	});
	const texts = (b: PlayerNotebook) => b.notes.map((n) => n.text);

	it('takes each device’s change to different notes', () => {
		const base = book(['n1', 'one'], ['n2', 'two']);
		const mine = book(['n1', 'one, here'], ['n2', 'two']);
		const theirs = book(['n1', 'one'], ['n2', 'two, there'], ['n3', 'three']);
		expect(texts(mergeNotebooks(base, mine, theirs))).toEqual(['one, here', 'two, there', 'three']);
	});

	it('keeps a note changed on both twice, each under its own id', () => {
		const merged = mergeNotebooks(book(['n1', 'one']), book(['n1', 'here']), book(['n1', 'there']));
		expect(texts(merged)).toEqual(['there', 'here']);
		expect(new Set(merged.notes.map((n) => n.noteId)).size).toBe(2);
	});

	it('lets a delete go through unless the note was changed on the other device', () => {
		const base = book(['n1', 'one'], ['n2', 'two']);
		expect(texts(mergeNotebooks(base, book(['n2', 'two']), base))).toEqual(['two']);
		expect(
			texts(mergeNotebooks(base, book(['n2', 'two']), book(['n1', 'changed'], ['n2', 'two'])))
		).toEqual(['changed', 'two']);
	});

	it('loses nothing when both had notes before either was synced', () => {
		const merged = mergeNotebooks(undefined, book(['n1', 'here']), book(['n1', 'there']));
		expect(texts(merged)).toEqual(['there', 'here']);
	});
});
