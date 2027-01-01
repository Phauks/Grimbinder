import { describe, expect, it } from 'vitest';
import { readFollowedNotes } from './follow-notes.ts';

describe('a followed player’s notes', () => {
	it('keep what each note and guess is, and nothing else', () => {
		const note = { id: 'n1', title: 'Ben', text: 'Evil?', seatId: 's2', at: 5 };
		const stage = { kind: 'night', number: 1 };
		const sent = {
			notes: [{ ...note, stage, account: 'x' }, { id: 'n2', title: ' ', text: '' }, 'n3'],
			guesses: { s2: ['outlaw', 3, 'type:demon'], s3: [] },
			pads: ['drawn']
		};
		expect(readFollowedNotes(sent)).toEqual({
			notes: [{ ...note, stage }],
			guesses: { s2: ['outlaw', 'type:demon'] }
		});
		expect(readFollowedNotes(undefined)).toEqual({ notes: [], guesses: {} });
	});

	it('never hold one the player hid, its title too', () => {
		const notes = [{ id: 'n1', title: 'My bluff', text: 'Sheriff', hidden: true }];
		expect(readFollowedNotes({ notes }).notes).toEqual([]);
	});

	it('are the newest that fit in one message', () => {
		const notes = Array.from({ length: 300 }, (_, i) => ({
			id: `n${i}`,
			title: '',
			text: 'x'.repeat(5000)
		}));
		const read = readFollowedNotes({ notes }).notes;
		expect(read.map((n) => n.id)).toEqual(['n297', 'n298', 'n299']);
		expect(JSON.stringify(read).length).toBeLessThan(64 * 1024);
	});
});
