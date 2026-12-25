import { describe, expect, it } from 'vitest';
import { committedGameData } from '#lib/core/testing/committed-data.ts';
import {
	addTestGames,
	BAR_THE_DOORS,
	BAR_THE_DOORS_FILE,
	classicScript
} from '#lib/core/testing/games/index.ts';
import { isCustomCharacter } from './character-type.ts';
import { loadScript, scriptToJson } from './script.ts';

addTestGames();

/** Bar the Doors' own script, carrying the game. */
const barTheDoors = () => classicScript(BAR_THE_DOORS_FILE);

// Trevor, 2026-12-17: "custom characters are simply those who are not bundled with the base game".
describe("a game's own characters", () => {
	it('come with the game, so they are not custom', () => {
		const loaded = loadScript(barTheDoors(), committedGameData()).script;
		expect(loaded?.characters.length).toBeGreaterThan(2);
		for (const c of loaded!.characters)
			expect([c.game, isCustomCharacter(c)], c.id).toEqual([BAR_THE_DOORS.id, false]);
	});

	it('are custom once changed', () => {
		const changed = barTheDoors().map((e) =>
			typeof e === 'object' && e !== null && (e as { id?: string }).id === 'seer'
				? { ...e, ability: 'Each night, choose a player: you learn their character.' }
				: e
		);
		const seer = loadScript(changed, committedGameData()).script?.characters.find(
			(c) => c.id === 'seer'
		);
		expect(seer?.game).toBeUndefined();
		expect(seer && isCustomCharacter(seer)).toBe(true);
	});

	it("don't load in a script that plays another game, whose types they aren't", () => {
		const asBotc = barTheDoors().filter(
			(e) => !(typeof e === 'object' && e !== null && (e as { id?: string }).id === '_meta')
		);
		const loaded = loadScript(asBotc, committedGameData());
		expect(loaded.script).toBeUndefined();
		expect(loaded.problems.map((p) => p.message)).toContain(
			'Werewolf has an unknown character type “werewolf” (expected one of: townsfolk, outsider, minion, demon, traveller, fabled, loric). Skipped.'
		);
	});

	it("stay the game's own after a round trip, as a phone saves the game's script", () => {
		const once = loadScript(barTheDoors(), committedGameData()).script!;
		const again = loadScript(scriptToJson(once), committedGameData()).script;
		expect(again?.characters.map((c) => [c.id, c.game])).toEqual(
			once.characters.map((c) => [c.id, BAR_THE_DOORS.id])
		);
	});
});
