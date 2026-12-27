/**
 * Modes and special rules name the games they are written for, each at a version (Trevor,
 * 2026-12-17: "modes will need to be verified against a version number of the game, in case
 * there are updates").
 */
import { standardFor } from './library/standard.ts';
import { describe, expect, it } from 'vitest';
import { MAIN_GAME } from '#lib/core/data/ruleset/main-game.ts';
import { checkGames, currentGame, gameFit } from './games.ts';
import { ALL_MODES } from '#lib/core/testing/game-modes/index.ts';
import { SPECIAL_RULES } from '#lib/core/testing/special-rules/index.ts';
import { MINIMAL_EXAMPLE } from './mode-guide.ts';
import { parseGameMode } from './validate.ts';
import { WEREWOLF, addTestGames, BAR_THE_DOORS } from '#lib/core/testing/games/index.ts';

addTestGames();

const issues = (games: unknown): string[] => {
	const out: string[] = [];
	checkGames(games, (path, message) => out.push(`${path}: ${message}`));
	return out;
};

describe('gameFit', () => {
	const file = { games: [{ id: MAIN_GAME.id, version: 1 }] };

	// A game that says nothing of its older versions.
	const plain = { ...MAIN_GAME, fitsFrom: undefined };

	it('fits the game and version it names', () => {
		expect(gameFit(file, { ...plain, version: 1 })).toBe('fits');
	});

	it('is for older or newer rules when the game has another version', () => {
		expect(gameFit(file, { ...plain, version: 2 })).toBe('older');
		expect(gameFit({ games: [{ id: MAIN_GAME.id, version: 3 }] }, { ...plain, version: 2 })).toBe(
			'newer'
		);
	});

	it('fits every version from the oldest the game says still fits', () => {
		const game = { ...MAIN_GAME, version: 5, fitsFrom: 3 };
		const at = (version: number) => gameFit({ games: [{ id: MAIN_GAME.id, version }] }, game);
		expect([2, 3, 4, 5, 6].map(at)).toEqual(['older', 'fits', 'fits', 'fits', 'newer']);
	});

	it('is for the Workshop’s game when it names one by the id it had in the app', () => {
		const games = [{ id: 'werewolf', version: WEREWOLF.version }];
		expect(gameFit({ games }, WEREWOLF)).toBe('fits');
	});

	it('is for another game when it does not name this one', () => {
		expect(gameFit(file, WEREWOLF)).toBe('other-game');
	});
});

describe('checkGames', () => {
	it('takes games the app plays, each once, at a whole version', () => {
		expect(issues([currentGame(MAIN_GAME), currentGame(WEREWOLF)])).toEqual([]);
	});

	it('lists every problem with its path', () => {
		expect(issues(undefined)).toEqual([
			'games: must name at least one game, each { "id": …, "version": … }'
		]);
		expect(issues([])).toHaveLength(1);
		expect(
			issues([
				{ id: 'My Game', version: 1 },
				{ id: MAIN_GAME.id, version: 1.5 },
				{ id: MAIN_GAME.id, version: 1 },
				'x'
			])
		).toEqual([
			'games[0].id: must be a game’s id: lower-case letters, digits and dashes',
			'games[1].version: must be a whole number from 1',
			'games[2].id: names ' + MAIN_GAME.id + ' twice',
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
	it('are written for a version of Blood on the Clocktower that still fits', () => {
		for (const file of [...ALL_MODES, ...SPECIAL_RULES])
			expect(gameFit(file, MAIN_GAME), file.id).toBe('fits');
	});

	it('each game has its own Standard, which plays it', () => {
		for (const ruleset of [MAIN_GAME, WEREWOLF, BAR_THE_DOORS])
			expect(gameFit(standardFor(ruleset), ruleset)).toBe('fits');
	});

	it('none is offered for a game they aren’t written for', () => {
		const offered = [...ALL_MODES, ...SPECIAL_RULES].filter(
			(f) => gameFit(f, BAR_THE_DOORS) !== 'other-game'
		);
		expect(offered.map((f) => f.id)).toEqual([]);
	});
});
