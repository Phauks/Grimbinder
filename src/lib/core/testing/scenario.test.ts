/**
 * The wiki-example scenario helper (M13a): seats by place or character, steps that return a
 * new scenario, and refused commands that throw.
 */
import { describe, expect, it } from 'vitest';
import { ruleCharacterIds } from '#lib/core/model/selectors.ts';
import { scenario } from './scenario.ts';

describe('scenario', () => {
	const base = scenario(['cardcounter', 'pianoplayer', 'outlaw']);

	it('names seats by place in the cast or by character', () => {
		expect(base.seat(2)).toBe(base.seat('outlaw'));
		expect(base.game.seats[base.seat('pianoplayer')].characterId).toBe('pianoplayer');
		expect(() => base.seat('deputy')).toThrow('no seat deputy');
	});

	it('branches: each step returns a new scenario', () => {
		const dead = base.dies('cardcounter', 'demon');
		expect(dead.game.seats[dead.seat('cardcounter')]).toMatchObject({
			dead: true,
			deathCause: 'demon'
		});
		expect(base.game.seats[base.seat('cardcounter')].dead).toBe(false);
	});

	it('places reminders, rule characters, nominations and executions', () => {
		const s = scenario(['cardcounter', 'pianoplayer', 'deputy', 'outlaw'])
			.drunk('cardcounter')
			.poisoned('pianoplayer')
			.rule('defencecounsel')
			.nominate('cardcounter', 'outlaw')
			.nomineeChose('deputy')
			.execute('outlaw');
		expect(s.game.seats[s.seat('cardcounter')].reminders.map((r) => r.label)).toEqual([
			'Is The Impostor'
		]);
		expect(s.game.seats[s.seat('pianoplayer')].reminders.map((r) => r.label)).toEqual(['Poisoned']);
		expect(ruleCharacterIds(s.game)).toEqual(['defencecounsel']);
		expect(s.game.today.entries.map((e) => e.kind)).toEqual(['nomination', 'execution']);
		expect(s.game.today.entries[0]).toMatchObject({ chosen: s.seat('deputy') });
		expect(s.newDay().game.today.entries).toEqual([]);
	});

	it('throws on a refused command, naming it', () => {
		expect(() => base.do({ type: 'SetDead', seatId: 'nobody', dead: true })).toThrow(
			'SetDead refused'
		);
		expect(() => base.nomineeChose('cardcounter')).toThrow('needs a nomination');
	});
});
