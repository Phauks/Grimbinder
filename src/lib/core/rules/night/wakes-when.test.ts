/**
 * A character's own condition for waking (`wakesWhen`). Each scenario paraphrases the wiki
 * page it encodes:
 * - Cattle Baron: learns only once the dead equal or outnumber
 *   the living;
 * - Bell Ringer: wakes when the Demon kills the Cattle Baron, not
 *   when anything else does;
 * - Matchmaker: once per game;
 * - Revenant: only when nobody died today.
 */
import { describe, expect, it } from 'vitest';
import { castGame, testCharacters as characters } from '#lib/core/model/fixtures.test-support.ts';
import { wakeConditionMet } from './wakes-when.ts';

const dead = (n: number) => (s: string[]) => ({
	type: 'SetDead' as const,
	seatId: s[n],
	dead: true
});

describe('wakeConditionMet', () => {
	it('wakes the Cattle Baron once the dead equal or outnumber the living', () => {
		const cast = ['cattlebaron', 'cardcounter', 'outlaw', 'deputy'];
		const early = castGame(cast, dead(1));
		expect(wakeConditionMet(early.game, 'cattlebaron', early.seats[0], characters, new Set())).toBe(
			false
		);
		const late = castGame(cast, dead(1), dead(3));
		expect(wakeConditionMet(late.game, 'cattlebaron', late.seats[0], characters, new Set())).toBe(
			true
		);
	});

	it('wakes the Bell Ringer when the Demon killed the Cattle Baron tonight', () => {
		const cast = ['bellringer', 'cattlebaron', 'outlaw', 'deputy'];
		const killed = castGame(cast, (s) => ({
			type: 'SetDead',
			seatId: s[1],
			dead: true,
			cause: 'outlaw'
		}));
		const { game, seats } = killed;
		expect(wakeConditionMet(game, 'bellringer', seats[0], characters, new Set([seats[1]]))).toBe(
			true
		);
		// Nobody died tonight: no wake.
		expect(wakeConditionMet(game, 'bellringer', seats[0], characters, new Set())).toBe(false);
	});

	it('does not wake the Bell Ringer when the Cattle Baron was executed', () => {
		const { game, seats } = castGame(['bellringer', 'cattlebaron', 'outlaw', 'deputy'], (s) => ({
			type: 'SetDead',
			seatId: s[1],
			dead: true,
			cause: 'execution'
		}));
		expect(wakeConditionMet(game, 'bellringer', seats[0], characters, new Set([seats[1]]))).toBe(
			false
		);
	});

	it('stops waking the Matchmaker once her No Ability is placed', () => {
		const fresh = castGame(['matchmaker', 'cardcounter', 'outlaw']);
		expect(wakeConditionMet(fresh.game, 'matchmaker', fresh.seats[0], characters, new Set())).toBe(
			true
		);
		const used = castGame(['matchmaker', 'cardcounter', 'outlaw'], (s) => ({
			type: 'AddReminder',
			seatId: s[0],
			reminder: { characterId: 'matchmaker', label: 'No Ability' }
		}));
		expect(wakeConditionMet(used.game, 'matchmaker', used.seats[0], characters, new Set())).toBe(
			false
		);
	});

	// Revenant: wakes only when nobody died today.
	it('wakes the Revenant only when nobody died today', () => {
		const cast = ['revenant', 'cardcounter', 'outlaw', 'deputy'];
		const quiet = castGame(cast);
		expect(wakeConditionMet(quiet.game, 'revenant', quiet.seats[0], characters, new Set())).toBe(
			true
		);
		const died = castGame(cast, dead(1));
		expect(
			wakeConditionMet(died.game, 'revenant', died.seats[0], characters, new Set([died.seats[1]]))
		).toBe(false);
		const executed = castGame(cast, (s) => ({ type: 'Execute', seatId: s[1] }));
		expect(
			wakeConditionMet(executed.game, 'revenant', executed.seats[0], characters, new Set())
		).toBe(false);
	});

	it('leaves characters without a condition alone', () => {
		const { game, seats } = castGame(['cardcounter', 'outlaw']);
		expect(wakeConditionMet(game, 'cardcounter', seats[0], characters, new Set())).toBe(true);
	});
});
