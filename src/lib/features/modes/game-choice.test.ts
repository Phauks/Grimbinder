import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { wordFileValue } from '#lib/core/modes/word-file.test-support.ts';
import imposter from '#lib/core/testing/games/imposter.game.json' with { type: 'json' };
import leadingQuestion from '#lib/core/testing/games/leading-question.game.json' with { type: 'json' };
import { customGames } from './custom-games.svelte.ts';
import {
	ALL_GAMES,
	FIRST_CHOICE,
	gameFile,
	gameOptions,
	gamesLike,
	needsNoStoryteller,
	playersOfGame,
	tooFewFor
} from './game-choice.ts';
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
		expect(needsNoStoryteller(FIRST_CHOICE)).toBe(false);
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

describe('a game beside the others', () => {
	const ODD_ONE = 'own:odd-one';
	const named = () => gamesLike(ODD_ONE).games.map((game) => game.value);

	it('is shown with those in its first category, which is named', () => {
		customGames.add({ ...wordFileValue(), categories: ['Word games', 'Party games'] });
		customGames.add({ ...BAR_THE_DOORS_FILE, categories: ['word games'] });
		expect(gamesLike(ODD_ONE).category).toBe('Word games');
		expect(named()).toEqual([BAR_THE_DOORS]);
	});

	it('is shown with any others when none share it, and never with itself', () => {
		customGames.add({ ...wordFileValue(), categories: ['Nothing like it'] });
		customGames.add(BAR_THE_DOORS_FILE);
		expect(gamesLike(ODD_ONE).category).toBeUndefined();
		expect(named()).toContain(BAR_THE_DOORS);
		expect(named()).not.toContain(ODD_ONE);
	});

	it('has what its file says of it, on the board or on its own screen', () => {
		customGames.add(wordFileValue());
		customGames.add(BAR_THE_DOORS_FILE);
		expect(gameFile(ODD_ONE)?.id).toBe('odd-one');
		expect(gameFile(BAR_THE_DOORS)?.id).toBe(BAR_THE_DOORS_FILE.id);
		expect(gameFile('own:gone')).toBeUndefined();
	});
});

describe('how many can play a game', () => {
	beforeEach(() => {
		for (const game of [imposter, leadingQuestion]) customGames.add(game);
	});
	afterEach(() => {
		for (const game of [imposter, leadingQuestion]) customGames.remove(game.id);
	});

	it('is known for every game in the list', () => {
		for (const { value } of gameOptions()) {
			const { min, max } = playersOfGame(value)!;
			expect(min, value).toBeGreaterThan(1);
			expect(max, value).toBeGreaterThanOrEqual(min);
		}
		expect(playersOfGame(FIRST_CHOICE)).toEqual({ min: 5, max: 20 });
	});

	it('counts one of the people as the Storyteller where a person runs it', () => {
		expect(needsNoStoryteller(FIRST_CHOICE)).toBe(false);
		expect(tooFewFor(FIRST_CHOICE, 5)).toBe(true);
		expect(tooFewFor(FIRST_CHOICE, 6)).toBe(false);
		expect(needsNoStoryteller(`own:${imposter.id}`)).toBe(true);
		expect(tooFewFor(`own:${imposter.id}`, 3)).toBe(false);
		expect(tooFewFor(`own:${leadingQuestion.id}`, 3)).toBe(true);
	});

	it('is too few for nothing while people may still be arriving', () => {
		for (const people of [0, 1, 2]) expect(tooFewFor(FIRST_CHOICE, people)).toBe(false);
	});
});
