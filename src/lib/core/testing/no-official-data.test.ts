/**
 * The app holds together with no official characters at all (Trevor, 2026-12-22: "We are in the
 * process of removing BOTC content"): each of our own games on a board loads, and its own tests
 * pass, on empty `roles.json`, `jinxes.json` and `nightsheet.json`. The screens are checked the
 * same way in e2e/no-official-data.e2e.ts.
 */
import { describe, expect, it } from 'vitest';
import { loadScript } from '#lib/core/data/index.ts';
import { loadGameData } from '#lib/core/data/game-data.ts';
import { NIGHT_MARKERS } from '#lib/core/data/types.ts';
import { runFileTests, testedFile } from '#lib/core/item-tests/file-tests.ts';
import { parseItemTests } from '#lib/core/item-tests/format.ts';
import { BAR_THE_DOORS_FILE, classicScript, MAFIA_FILE, WEREWOLF_FILE } from './games/index.ts';
import { GAME_TESTS } from './item-tests/bundled.ts';

const nothing = loadGameData({
	roles: [],
	jinxes: [],
	nightsheet: { firstNight: [...NIGHT_MARKERS], otherNight: [...NIGHT_MARKERS] }
});

describe.each([
	['bar-the-doors', BAR_THE_DOORS_FILE],
	['mafia', MAFIA_FILE],
	['werewolf', WEREWOLF_FILE]
] as const)('%s with no official characters', (id, game) => {
	const load = () => loadScript(classicScript(game), nothing);

	it('loads whole', () => {
		const { script, problems } = load();
		expect(problems).toEqual([]);
		expect(script?.characters).toHaveLength(classicScript(game).length - 1);
	});

	// Without one, a step's place is guessed from the official characters most like it.
	it('says where each night step goes', () => {
		const guessed = (load().script?.characters ?? []).flatMap((c) => [
			...(c.firstNightReminder && !c.rules?.nightOrder?.first ? [`${c.id} first`] : []),
			...(c.otherNightReminder && !c.rules?.nightOrder?.other ? [`${c.id} other`] : [])
		]);
		expect(guessed).toEqual([]);
	});

	const { file } = parseItemTests(GAME_TESTS[`/src/lib/core/testing/games/${id}.tests.json`]);
	it.each(file!.tests.filter((t) => !t.waits).map((t) => [t.name, t] as const))('%s', (_, test) => {
		const [result] = runFileTests(testedFile(game), { ...file!, tests: [test] }, nothing);
		expect(result.failures.map((f) => f.message)).toEqual([]);
	});
});
