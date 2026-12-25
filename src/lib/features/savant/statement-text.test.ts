import { describe, expect, it } from 'vitest';
import { noteText, savedStatements } from './statement-text.ts';

// The Snake Oil Seller's day note keeps the statements given today
// (Snake Oil Seller: one true and one false each day).
const PREFIXES = ['True: ', 'False: '];

describe('the Snake Oil Seller note', () => {
	it('reads back the statements saved in it, and what else was written', () => {
		const note = 'Asked about the Hexer\nTrue: Seat 2 is evil\nFalse: Seat 5 is the Demon';
		expect(savedStatements(note, PREFIXES)).toEqual({
			statements: [
				{ words: 'Seat 2 is evil', truth: true },
				{ words: 'Seat 5 is the Demon', truth: false }
			],
			rest: 'Asked about the Hexer'
		});
	});

	it('replaces the saved statements when saved again, keeping the rest', () => {
		const first = noteText('Asked about the Hexer', ['True: A', 'False: B'], PREFIXES);
		const second = noteText(first, ['True: C', 'False: D'], PREFIXES);
		expect(second).toBe('Asked about the Hexer\nTrue: C\nFalse: D');
	});
});
