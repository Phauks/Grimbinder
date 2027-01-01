import { heartsRules } from '#lib/core/testing/games/game-files.test-support.ts';
import { describe, expect, it } from 'vitest';
import {
	trickDraft,
	withNewPower,
	withNewSuit,
	withNewTwist,
	withoutPower,
	withoutSuit,
	withoutTwist
} from './edit.ts';

describe('changing a trick-taking game in the Game designer', () => {
	const game = trickDraft(heartsRules());

	it('adds a suit under an ID of its own and takes it away', () => {
		const five = withNewSuit(game, 'Stars');
		expect(five.deck.suits.at(-1)).toEqual({ id: 'stars', one: 'Stars', many: 'Stars', icon: 'S' });
		expect(withNewSuit(five, 'Stars').deck.suits.at(-1)!.id).not.toBe('stars');
		expect(withoutSuit(five, 'stars')).toEqual(game);
	});

	it('adds a round card and a power and takes them away', () => {
		const more = withNewPower(withNewTwist(game, 'Low Night'), 'Upside Down');
		expect(more.twists).toEqual([{ id: 'low-night', name: 'Low Night', about: '' }]);
		expect(more.powers.cards).toEqual([
			{ id: 'upside-down', name: 'Upside Down', about: '', does: { kind: 'reverse' } }
		]);
		expect(withoutPower(withoutTwist(more, 'low-night'), 'upside-down')).toEqual(game);
	});

	it('starts from nothing', () => {
		expect(trickDraft(undefined).powers).toEqual({ offer: 1, cards: [] });
	});
});
