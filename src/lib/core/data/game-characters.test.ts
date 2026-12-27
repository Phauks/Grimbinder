import { MAIN_GAME } from '#lib/core/data/ruleset/main-game.ts';
import { describe, expect, it } from 'vitest';
import { testGameData } from '#lib/core/testing/game-data.ts';
import { isCustomCharacter } from './character-type.ts';
import {
	builderRuleset,
	DEFAULT_GAME,
	gameCharacterEntries,
	gameCharacters,
	knownGame
} from './game-characters.ts';
import { addTestGames, BAR_THE_DOORS } from '#lib/core/testing/games/index.ts';

addTestGames();

// Trevor, 2026-12-18: the builders "choose the game it is built for".
describe('the characters a game offers the builders', () => {
	it("are the app's own data for the main game while its file isn't in the Library", () => {
		const data = testGameData();
		expect(gameCharacters(DEFAULT_GAME, data)).toEqual(data.characters);
		expect(gameCharacterEntries(DEFAULT_GAME).size).toBe(0);
	});

	it("are another game's own, read as that game's, never custom", () => {
		const werewolf = gameCharacters(BAR_THE_DOORS.id, testGameData());
		expect(werewolf.length).toBeGreaterThan(2);
		expect(werewolf.filter((c) => c.game !== BAR_THE_DOORS.id || isCustomCharacter(c))).toEqual([]);
		expect([...gameCharacterEntries(BAR_THE_DOORS.id).keys()]).toEqual(werewolf.map((c) => c.id));
	});

	it('are none for a game the app does not play', () => {
		expect(gameCharacters('chess', testGameData())).toEqual([]);
	});

	it('come from a known game, else the main game', () => {
		expect(knownGame(BAR_THE_DOORS.id)).toBe(BAR_THE_DOORS.id);
		expect(knownGame('chess')).toBeUndefined();
		expect(knownGame(3)).toBeUndefined();
		expect(builderRuleset(BAR_THE_DOORS.id).id).toBe(BAR_THE_DOORS.id);
		expect(builderRuleset('chess').id).toBe(MAIN_GAME.id);
		expect(builderRuleset(undefined).id).toBe(MAIN_GAME.id);
	});
});
