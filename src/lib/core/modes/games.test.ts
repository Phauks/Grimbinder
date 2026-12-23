/**
 * Modes and special rules name the games they are written for, each at a version (Trevor,
 * 2026-12-17: "modes will need to be verified against a version number of the game, in case
 * there are updates").
 */
import { describe, expect, it } from 'vitest';
import { BOTC } from '#lib/core/data/ruleset/botc.ts';
import { ALL_RULESETS } from '#lib/core/data/ruleset/index.ts';
import { WEREWOLF } from '#lib/core/data/ruleset/werewolf.ts';
import { checkGames, currentGame, gameFit } from './games.ts';
import { GAME_MODES, STANDARD } from './registry.ts';
import { SPECIAL_RULES } from './rules/index.ts';
import { MINIMAL_EXAMPLE } from './mode-guide.ts';
import { parseGameMode } from './validate.ts';

const issues = (games: unknown): string[] => {
	const out: string[] = [];
	checkGames(games, (path, message) => out.push(`${path}: ${message}`));
	return out;
};

describe('gameFit', () => {
	const file = { games: [{ id: 'botc', version: 1 }] };

	it('fits the game and version it names', () => {
		expect(gameFit(file, { ...BOTC, version: 1 })).toBe('fits');
	});

	it('is for older or newer rules when the game has another version', () => {
		expect(gameFit(file, { ...BOTC, version: 2 })).toBe('older');
		expect(gameFit({ games: [{ id: 'botc', version: 3 }] }, { ...BOTC, version: 2 })).toBe('newer');
	});

	it('is for another game when it does not name this one', () => {
		expect(gameFit(file, WEREWOLF)).toBe('other-game');
	});
});

describe('checkGames', () => {
	it('takes games the app plays, each once, at a whole version', () => {
		expect(issues([currentGame(BOTC), currentGame(WEREWOLF)])).toEqual([]);
	});

	it('lists every problem with its path', () => {
		expect(issues(undefined)).toEqual([
			'games: must name at least one game, each { "id": …, "version": … }'
		]);
		expect(issues([])).toHaveLength(1);
		expect(
			issues([
				{ id: 'chess', version: 1 },
				{ id: 'botc', version: 1.5 },
				{ id: 'botc', version: 1 },
				'x'
			])
		).toEqual([
			`games[0].id: must be a game this app plays (${ALL_RULESETS.map((r) => r.id).join(', ')})`,
			'games[1].version: must be a whole number from 1',
			'games[2].id: names botc twice',
			'games[3]: must be { "id": …, "version": … }'
		]);
	});

	it('refuses a mode file that names no game', () => {
		const file = Object.fromEntries(
			Object.entries(MINIMAL_EXAMPLE).filter(([key]) => key !== 'games')
		);
		const parsed = parseGameMode(file);
		expect(parsed.ok).toBe(false);
		expect(parsed.ok ? [] : parsed.issues).toContain(
			'games: must name at least one game, each { "id": …, "version": … }'
		);
	});
});

describe('the app’s own modes and rules', () => {
	it('are written for the current version of Blood on the Clocktower', () => {
		for (const file of [...GAME_MODES, ...SPECIAL_RULES])
			expect(gameFit(file, BOTC), file.id).toBe('fits');
	});

	it('Standard changes nothing, so it plays every game', () => {
		for (const ruleset of ALL_RULESETS) expect(gameFit(STANDARD, ruleset)).toBe('fits');
	});

	it('only Standard is offered for Werewolf', () => {
		const offered = [...GAME_MODES, ...SPECIAL_RULES].filter(
			(f) => gameFit(f, WEREWOLF) !== 'other-game'
		);
		expect(offered.map((f) => f.id)).toEqual([STANDARD.id]);
	});
});
