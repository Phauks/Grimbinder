import { describe, expect, it } from 'vitest';
import {
	ALL_GAMES,
	gameOptions,
	needsNoStoryteller,
	playersOfGame,
	tooFewFor
} from './game-choice.ts';

describe('games with no Storyteller', () => {
	it('are the ones the app runs, and the ones played on their own screen', () => {
		expect(needsNoStoryteller('ultimate-werewolf')).toBe(true);
		expect(needsNoStoryteller('fake-artist')).toBe(true);
		expect(needsNoStoryteller('botc')).toBe(false);
	});
});

describe('searching the games', () => {
	const found = (search: string, category = ALL_GAMES) =>
		gameOptions(category, search).map((game) => game.value);

	it('finds them by part of the name or by category, whatever the case', () => {
		expect(found(' crooked ')).toEqual(['crooked-council']);
		expect(found('WORD games')).toContain('imposter');
		expect(found('no such game')).toEqual([]);
	});

	it('lists every game while nothing is typed, and stays in the category picked', () => {
		expect(found('')).toEqual(gameOptions().map((game) => game.value));
		expect(found('crooked', 'word games')).toEqual([]);
	});
});

describe('how many can play a game', () => {
	it('is known for every game in the list', () => {
		for (const { value } of gameOptions()) {
			const { min, max } = playersOfGame(value)!;
			expect(min, value).toBeGreaterThan(1);
			expect(max, value).toBeGreaterThanOrEqual(min);
		}
		expect(playersOfGame('botc')).toEqual({ min: 5, max: 20 });
	});

	it('counts one of the people as the Storyteller where a person runs it', () => {
		expect(needsNoStoryteller('botc')).toBe(false);
		expect(tooFewFor('botc', 5)).toBe(true);
		expect(tooFewFor('botc', 6)).toBe(false);
		expect(needsNoStoryteller('imposter')).toBe(true);
		expect(tooFewFor('imposter', 3)).toBe(false);
		expect(tooFewFor('insider', 3)).toBe(true);
	});

	it('is too few for nothing while people may still be arriving', () => {
		for (const people of [0, 1, 2]) expect(tooFewFor('botc', people)).toBe(false);
	});
});
