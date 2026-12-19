import { describe, expect, it } from 'vitest';
import { committedGameData } from '#lib/core/testing/committed-data.ts';
import { isCustomCharacter } from './character-type.ts';
import {
	builderRuleset,
	DEFAULT_GAME,
	gameCharacterEntries,
	gameCharacters,
	knownGame
} from './game-characters.ts';

// Trevor, 2026-12-18: the builders "choose the game it is built for".
describe('the characters a game offers the builders', () => {
	it("are TPI's for Blood on the Clocktower", () => {
		const data = committedGameData();
		expect(gameCharacters(DEFAULT_GAME, data)).toEqual(data.characters);
		expect(gameCharacterEntries(DEFAULT_GAME).size).toBe(0);
	});

	it("are another game's own, read as that game's, never custom", () => {
		const werewolf = gameCharacters('werewolf', committedGameData());
		expect(werewolf.map((c) => [c.id, c.type, c.game, isCustomCharacter(c)])).toEqual([
			['villager', 'villager', 'werewolf', false],
			['seer', 'villager', 'werewolf', false],
			['werewolf', 'werewolf', 'werewolf', false]
		]);
		expect([...gameCharacterEntries('werewolf').keys()]).toEqual(['villager', 'seer', 'werewolf']);
	});

	it('are none for a game the app does not play', () => {
		expect(gameCharacters('chess', committedGameData())).toEqual([]);
	});

	it('come from a known game, else Blood on the Clocktower', () => {
		expect(knownGame('mafia')).toBe('mafia');
		expect(knownGame('chess')).toBeUndefined();
		expect(knownGame(3)).toBeUndefined();
		expect(builderRuleset('mafia').id).toBe('mafia');
		expect(builderRuleset('chess').id).toBe('botc');
		expect(builderRuleset(undefined).id).toBe('botc');
	});
});
