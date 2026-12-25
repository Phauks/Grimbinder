import { describe, expect, it } from 'vitest';
import { holdsAddress, publicBoard } from './public-question.ts';

describe('a web address in a question or answer to people you do not know', () => {
	it.each(['See https://example.com/x', 'www.example.com', 'join mygame.gg now', 'EXAMPLE.COM/a'])(
		'is found in "%s"',
		(text) => expect(holdsAddress('Yes', text)).toBe(true)
	);
	it.each(['Do I say Yes or No?', 'The Imp died.Now what?', 'Night 2.5', 'e.g. the Drunk', ''])(
		'is not seen in "%s"',
		(text) => expect(holdsAddress(text)).toBe(false)
	);
});

describe('the board people you do not know get', () => {
	it('keeps its characters and loses their pictures and links', () => {
		const board = JSON.stringify({
			saved: {
				script: {
					meta: { name: 'Mine', logo: 'https://example.com/logo.png' },
					characters: [
						{ id: 'owl', name: 'Owl', image: ['data:image/png;base64,AAAA', 'https://a.b/c.png'] },
						{ id: 'cat', name: 'Cat', image: 'data:image/png;base64,AAAA', ability: '' }
					]
				},
				seats: 8
			},
			layout: null
		});
		expect(JSON.parse(publicBoard(board)!)).toEqual({
			saved: {
				script: {
					meta: { name: 'Mine' },
					characters: [
						{ id: 'owl', name: 'Owl', image: [] },
						{ id: 'cat', name: 'Cat', ability: '' }
					]
				},
				seats: 8
			},
			layout: null
		});
	});
	it('is none for what is not a board', () => expect(publicBoard('{')).toBeUndefined());
});
