import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { startGame } from '#lib/core/elections/game.ts';
import { electionRules } from '#lib/core/elections/rules.ts';
import { startClues, voted } from '#lib/core/word-games/clues.ts';
import { wordRules } from '#lib/core/word-games/rules.ts';
import { electionResult, clueResult } from '#lib/core/stats/table-results.ts';
import { stampTablePlay, tablePlays } from './table-plays.ts';

const players = ['Ana', 'Ben', 'Cy', 'Dee', 'Eve'];
const first = () => 0;

describe('games played without a board, still going on this device', () => {
	const items = new Map<string, string>();
	beforeEach(() => {
		items.clear();
		vi.stubGlobal('localStorage', {
			getItem: (key: string) => items.get(key) ?? null,
			setItem: (key: string, value: string) => void items.set(key, value),
			removeItem: (key: string) => void items.delete(key)
		});
	});
	afterEach(() => vi.unstubAllGlobals());

	it('stamps a game as it moves on, newest first, and drops it when it ends', () => {
		const game = startClues(
			wordRules('imposter'),
			{ players, rounds: 1, counts: {}, list: 'places' },
			first
		);
		stampTablePlay('imposter', game, clueResult, 100);
		const rules = electionRules('dry-county');
		if (!rules) throw new Error('no Dry County');
		const dryCounty = startGame(rules, players, first);
		stampTablePlay('dry-county', dryCounty, electionResult, 200);
		expect(tablePlays()).toEqual([
			{ game: 'dry-county', at: 200, players: 5 },
			{ game: 'imposter', at: 100, players: 5 }
		]);

		// The round ends: it is History's now, not a game to go back to.
		stampTablePlay('imposter', voted(game, null), clueResult, 300);
		expect(tablePlays().map((p) => p.game)).toEqual(['dry-county']);
		// Cleared from its screen.
		stampTablePlay('dry-county', undefined, electionResult, 400);
		expect(tablePlays()).toEqual([]);
	});

	it('reads what it does not understand as none', () => {
		localStorage.setItem('grim-games:table-plays:v1', JSON.stringify({ imposter: { at: 'x' } }));
		expect(tablePlays()).toEqual([]);
		localStorage.setItem('grim-games:table-plays:v1', JSON.stringify([1]));
		expect(tablePlays()).toEqual([]);
	});
});
