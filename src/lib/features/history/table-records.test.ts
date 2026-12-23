import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { clueResult } from '#lib/core/stats/table-results.ts';
import { startClues, voted } from '#lib/core/word-games/clues.ts';
import { wordRules } from '#lib/core/word-games/rules.ts';
import { tableGame } from '#lib/features/modes/table-games.ts';
import { gameName, teamName, teamSide, winningTeams } from './history-games.ts';
import { keepOnEnd, tableRecords } from './table-records.ts';

const players = ['Ana', 'Ben', 'Cy', 'Dee', 'Eve'];
const places = { players, rounds: 1, counts: {}, list: 'places' };

describe('the games played without a board, as History counts them', () => {
	it('names every game and its teams in its own words', () => {
		const ids = ['imposter', 'crossed-wires', 'spyfall', 'insider', 'werewords', 'fake-artist'];
		for (const id of [...ids, 'one-night', 'cheese-thief', 'crooked-council']) {
			expect(gameName(id)).not.toBe(id);
			expect(tableGame(id)?.teams.length).toBeGreaterThan(1);
		}
		expect(teamName('spyfall', 'spy')).toBe('Spy');
		expect(teamName('crooked-council', 'outlaw')).toBe('Outlaws');
		expect(teamSide('imposter', 'imposter')).toBe('evil');
		expect(teamSide('crossed-wires', 'dead-line')).toBeUndefined();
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
