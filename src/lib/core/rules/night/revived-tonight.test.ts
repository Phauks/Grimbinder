/**
 * A player revived tonight wakes only at steps after the ability that revived them
 * (`revivedAfterStep`), from Two-Gun Devil: a regurgitated
 * player whose step comes before the Two-Gun Devil's does not act that night.
 */
import { describe, expect, it } from 'vitest';
import { scenario } from '#lib/core/testing/scenario.ts';
import { revivedSinceNewDay } from './night-numbers.ts';
import { revivedAfterStep } from './revived-tonight.ts';

describe('revivedAfterStep', () => {
	const order = ['dusk', 'jailer', 'twogundevil', 'cardcounter', 'dawn'];
	const base = scenario(['jailer', 'twogundevil', 'cardcounter', 'pianoplayer'])
		.dies('jailer')
		.newDay();
	const back = base
		.do((at) => ({ type: 'SetDead', seatId: at.seat('jailer'), dead: false }))
		.reminder('jailer', 'twogundevil', 'Alive');
	const revived = revivedSinceNewDay(back.session.log.entries.flatMap((e) => e.events));

	it('lists seats revived since the New day', () => {
		expect([...revived]).toEqual([back.seat('jailer')]);
	});

	it('skips steps before the reviving ability, not after', () => {
		const at = (step: string) =>
			revivedAfterStep(back.game, back.seat('jailer'), step, order, back.characters, revived);
		expect(at('jailer')).toBe(true);
		expect(at('cardcounter')).toBe(false);
	});

	it('needs a reviving token and a revival tonight', () => {
		const noToken = base.do((at) => ({
			type: 'SetDead',
			seatId: at.seat('jailer'),
			dead: false
		}));
		const r = revivedSinceNewDay(noToken.session.log.entries.flatMap((e) => e.events));
		expect(
			revivedAfterStep(noToken.game, noToken.seat('jailer'), 'jailer', order, noToken.characters, r)
		).toBe(false);
		expect(
			revivedAfterStep(back.game, back.seat('jailer'), 'jailer', order, back.characters, new Set())
		).toBe(false);
	});
});
