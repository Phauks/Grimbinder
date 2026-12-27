import { existsSync } from 'node:fs';
import { afterEach, describe, expect, it } from 'vitest';
import { FIRST_GAME } from '#lib/core/data/games/first-game.ts';
import { ICONS_PATH } from '#lib/core/data/icons.ts';
import { wordFileValue } from '#lib/core/modes/word-file.test-support.ts';
import { customGames } from '#lib/features/modes/custom-games.svelte.ts';
import { favouriteGames } from '#lib/features/modes/favourite-games.svelte.ts';
import { FIRST_CHOICE, gameOptions } from '#lib/features/modes/game-choice.ts';
import beforeSunup from '#lib/core/testing/games/before-sunup.game.json' with { type: 'json' };
import crookedCouncil from '#lib/core/testing/games/crooked-council.game.json' with { type: 'json' };
import imposter from '#lib/core/testing/games/imposter.game.json' with { type: 'json' };
import pieThief from '#lib/core/testing/games/pie-thief.game.json' with { type: 'json' };
import sketchyCharacter from '#lib/core/testing/games/sketchy-character.game.json' with { type: 'json' };
import twoCabins from '#lib/core/testing/games/two-cabins.game.json' with { type: 'json' };
import werewolfFile from '#lib/core/testing/games/werewolf.game.json' with { type: 'json' };
import { homeGames, PICTURES } from './home-games.ts';

afterEach(() => {
	favouriteGames.show([]);
	for (const { id } of [...customGames.all]) customGames.remove(id);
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
		for (const file of [werewolfFile, imposter]) expect(customGames.add(file).ok).toBe(true);
		favouriteGames.set(`own:${imposter.id}`, true);
		expect(homeGames(9)[0].value).toBe(`own:${imposter.id}`);
		favouriteGames.show([FIRST_CHOICE]);
		expect(homeGames(9)[0].value).toBe(FIRST_CHOICE);
	});

	it('put the game New game opens on first, then one from the Library', () => {
		expect(customGames.add(wordFileValue()).ok).toBe(true);
		const [opensOn, first] = homeGames(9);
		expect(opensOn).toMatchObject({ value: `own:${FIRST_GAME.id}`, name: 'Last Orders' });
		expect(opensOn.pictures).toHaveLength(3);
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

	it.each([beforeSunup, pieThief, crookedCouncil, imposter, sketchyCharacter, twoCabins])(
		'show $name as its Workshop file has it, then the one in the Library',
		(file) => {
			const named = () => homeGames(10).filter((game) => game.name === file.name);
			const [{ item, icon, players, pictures }] = named();
			expect(item).toBeTruthy();
			expect(players).toMatchObject({ min: file.game.setup.min, max: file.game.setup.max });
			expect(pictures.length > 0 || icon !== 'grimoire').toBe(true);
			expect(customGames.add(file).ok).toBe(true);
			expect(named()).toMatchObject([{ value: `own:${file.id}`, players }]);
			expect(named()[0].item).toBeUndefined();
			expect(named()[0].pictures).toHaveLength(pictures.length);
		}
	);

	it('draw pictures the app has', () => {
		for (const icon of Object.values(PICTURES).flat())
			expect(existsSync(`static${ICONS_PATH}/${icon}.svg`), icon).toBe(true);
	});
});
