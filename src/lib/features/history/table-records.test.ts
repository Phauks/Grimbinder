import { listed } from '#lib/core/testing/word-games/lists.ts';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { clueResult } from '#lib/core/stats/table-results.ts';
import { startClues, voted } from '#lib/core/word-games/clues.ts';
import { placeFileValue } from '#lib/core/modes/place-file.test-support.ts';
import { wordFileValue } from '#lib/core/modes/word-file.test-support.ts';
import { wordRules } from '#lib/core/testing/games/game-files.test-support.ts';
import { customGames } from '#lib/features/modes/custom-games.svelte.ts';
import { gameName, teamName, teamSide, winningTeams } from './history-games.ts';
import { keepOnEnd, tableRecords } from './table-records.ts';

const players = ['Ana', 'Ben', 'Cy', 'Dee', 'Eve'];
const places = { players, rounds: 1, counts: {}, ...listed('places') };

describe('the games played without a board, as History counts them', () => {
	it('names a game from the Library and its teams in its own words', () => {
		customGames.add(placeFileValue());
		customGames.add(wordFileValue('sketchy-character'));
		expect(gameName('where-are-we')).toBe('Where Are We');
		expect(teamName('where-are-we', 'stranger')).toBe('Stranger');
		expect(teamSide('odd-one', 'phony')).toBe('evil');
		expect(teamSide('odd-one', 'dead-line')).toBeUndefined();
		customGames.remove('where-are-we');
		customGames.remove('odd-one');
	});
});

describe('keeping their records on this device', () => {
	beforeEach(() => {
		const items = new Map<string, string>();
		vi.stubGlobal('localStorage', {
			getItem: (key: string) => items.get(key) ?? null,
			setItem: (key: string, value: string) => void items.set(key, value),
			removeItem: (key: string) => void items.delete(key)
		});
	});
	afterEach(() => vi.unstubAllGlobals());

	it('keeps a record once, as the game ends', () => {
		const game = startClues(wordRules('imposter'), places, () => 0);
		const ended = voted(game, null);
		keepOnEnd(undefined, game, clueResult);
		expect(tableRecords()).toEqual([]);
		keepOnEnd(game, ended, clueResult);
		keepOnEnd(ended, ended, clueResult);
		const records = tableRecords();
		expect(records).toHaveLength(1);
		expect(records[0]).toMatchObject({ game: 'imposter', winner: 'imposter' });
		expect(winningTeams(records[0])).toEqual(['imposter']);
	});

	it('reads a record in another format as none', () => {
		localStorage.setItem('grim-games:table-records:v1', JSON.stringify([{ recordVersion: 0 }]));
		expect(tableRecords()).toEqual([]);
	});
});
