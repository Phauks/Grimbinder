import { afterEach, describe, expect, it } from 'vitest';
import { wordFileValue } from '#lib/core/modes/word-file.test-support.ts';
import { customGames } from './custom-games.svelte.ts';
import { ALL_GAMES, gameOptions, needsNoStoryteller } from './game-choice.ts';

describe('games with no Storyteller', () => {
	it('are the ones the app runs, and the ones played on their own screen', () => {
		expect(needsNoStoryteller('ultimate-werewolf')).toBe(true);
		customGames.add(wordFileValue());
		expect(needsNoStoryteller('own:odd-one')).toBe(true);
		customGames.remove('odd-one');
		expect(needsNoStoryteller('botc')).toBe(false);
	});
});

describe('searching the games', () => {
	afterEach(() => customGames.remove('odd-one'));
	const found = (search: string, category = ALL_GAMES) =>
		gameOptions(category, search).map((game) => game.value);

	it('finds them by part of the name or by category, whatever the case', () => {
		customGames.add({ ...wordFileValue(), categories: ['Word games'] });
		expect(found(' ultimate ')).toEqual(['ultimate-werewolf']);
		expect(found('WORD games')).toEqual(['own:odd-one']);
		expect(found('no such game')).toEqual([]);
	});

	it('lists every game while nothing is typed, and stays in the category picked', () => {
		expect(found('')).toEqual(gameOptions().map((game) => game.value));
		expect(found('ultimate', 'word games')).toEqual([]);
	});
});
