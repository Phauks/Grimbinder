import { describe, expect, it } from 'vitest';
import type { Check } from '#lib/core/achievements/index.ts';
import crookedCouncil from '#lib/core/testing/games/crooked-council.game.json' with { type: 'json' };
import { customGames } from '#lib/features/modes/custom-games.svelte.ts';
import { howEarned } from './achievement-text.ts';
import { MAIN_GAME } from '#lib/core/data/ruleset/main-game.ts';

describe('how an achievement is earned, in its game’s own words', () => {
	const how = (game: string, check: Check) => howEarned(check, { game, characters: new Map() });

	it('names a type with its article', () => {
		expect(how(MAIN_GAME.id, { kind: 'playedType', type: 'outsider' })).toBe(
			'Play a game as an Outcast'
		);
		expect(how(MAIN_GAME.id, { kind: 'playedType', type: 'demon', won: true })).toBe(
			"Win a game while you're a Beast"
		);
	});

	it('names the roles and teams of a game played without a board', () => {
		expect(customGames.add(crookedCouncil).ok).toBe(true);
		const council = (check: Check) => how('crooked-council', check);
		expect(council({ kind: 'playedAs', character: 'kingpin' })).toBe('Play a game as the Kingpin');
		expect(council({ kind: 'playedType', type: 'kingpin', won: true })).toBe(
			"Win a game while you're the Kingpin"
		);
		expect(council({ kind: 'playedTeam', team: 'settler', won: true })).toBe(
			'Win a game on the Settlers team'
		);
	});
});
