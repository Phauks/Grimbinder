import { afterEach, describe, expect, it } from 'vitest';
import { wordFileValue } from '#lib/core/modes/word-file.test-support.ts';
import { customGames } from './custom-games.svelte.ts';
import { ALL_GAMES, gameOptions, needsNoStoryteller } from './game-choice.ts';
import { BAR_THE_DOORS_FILE } from '#lib/core/testing/games/index.ts';

const BAR_THE_DOORS = `own:${BAR_THE_DOORS_FILE.id}`;
afterEach(() => {
	customGames.remove('odd-one');
	customGames.remove(BAR_THE_DOORS_FILE.id);
});

describe('games with no Storyteller', () => {
	it('are the ones the app runs, and the ones played on their own screen', () => {
		customGames.add(BAR_THE_DOORS_FILE);
		expect(needsNoStoryteller(BAR_THE_DOORS)).toBe(true);
		customGames.add(wordFileValue());
		expect(needsNoStoryteller('own:odd-one')).toBe(true);
		expect(needsNoStoryteller('botc')).toBe(false);
	});
});

describe('searching the games', () => {
	const found = (search: string, category = ALL_GAMES) =>
		gameOptions(category, search).map((game) => game.value);

	it('finds them by part of the name or by category, whatever the case', () => {
		customGames.add({ ...wordFileValue(), categories: ['Word games'] });
		customGames.add(BAR_THE_DOORS_FILE);
		expect(found(' bar THE ')).toEqual([BAR_THE_DOORS]);
		expect(found('WORD games')).toEqual(['own:odd-one']);
		expect(found('no such game')).toEqual([]);
	});

	it('lists every game while nothing is typed, and stays in the category picked', () => {
		expect(found('')).toEqual(gameOptions().map((game) => game.value));
		customGames.add(BAR_THE_DOORS_FILE);
		expect(found('bar the', 'word games')).toEqual([]);
	});
});
