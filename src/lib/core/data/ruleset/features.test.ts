import { describe, expect, it } from 'vitest';
import { gameFeatures, NO_FEATURES, tableFeatures, type GameFeatures } from './features.ts';
import { MAIN_GAME } from './main-game.ts';
import type { TableRules } from './table-kinds.ts';

const has = (features: GameFeatures) => [...features].sort();

describe('what a game has', () => {
	it('comes from its own parts', () => {
		const voted = { ...MAIN_GAME, day: { kind: 'majority' as const, votes: 'together' as const } };
		expect(has(gameFeatures({ ...voted, death: { ...voted.death, vote: 'once' } }))).toEqual(
			['storyteller', 'characters', 'night', 'death', 'vote', 'nominations', 'ghostVote'].sort()
		);
		const quiet = gameFeatures({
			...voted,
			day: { kind: 'none' },
			nominations: {},
			rounds: { ...voted.rounds, phases: voted.rounds.phases.filter((p) => p.runs === 'day') }
		});
		expect(has(quiet)).toEqual(['characters', 'death', 'storyteller']);
	});

	it('gives a card game and a table of pieces nothing of social deduction', () => {
		const tricks = { deck: {}, lead: {}, play: {} } as unknown as TableRules;
		expect(has(tableFeatures(tricks))).toEqual([]);
		expect(has(NO_FEATURES)).toEqual([]);
	});

	it('gives a party game its vote, and its deaths only where players go out', () => {
		const word = (until: string) =>
			({ word: {}, clues: {}, vote: { until } }) as unknown as TableRules;
		expect(has(tableFeatures(word('won')))).toEqual(['death', 'vote']);
		expect(has(tableFeatures(word('once')))).toEqual(['vote']);
	});
});
