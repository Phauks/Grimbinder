import { describe, expect, it } from 'vitest';
import { FIRST_GAME } from '#lib/core/data/games/first-game.ts';
import { MAX_POST_TITLE } from '#lib/core/forum/forum.ts';
import { forumPost } from './rulings-text.ts';

const facts = { game: 'First Round', gameId: FIRST_GAME.item, players: 8 };

describe('a question taken to the forum', () => {
	it('is the title, with its answers and game below', () => {
		expect(forumPost(' Can the dead nominate? ', ['Yes', 'No'], facts)).toEqual({
			board: 'rulings',
			game: FIRST_GAME.id,
			title: 'Can the dead nominate?',
			text: 'Yes or No\n\nFirst Round · 8 players'
		});
	});

	it('is in full below a shortened title when it is too long for one', () => {
		const long = 'The Barkeep is drunk and '.repeat(8).trim();
		const { title, text } = forumPost(long, [], facts);
		expect(title!.length).toBeLessThanOrEqual(MAX_POST_TITLE);
		expect(title).toMatch(/^The Barkeep is drunk and .*\w…$/);
		expect(text).toBe(`${long}\n\nFirst Round · 8 players`);
	});

	it('names no game the forum doesn’t list', () => {
		expect(forumPost('Why?', [], { ...facts, gameId: undefined }).game).toBeUndefined();
	});
});
