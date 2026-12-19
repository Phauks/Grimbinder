import { describe, expect, it } from 'vitest';
import { committedGameData } from '#lib/core/testing/committed-data.ts';
import { isCustomCharacter } from './character-type.ts';
import { loadScript, scriptToJson } from './script.ts';
import { collectionScripts, SCRIPT_COLLECTIONS } from './script-collections.ts';

/** Classic Werewolf's script JSON, as bundled. */
function classicWerewolf(): unknown[] {
	const collection = SCRIPT_COLLECTIONS.find((c) => c.id === 'werewolf');
	return collection ? (collectionScripts(collection)[0]?.json ?? []) : [];
}

// Trevor, 2026-12-17: "custom characters are simply those who are not bundled with the base game".
describe("a game's own characters", () => {
	it('come with the game, so they are not custom', () => {
		const loaded = loadScript(classicWerewolf(), committedGameData()).script;
		expect(loaded?.characters.map((c) => [c.id, c.game, isCustomCharacter(c)])).toEqual([
			['villager', 'werewolf', false],
			['seer', 'werewolf', false],
			['werewolf', 'werewolf', false]
		]);
	});

	it('are custom once changed', () => {
		const changed = classicWerewolf().map((e) =>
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
		const asBotc = classicWerewolf().filter(
			(e) => !(typeof e === 'object' && e !== null && (e as { id?: string }).id === '_meta')
		);
		const loaded = loadScript(asBotc, committedGameData());
		expect(loaded.script).toBeUndefined();
		expect(loaded.problems.map((p) => p.message)).toContain(
			'Werewolf has an unknown character type “werewolf” (expected one of: townsfolk, outsider, minion, demon, traveller, fabled, loric). Skipped.'
		);
	});

	it("stay the game's own after a round trip, as a phone saves the game's script", () => {
		const once = loadScript(classicWerewolf(), committedGameData()).script!;
		const again = loadScript(scriptToJson(once), committedGameData()).script;
		expect(again?.characters.map((c) => [c.id, c.game])).toEqual([
			['villager', 'werewolf'],
			['seer', 'werewolf'],
			['werewolf', 'werewolf']
		]);
	});
});

// Trevor, 2026-12-18: "Collection was missing names for scripts". A script BotC Scripts
// publishes without a `_meta` gets one with the site's name and author, as a script loaded
// from the site does, so New game's list and preview name it.
describe('collection scripts', () => {
	const scripts = SCRIPT_COLLECTIONS.flatMap(collectionScripts);
	it.each(scripts.map((s) => [('scriptId' in s ? s.scriptId : s.id).toString(), s] as const))(
		'%s has a name',
		(_, script) => {
			const meta = script.json.find(
				(e): e is { id: string; name?: unknown } =>
					typeof e === 'object' && e !== null && (e as { id?: unknown }).id === '_meta'
			);
			expect(typeof meta?.name === 'string' && meta.name.trim().length > 0).toBe(true);
		}
	);
});
