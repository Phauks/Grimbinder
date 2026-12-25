/**
 * Executions that fail or are forced (`executionOutcome`, M9d): The Posse's
 * (The Posse), the Circuit Judge's
 * (Circuit Judge) and the Land Boss's
 * (Land Boss). Each test paraphrases the page it cites.
 */
import { describe, expect, it } from 'vitest';
import { parseCharacterRules } from '#lib/core/data/character-rules.ts';
import { Issues } from '#lib/core/data/validate.ts';
import { warned } from '#lib/core/model/fixtures.test-support.ts';
import { scenario } from '#lib/core/testing/scenario.ts';
import { executionOutcomes, outcomeHolders, outcomeProblem } from './execution-outcome.ts';

describe('the executionOutcome part', () => {
	it('reads failsIf, force and executeNow', () => {
		const issues = new Issues();
		const read = (value: unknown) =>
			parseCharacterRules({ executionOutcome: value }, 'x', issues)?.executionOutcome;
		expect(read({ failsIf: 'only-evil-voted' })).toEqual({ failsIf: 'only-evil-voted' });
		expect(read({ force: 'pass-or-fail' })).toEqual({ force: 'pass-or-fail' });
		expect(read({ executeNow: 'good-voted' })).toEqual({ executeNow: 'good-voted' });
		expect(issues.list).toEqual([]);
	});

	it('refuses an unknown value, an unknown key and an empty block', () => {
		const issues = new Issues();
		parseCharacterRules({ executionOutcome: { failsIf: 'nobody-voted' } }, 'a', issues);
		parseCharacterRules({ executionOutcome: { force: 'pass-or-fail', once: true } }, 'b', issues);
		parseCharacterRules({ executionOutcome: {} }, 'c', issues);
		expect(issues.list).toEqual([
			'a.executionOutcome.failsIf: unknown value "nobody-voted"',
			'b.executionOutcome.once: unknown field',
			'c.executionOutcome: expected failsIf, force or executeNow'
		]);
	});

	it('is in the official rules of The Posse, the Circuit Judge and the Land Boss', () => {
		const s = scenario(['theposse', 'circuitjudge', 'landboss', 'cardcounter', 'pianoplayer']);
		expect(outcomeHolders(s.game, s.characters)).toEqual([
			{ kind: 'fails', characterId: 'theposse', seatId: s.seat('theposse'), works: true },
			{ kind: 'force', characterId: 'circuitjudge', seatId: s.seat('circuitjudge'), works: true },
			{ kind: 'execute-now', characterId: 'landboss', seatId: s.seat('landboss'), works: true }
		]);
	});
});

// The Posse: when only evil players voted for the nominee,
// their tally counts as zero and the execution fails.
describe('The Posse: executions fail if only evil voted', () => {
	const base = scenario(['theposse', 'theposse', 'theposse', 'cardcounter', 'pianoplayer']);

	it('is one offer for several The Posse players, and needs no nomination', () => {
		const offers = executionOutcomes(base.game, base.seat('cardcounter'), base.characters);
		expect(offers).toEqual([
			{ kind: 'fails', characterId: 'theposse', seatId: base.seat(0), works: true }
		]);
	});

	it('still works while one The Posse lives, and is gone once every one is dead', () => {
		const one = base.dies(0).dies(1);
		expect(executionOutcomes(one.game, one.seat('cardcounter'), one.characters)).toEqual([
			{ kind: 'fails', characterId: 'theposse', seatId: one.seat(2), works: true }
		]);
		const none = one.dies(2);
		expect(executionOutcomes(none.game, none.seat('cardcounter'), none.characters)).toEqual([]);
	});

	it('logs a failed execution: nobody dies, and the day may still have an execution', () => {
		const s = base.nominate(0, 'cardcounter').do((at) => ({
			type: 'Execute',
			seatId: at.seat('cardcounter'),
			outcome: { kind: 'failed', characterId: 'theposse' }
		}));
		expect(s.game.seats[s.seat('cardcounter')].dead).toBe(false);
		expect(s.game.today.entries.at(-1)).toEqual({
			kind: 'execution-failed',
			entryId: expect.any(String),
			seatId: s.seat('cardcounter'),
			by: { characterId: 'theposse', seatId: s.seat(0) }
		});
		// Another nominee with a good vote may still be executed (the page's example).
		expect(warned(s.session, s.ctx, { type: 'Execute', seatId: s.seat('pianoplayer') })).toEqual(
			[]
		);
	});
});

