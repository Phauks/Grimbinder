/**
 * How many players a killing step may choose tonight, and who its delayed kill takes
 * (`nightKill`). Each case paraphrases the wiki page it encodes:
 * - Patient One: one attack, or three after choosing no one;
 * - Two-Gun Devil: two attacks a night;
 * - Rattlesnake: last night's poisoned player dies tonight;
 * - Jailer: a chosen Demon does not wake to act.
 */
import { describe, expect, it } from 'vitest';
import { Issues } from '#lib/core/data/validate.ts';
import { parseCharacterRules } from '#lib/core/data/character-rules.ts';
import { scenario } from '#lib/core/testing/scenario.ts';
import { nightKill } from './night-kill.ts';

describe('nightKill', () => {
	it('is undefined for a character that does not kill', () => {
		const s = scenario(['cardcounter', 'outlaw']);
		expect(nightKill(s.game, s.seat('cardcounter'), 'cardcounter', s.characters)).toBeUndefined();
	});

	it('gives one attack, a counted number, or the charged number', () => {
		const s = scenario(['patientone', 'twogundevil', 'cardcounter', 'pianoplayer']);
		expect(nightKill(s.game, s.seat('patientone'), 'patientone', s.characters)).toEqual({
			max: 1,
			delayed: []
		});
		expect(nightKill(s.game, s.seat('twogundevil'), 'twogundevil', s.characters)?.max).toBe(2);
		const charged = s.reminder('patientone', 'patientone', '3 Attacks');
		expect(
			nightKill(charged.game, charged.seat('patientone'), 'patientone', charged.characters)?.max
		).toBe(3);
	});

	it('chooses no one while stopped waking, and a delayed kill still lands', () => {
		const s = scenario(['rattlesnake', 'jailer', 'cardcounter', 'pianoplayer'])
			.reminder('cardcounter', 'rattlesnake', 'Poisoned')
			.reminder('rattlesnake', 'jailer', 'Chosen');
		expect(nightKill(s.game, s.seat('rattlesnake'), 'rattlesnake', s.characters)).toEqual({
			max: 0,
			delayed: [s.seat('cardcounter')]
		});
	});

	it('ignores a stopping token from a poisoned source', () => {
		const s = scenario(['patientone', 'jailer', 'cardcounter', 'pianoplayer', 'apothecary'])
			.reminder('patientone', 'jailer', 'Chosen')
			.poisoned('jailer');
		expect(nightKill(s.game, s.seat('patientone'), 'patientone', s.characters)?.max).toBe(1);
	});
});

describe('kills part', () => {
	const parse = (raw: unknown) => {
		const issues = new Issues();
		const rules = parseCharacterRules(raw, 'rules', issues, ['3 Attacks', 'Poisoned']);
		return { kills: rules?.kills, issues: issues.list };
	};

	it('reads count, charged and delayed', () => {
		expect(
			parse({
				kills: {
					by: 'demon',
					count: 2,
					charged: { token: '3 Attacks', count: 3 },
					delayed: 'Poisoned'
				}
			})
		).toEqual({
			kills: {
				by: 'demon',
				count: 2,
				charged: { token: '3 Attacks', count: 3 },
				delayed: 'Poisoned'
			},
			issues: []
		});
	});

	it('refuses a bad count or another character’s token', () => {
		expect(parse({ kills: { by: 'demon', count: 0 } }).issues).toEqual([
			'rules.kills.count: expected a whole number above 0, got 0'
		]);
		expect(parse({ kills: { by: 'demon', delayed: 'Drunk' } }).issues).toEqual([
			'rules.kills.delayed: not one of this character’s reminders'
		]);
		expect(parse({ kills: { by: 'demon', charged: { token: '3 Attacks' } } }).issues).toEqual([
			'rules.kills.charged.count: missing'
		]);
	});
});
