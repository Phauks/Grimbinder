/**
 * The modes and rules inside a game of one's own (Trevor, 2026-12-22, picked "one section, with
 * Try"): checked with the game's file, and played as files of its own.
 */
import { describe, expect, it } from 'vitest';
import { committedGameData } from '#lib/core/testing/committed-data.ts';
import { partsOfGame } from '#lib/core/data/ruleset/read.ts';
import { WEREWOLF } from '#lib/core/data/ruleset/werewolf.ts';
import { combineRules } from './combine.ts';
import { gameFit, gameFileRuleset } from './games.ts';
import { gamePicks } from './held-files.ts';
import { gameRuleOf, keptSpecialRules, readGameModeFile, upgradeFile } from './kept-files.ts';
import { STANDARD } from './library/standard.ts';
import { checkSharedFile } from './shared-file.ts';
import { parseGame } from './validate.ts';

const silent = {
	format: 2,
	id: 'silent',
	name: 'Silent village',
	sources: [],
	setup: {},
	game: { death: { reveal: 'none', speak: false, vote: 'none' } }
};
const restless = {
	...silent,
	id: 'restless',
	name: 'Restless dead',
	conflictsWith: { rules: ['moon'] },
	game: { death: { reveal: 'character', speak: true, vote: 'once' } }
};
const moon = {
	kind: 'special-rule',
	format: 2,
	id: 'moon',
	name: 'Full moon',
	sources: [],
	setup: { text: ['Every third night the wolves choose two players.'] }
};
const file = {
	kind: 'game',
	format: 2,
	id: 'village-wolves',
	name: 'Village Wolves',
	version: 3,
	sources: [],
	setup: {},
	game: partsOfGame(WEREWOLF),
	modesAndRules: [silent, restless, moon]
};
const read = (value: unknown = file) => {
	const parsed = parseGame(value);
	if (!parsed.ok) throw new Error(parsed.issues.join('\n'));
	return parsed.game;
};
const issues = (value: unknown) => {
	const parsed = parseGame(value);
	return parsed.ok ? [] : parsed.issues;
};

describe('a game’s own modes and rules', () => {
	it('are kept in its file, and left out when it has none', () => {
		expect(read().modesAndRules).toEqual([silent, restless, moon]);
		expect(read({ ...file, modesAndRules: [] })).not.toHaveProperty('modesAndRules');
		expect(checkSharedFile('game', file, committedGameData()).ok).toBe(true);
	});

	it('name each problem inside the one it is in', () => {
		const found = issues({
			...file,
			modesAndRules: [
				{ ...silent, name: '' },
				{ ...silent, games: [{ id: 'werewolf', version: 1 }] },
				{ ...moon, setup: { nonsense: true } },
				'moon'
			]
		}).map((i) => i.split(': ')[0]);
		expect(found).toEqual([
			'modesAndRules[0].name',
			'modesAndRules[1].games',
			'modesAndRules[1].id',
			'modesAndRules[2].setup.nonsense',
			'modesAndRules[3]'
		]);
	});

	it('are checked against the game’s own parts', () => {
		const types = [{ ...partsOfGame(WEREWOLF).types[0], id: 'other' }];
		expect(
			issues({ ...file, modesAndRules: [{ ...silent, game: { types } }] }).some((i) =>
				i.endsWith('with Village Wolves')
			)
		).toBe(true);
	});

	it('play as files written for that game, and show their conflicts', () => {
		const game = read();
		const picks = gamePicks(game);
		expect(picks.map((p) => p.id)).toEqual([
			'village-wolves-silent',
			'village-wolves-restless',
			'village-wolves-moon'
		]);
		expect(picks.map((p) => gameFit(p, gameFileRuleset(game)))).toEqual(['fits', 'fits', 'fits']);
		expect(combineRules(STANDARD, picks).conflicts).toEqual([
			{ ids: ['village-wolves-silent', 'village-wolves-restless'], part: 'game.death' },
			{ ids: ['village-wolves-restless', 'village-wolves-moon'] }
		]);
	});

	it('still read from a game in progress, whose device may not have the game', () => {
		const [mode, , rule] = gamePicks(read());
		expect(readGameModeFile(mode).ok).toBe(false);
		if (rule.kind !== 'special-rule') throw new Error('not a rule');
		expect(keptSpecialRules([gameRuleOf(rule)])).toEqual([rule]);
	});

	it('are upgraded with their game, each as a file of its own', () => {
		const seen: unknown[] = [];
		const up = upgradeFile(
			{ ...file, revision: 50 },
			{
				50: (f) => {
					seen.push(f.games);
					return { ...f, touched: true };
				}
			},
			51
		);
		const games = [{ id: 'village-wolves', version: 3 }];
		expect(seen).toEqual([undefined, games, games, games]);
		expect(up.ok && up.file).toMatchObject({
			touched: true,
			modesAndRules: [{ ...silent, touched: true }, { touched: true }, { touched: true }]
		});
	});
});