// Circuit Judge: once per game, on a nomination another player
// made, the Circuit Judge may make that execution pass (executed whatever the tally) or fail; the
// "No Ability" reminder then marks it spent.
describe('Circuit Judge: force the current execution to pass or fail', () => {
	const base = scenario(['circuitjudge', 'cardcounter', 'pianoplayer', 'outlaw', 'apothecary']);

	it('applies only to a nominee another player nominated', () => {
		const offer = (s: typeof base) =>
			executionOutcomes(s.game, s.seat('outlaw'), s.characters)[0]?.problem;
		expect(offer(base)).toBe('not-nominated');
		expect(offer(base.nominate('circuitjudge', 'outlaw'))).toBe('own-nomination');
		expect(offer(base.nominate('cardcounter', 'outlaw'))).toBeUndefined();
	});

	it('forces a pass: the nominee is executed and the ruling marked used on them', () => {
		const s = base.nominate('cardcounter', 'outlaw').do((at) => ({
			type: 'Execute',
			seatId: at.seat('outlaw'),
			outcome: { kind: 'forced', characterId: 'circuitjudge' }
		}));
		expect(s.game.seats[s.seat('outlaw')].dead).toBe(true);
		expect(s.game.seats[s.seat('circuitjudge')].reminders).toEqual([
			expect.objectContaining({ characterId: 'circuitjudge', label: 'No Ability' })
		]);
		expect(s.game.today.entries.slice(1)).toEqual([
			expect.objectContaining({
				kind: 'ability',
				characterId: 'circuitjudge',
				on: s.seat('outlaw')
			}),
			expect.objectContaining({
				kind: 'execution',
				seatId: s.seat('outlaw'),
				died: true,
				forcedBy: { characterId: 'circuitjudge', seatId: s.seat('circuitjudge') }
			})
		]);
		// Once per game: a second ruling may not apply.
		const later = s.newDay().nominate('cardcounter', 'pianoplayer');
		expect(
			executionOutcomes(later.game, later.seat('pianoplayer'), later.characters)[0]?.problem
		).toBe('used');
	});

	it('forces a fail: logged as failed, and the ruling marked used', () => {
		const s = base.nominate('cardcounter', 'outlaw').do((at) => ({
			type: 'Execute',
			seatId: at.seat('outlaw'),
			outcome: { kind: 'failed', characterId: 'circuitjudge' }
		}));
		expect(s.game.seats[s.seat('outlaw')].dead).toBe(false);
		expect(s.game.today.entries.at(-1)).toMatchObject({
			kind: 'execution-failed',
			by: { characterId: 'circuitjudge' }
		});
		expect(s.game.seats[s.seat('circuitjudge')].reminders).toHaveLength(1);
	});

	it('warns, and still records it, on a nomination the Circuit Judge made or while poisoned', () => {
		const own = base.nominate('circuitjudge', 'outlaw');
		const forced = { type: 'Execute', seatId: own.seat('outlaw') } as const;
		const outcome = { kind: 'forced', characterId: 'circuitjudge' } as const;
		expect(warned(own.session, own.ctx, { ...forced, outcome })).toEqual(['outcome-may-not-apply']);
		const poisoned = base.poisoned('circuitjudge').nominate('cardcounter', 'outlaw');
		// A poisoned Circuit Judge has no working ability, so nothing is offered.
		expect(executionOutcomes(poisoned.game, poisoned.seat('outlaw'), poisoned.characters)).toEqual(
			[]
		);
		expect(
			outcomeProblem(poisoned.game, poisoned.seat('outlaw'), outcome, poisoned.characters)
		).toBe('not-working');
	});

	it('warns when no character in play can give that outcome', () => {
		const s = base.nominate('cardcounter', 'outlaw');
		expect(
			warned(s.session, s.ctx, {
				type: 'Execute',
				seatId: s.seat('outlaw'),
				outcome: { kind: 'failed', characterId: 'theposse' }
			})
		).toEqual(['outcome-may-not-apply']);
	});
});

// Land Boss: right after a vote with at least one good
// voter, the Land Boss may execute the nominee, majority or not; that is the day's execution.
describe('Land Boss: execute now once a good player voted', () => {
	const base = scenario(['landboss', 'cardcounter', 'pianoplayer', 'outlaw', 'apothecary']);

	it('is offered for a player nominated today', () => {
		expect(executionOutcomes(base.game, base.seat('outlaw'), base.characters)[0]?.problem).toBe(
			'not-nominated'
		);
		const s = base.nominate('cardcounter', 'outlaw');
		expect(executionOutcomes(s.game, s.seat('outlaw'), s.characters)).toEqual([
			{ kind: 'execute-now', characterId: 'landboss', seatId: s.seat('landboss'), works: true }
		]);
	});

	it('records the execution as forced by the Land Boss, with no day use marked', () => {
		const s = base.nominate('cardcounter', 'outlaw').do((at) => ({
			type: 'Execute',
			seatId: at.seat('outlaw'),
			outcome: { kind: 'forced', characterId: 'landboss' }
		}));
		expect(s.game.today.entries.at(-1)).toMatchObject({
			kind: 'execution',
			died: true,
			forcedBy: { characterId: 'landboss', seatId: s.seat('landboss') }
		});
		expect(s.game.seats[s.seat('landboss')].reminders).toEqual([]);
	});
});
