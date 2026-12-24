import { describe, expect, it } from 'vitest';
import { ALL_GAMES, gameOptions, needsNoStoryteller } from './game-choice.ts';

describe('games with no Storyteller', () => {
	it('are the ones the app runs, and the ones played on their own screen', () => {
		expect(needsNoStoryteller('werewolf')).toBe(true);
		expect(needsNoStoryteller('fake-artist')).toBe(true);
		expect(needsNoStoryteller('botc')).toBe(false);
		expect(needsNoStoryteller('mafia')).toBe(false);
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
