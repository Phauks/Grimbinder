import { existsSync } from 'node:fs';
import { afterEach, describe, expect, it } from 'vitest';
import { ICONS_PATH } from '#lib/core/data/icons.ts';
import { wordFileValue } from '#lib/core/modes/word-file.test-support.ts';
import { customGames } from '#lib/features/modes/custom-games.svelte.ts';
import { favouriteGames } from '#lib/features/modes/favourite-games.svelte.ts';
import { gameOptions } from '#lib/features/modes/game-choice.ts';
import werewolfFile from '#lib/core/testing/games/werewolf.game.json' with { type: 'json' };
import { homeGames, PICTURES } from './home-games.ts';

afterEach(() => {
	favouriteGames.show([]);
	customGames.remove('odd-one');
	customGames.remove(werewolfFile.id);
});

describe("Home's games", () => {
	it('are games New game can start or the Workshop has, each with how many can play', () => {
		const startable = gameOptions().map((option) => option.value);
		const games = homeGames(9);
		expect(games).toHaveLength(9);
		for (const game of games) {
			if (game.item === undefined) expect(startable).toContain(game.value);
			else expect(startable).not.toContain(game.value);
			expect(game.name).not.toBe('');
			expect(game.players.min).toBeGreaterThan(0);
			expect(game.players.max).toBeGreaterThan(game.players.min);
		}
	});

	it('start with the starred ones', () => {
		favouriteGames.set('spyfall', true);
		expect(homeGames(9)[0].value).toBe('spyfall');
	});

	it("put a game from the Library before the app's own", () => {
		expect(customGames.add(wordFileValue('crossed-wires')).ok).toBe(true);
		const [first] = homeGames(9);
		expect(first).toMatchObject({ value: 'own:odd-one', name: 'Odd One', pictures: [] });
		expect(first.players.max).toBeGreaterThan(first.players.min);
	});

	it('show a game that left the app until the Library has it, then the one there', () => {
		const werewolf = homeGames(9).filter((game) => game.name === 'Werewolf');
		expect(werewolf).toMatchObject([{ value: 'werewolf', players: werewolfFile.setup }]);
		expect(werewolf[0].item).toBeTruthy();
		expect(customGames.add(werewolfFile).ok).toBe(true);
		const inLibrary = homeGames(9).filter((game) => game.name.includes('Werewolf'));
		expect(inLibrary).toMatchObject([{ value: `own:${werewolfFile.id}` }]);
		expect(inLibrary[0].item).toBeUndefined();
		expect(inLibrary[0].pictures).toHaveLength(3);
	});

	it('draw pictures the app has', () => {
		for (const icon of Object.values(PICTURES).flat())
			expect(existsSync(`static${ICONS_PATH}/${icon}.svg`), icon).toBe(true);
	});
});
