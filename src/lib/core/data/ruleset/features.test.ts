import { describe, expect, it } from 'vitest';
import { gameFeatures, NO_FEATURES, tableFeatures, type GameFeatures } from './features.ts';
import { MAIN_GAME } from './main-game.ts';
import type { TableRules } from './table-kinds.ts';

const has = (features: GameFeatures) => [...features].sort();

describe('what a game has', () => {
	it('comes from its own parts', () => {
		const voted = { ...MAIN_GAME, day: { kind: 'majority' as const, votes: 'together' as const } };
		expect(has(gameFeatures({ ...voted, death: { ...voted.death, vote: 'once' } }))).toEqual(
			[
				'storyteller',
				'characters',
				'night',
				'death',
				'teams',
				'vote',
				'nominations',
				'ghostVote'
			].sort()
		);
		const quiet = {
			...voted,
			alignments: voted.alignments.slice(0, 1),
			day: { kind: 'none' as const },
			death: { ...voted.death, vote: 'none' as const },
			nominations: { executionsPerDay: 1 },
			rounds: { ...voted.rounds, phases: voted.rounds.phases.filter((p) => p.runs === 'day') }
		};
		expect(has(gameFeatures(quiet))).toEqual(['characters', 'storyteller']);
		// Two sides are counted by who is alive.
		expect(has(gameFeatures({ ...quiet, alignments: voted.alignments }))).toEqual(
			['characters', 'death', 'storyteller', 'teams'].sort()
		);
		// Votes counted by hand: its file still says who may be nominated.
		const byHand = gameFeatures({ ...quiet, nominations: { perDay: 1 } });
		expect([byHand.has('nominations'), byHand.has('vote')]).toEqual([true, false]);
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
