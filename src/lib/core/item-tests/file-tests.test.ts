import { describe, expect, it } from 'vitest';
import { partsOfGame } from '#lib/core/data/ruleset/read.ts';
import { scriptCharacterIds } from '#lib/core/model/characters.ts';
import { parseGame } from '#lib/core/modes/index.ts';
import { committedGameData } from '#lib/core/testing/committed-data.ts';
import { fileContext, runFileTests, testedFile } from './file-tests.ts';
import { parseItemTests, type TestScript } from './format.ts';
import { WEREWOLF, addTestGames } from '#lib/core/testing/games/index.ts';

addTestGames();

/** A game of one's own with two characters of its own, one of them on its script. */
const read = parseGame({
	kind: 'game',
	format: 2,
	id: 'village-wolves',
	name: 'Village Wolves',
	version: 1,
	sources: [],
	setup: {},
	game: partsOfGame(WEREWOLF),
	characters: [
		{ id: 'baker', name: 'Baker', team: 'villager', ability: 'You have no ability.' },
		{ id: 'wolf', name: 'Wolf', team: 'werewolf', ability: 'Each night, kill.' }
	],
	scripts: [{ id: 'wolves-only', name: 'Wolves only', characters: ['wolf'] }]
});
if (!read.ok) throw new Error(read.issues.join('\n'));
const file = testedFile(read.game);
const data = committedGameData();

describe("a game's own characters in its tests", () => {
	it('plays every character the game holds, one of its scripts, or the ones a test lists', () => {
		const idsOn = (script?: TestScript) =>
			scriptCharacterIds(fileContext(file, script, data).script) as string[];
		expect(idsOn()).toEqual(['baker', 'wolf']);
		expect(idsOn('wolves-only')).toEqual(['wolf']);
		expect(idsOn(['wolf', 'baker'])).toEqual(['wolf', 'baker']);
		expect(idsOn('bar-the-doors')).toContain('seer');
	});

	it('seats them and plays by the game’s rules', () => {
		const tests = parseItemTests({
			tests: [
				{
					name: 'the village wins without the Wolf',
					cast: ['wolf', 'baker', 'baker', 'baker', 'baker'],
					steps: [
						{ probe: 'script.game', is: 'village-wolves' },
						{ dies: 'wolf' },
						{ probe: 'game.ends', includes: { winner: 'good' } }
					]
				}
			]
		}).file!;
		expect(runFileTests(file, tests, data)).toEqual([
			{ name: 'the village wins without the Wolf', outcome: 'pass', failures: [] }
		]);
	});
});
