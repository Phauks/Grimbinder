/**
 * The games we publish on the Workshop as Wildheart, as files (Trevor, 2026-12-23: "Werewolf and
 * Mafia should not be built into the app. All should be workshop items"): what goes to the
 * Workshop is these, so each reads as a shared file and passes its own tests here.
 */
import { describe, expect, it } from 'vitest';
import { isCustomCharacter } from '#lib/core/data/character-type.ts';
import { homebrewImage } from '#lib/core/data/icons.ts';
import { NO_GAME_DATA } from '#lib/core/data/game-data.ts';
import lastOrders from '#lib/core/data/games/last-orders.game.json' with { type: 'json' };
import { loadScript, toScript } from '#lib/core/data/script.ts';
import { runFileTests, testedFile } from '#lib/core/item-tests/file-tests.ts';
import { parseItemTests } from '#lib/core/item-tests/format.ts';
import { gameScriptJson, gameScripts, isTableFile, type GameFile } from '#lib/core/modes/index.ts';
import { readGameFile } from '#lib/core/modes/kept-files.ts';
import { checkSharedFile } from '#lib/core/modes/shared-file.ts';
import { ownScriptFacts } from '#lib/core/sync/own-files.ts';
import { testGameData } from '../game-data.ts';

const data = testGameData();
/** The last is the one that also comes with the app. */
const all = import.meta.glob<object>(['./*.game.json', '../../data/games/*.game.json'], {
	eager: true,
	import: 'default'
});
/** Games on a board; the ones the app runs itself are checked in `workshop/published-games.test.ts`. */
const files = Object.fromEntries(Object.entries(all).filter(([, file]) => !isTableFile(file)));
const tests = import.meta.glob('./*.tests.json', { eager: true, import: 'default' });
/** A game may carry well over a thousand tests of its own, which run as one here. */
const OWN_TESTS_MS = 60_000;
const icons = import.meta.glob('/static/data/icons/*/*.svg');

describe.each(Object.entries(files))('%s', (path, file) => {
	const read = readGameFile(file);
	const game = (read.ok ? read.game : undefined) as GameFile;
	const scripts = () =>
		gameScripts(game).map((s) => loadScript(gameScriptJson(game, s), data).script!);

	it('reads as a file someone shares', () => {
		expect(read.ok ? [] : read.issues).toEqual([]);
		expect(checkSharedFile('game', file, data).ok).toBe(true);
	});

	it('passes its own tests', { timeout: OWN_TESTS_MS }, () => {
		const { file: own, problems } = parseItemTests(
			tests[path.replace(/^.*\/(.+)\.game\./, './$1.tests.')]
		);
		expect(problems).toEqual([]);
		const results = runFileTests(testedFile(game), own!, data);
		expect(results.length).toBeGreaterThan(0);
		expect(results.flatMap((r) => r.failures.map((f) => `${r.name}: ${f.message}`))).toEqual([]);
	});

	it('has characters that are its own, not custom, each with a picture the app has', () => {
		for (const script of scripts()) {
			expect(script.characters.length).toBeGreaterThan(0);
			for (const character of script.characters) {
				expect(isCustomCharacter(character)).toBe(false);
				const image = homebrewImage(character.image, character.type, undefined, false);
				expect(icons).toHaveProperty([`/static${image}`]);
			}
		}
	});

	it('is still the Storyteller’s own file to a phone, which is asked before trusting it', () => {
		for (const script of scripts()) expect(ownScriptFacts(toScript(script), 1)).toBeDefined();
	});
});

it(
	'plays Last Orders the same as a game from the Workshop, with its clashes',
	{ timeout: OWN_TESTS_MS },
	() => {
		const read = readGameFile({ ...lastOrders, id: 'another-game' });
		if (!read.ok) throw new Error(read.issues.join('\n'));
		const { file: own } = parseItemTests(tests['./last-orders.tests.json']);
		const results = runFileTests(testedFile(read.game as GameFile), own!, NO_GAME_DATA);
		expect(results.flatMap((r) => r.failures.map((f) => `${r.name}: ${f.message}`))).toEqual([]);
	}
);
