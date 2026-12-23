import { describe, expect, it } from 'vitest';
import { emptyFeedback } from './feedback.ts';
import {
	parseVote,
	ratingProgress,
	storytellerRating,
	voteOf,
	type KeptVote
} from './storyteller-rating.ts';

const code = (n: number) => n.toString(16).padStart(64, '0');
const vote = (player: number, game: number, rating?: number, at = game): KeptVote => ({
	by: code(player),
	game: `game-${game}`,
	at,
	...(rating === undefined ? {} : { rating }),
	accolades: []
});
/** Five players over three games, `rating` each time: 15 ratings. */
const enough = (rating = 4) =>
	[1, 2, 3].flatMap((game) => [1, 2, 3, 4, 5].map((player) => vote(player, game, rating)));

describe('storytellerRating', () => {
	it('shows nothing until 10 ratings from 5 players over 3 games', () => {
		expect(storytellerRating([])).toBeUndefined();
		expect(storytellerRating(enough())?.rating).toBe(4);
		expect(storytellerRating(enough().filter((v) => v.game !== 'game-3'))).toBeUndefined();
		expect(storytellerRating(enough().filter((v) => v.by !== code(5)))).toBeUndefined();
		const nine = [...enough().slice(0, 7), vote(1, 3, 4), vote(2, 3, 4)];
		expect(ratingProgress(nine)).toEqual({ ratings: 9, players: 5, games: 3 });
		expect(storytellerRating(nine)).toBeUndefined();
		expect(storytellerRating([...nine, vote(3, 3, 4)])).toBeDefined();
	});

	it('counts each player once, by their latest rating', () => {
		const grudge = Array.from({ length: 20 }, (_, i) => vote(6, i + 1, 0.5));
		const shown = storytellerRating([...enough(5), ...grudge]);
		// (5 x 5 + 0.5) / 6
		expect(shown).toMatchObject({ rating: 4.3, players: 6 });
		expect(storytellerRating([...enough(5), ...grudge, vote(6, 21, 5)])?.rating).toBe(5);
	});

	it('counts accolades from everyone, and no rating from those who gave none', () => {
		const votes = [...enough(), { ...vote(9, 1), accolades: ['pacing' as const] }];
		expect(storytellerRating(votes)).toMatchObject({
			players: 5,
			accolades: [{ id: 'pacing', count: 1 }]
		});
	});
});

describe('votes', () => {
	it('take the Storyteller’s stars, never the game’s, comment or name', () => {
		const feedback = { ...emptyFeedback(), rating: 1, storyteller: 4.5, comment: 'Hello' };
		expect(voteOf(code(1), feedback)).toEqual({ by: code(1), rating: 4.5, accolades: [] });
		expect(voteOf(code(1), { ...emptyFeedback(), rating: 1 }).rating).toBeUndefined();
	});

	it('are checked as they arrive', () => {
		expect(parseVote({ by: code(1), rating: 4, accolades: ['pacing', 'x'] })).toEqual({
			by: code(1),
			rating: 4,
			accolades: ['pacing']
		});
		expect(parseVote({ by: 'Ann', rating: 4, accolades: [] })).toBeUndefined();
		expect(parseVote({ by: code(1), rating: 9, accolades: [] })).toBeUndefined();
	});
});
