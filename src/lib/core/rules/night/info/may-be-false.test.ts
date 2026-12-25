/**
 * `falseInfo` with `may` (M15e): a character that lets a good player's information be false
 * once per game, spent by its token (the Crossed Wire, Crossed Wire).
 */
import { describe, expect, it } from 'vitest';
import { parseCharacterRules } from '#lib/core/data/character-rules.ts';
import { Issues } from '#lib/core/data/validate.ts';
import { scenario, type Scenario } from '#lib/core/testing/scenario.ts';
import { abnormalCauses, infoPicker, isAllowed } from './picker.ts';
import { answerOptions, nightAnswer } from './answers.ts';
import { mayBeFalseSource, reliability } from './reliability.ts';

const cast = () =>
	scenario(['pianoplayer', 'outlaw', 'cardcounter', 'deputy', 'peepingtom']).rule('crossedwire');

/** The Piano Player's picker, and whether it allows `n`. */
function empath(s: Scenario) {
	const picker = infoPicker(s.game, s.seat('pianoplayer'), 'pianoplayer', s.characters, 'other')!;
	return { picker, allows: (n: number) => isAllowed(picker, { seats: [], number: n }) };
}

/** Records the Piano Player being shown `n`, as Show to player does, with its abnormal causes. */
function show(s: Scenario, n: number): Scenario {
	const { picker } = empath(s);
	const abnormal = abnormalCauses(picker, { seats: [], number: n });
	return s.do({
		type: 'RecordNightInfo',
		seatId: s.seat('pianoplayer'),
		characterId: 'pianoplayer',
		text: String(n),
		...(abnormal.length > 0 ? { abnormal } : {})
	});
}

describe('falseInfo may (Crossed Wire)', () => {
	it('lets a good player be given any number while it is unspent', () => {
		const s = cast();
		expect(reliability(s.game, s.seat('pianoplayer'), 'pianoplayer', s.characters).mayBeFalse).toBe(
			'crossedwire'
		);
		const { picker, allows } = empath(s);
		expect(picker.anyAllowed).toBe(true);
		expect(allows(1)).toBe(true);
		expect(allows(0)).toBe(true);
		expect(abnormalCauses(picker, { seats: [], number: 0 })).toEqual([
			{ reason: 'false-info', characterId: 'crossedwire' }
		]);
	});

	it('does nothing for an evil player', () => {
		const s = cast();
		expect(mayBeFalseSource(s.game, s.seat('peepingtom'), 'minion', s.characters)).toBeUndefined();
	});

	it('does nothing without the Crossed Wire in play', () => {
		const s = scenario(['pianoplayer', 'outlaw', 'cardcounter', 'deputy', 'peepingtom']);
		expect(empath(s).picker.anyAllowed).toBe(false);
	});

	it('is spent by false information: its No Ability goes on the Crossed Wire', () => {
		const s = show(cast(), 0);
		expect(s.game.ruleReminders.crossedwire?.map((r) => r.label)).toEqual(['No Ability']);
		const { allows } = empath(s);
		expect(allows(0)).toBe(false);
		expect(allows(1)).toBe(true);
	});

	it('is not spent by true information', () => {
		const s = show(cast(), 1);
		expect(s.game.ruleReminders.crossedwire ?? []).toEqual([]);
		expect(empath(s).picker.anyAllowed).toBe(true);
	});

	it('comes back when the false record is removed', () => {
		const s = show(cast(), 0);
		const entry = s.game.today.entries.findLast((e) => e.kind === 'info')!;
		const after = s.do({ type: 'RemoveDayEntry', entryId: entry.entryId });
		expect(after.game.ruleReminders.crossedwire ?? []).toEqual([]);
		expect(empath(after).picker.anyAllowed).toBe(true);
	});

	it('also lets an answer be anything (the Coroner, Gravedigger and the rest)', () => {
		const s = scenario(['gravedigger', 'outlaw', 'cardcounter', 'deputy', 'peepingtom']).rule(
			'crossedwire'
		);
		const a = nightAnswer(
			s.game,
			s.seat('gravedigger'),
			'gravedigger',
			s.characters,
			undefined,
			'other'
		)!;
		expect(a.mayBeFalse).toBe('crossedwire');
		expect(answerOptions(s.game, a, s.characters)[0]?.reason).toBe('true');
	});

	it('reads may, alignment and spentToken; types stay required without may', () => {
		const issues = new Issues();
		const rules = parseCharacterRules(
			{ falseInfo: { may: true, alignment: 'good', spentToken: 'No Ability' } },
			'x',
			issues,
			['No Ability']
		);
		expect(issues.list).toEqual([]);
		expect(rules?.falseInfo).toEqual({ may: true, alignment: 'good', spentToken: 'No Ability' });
		const bad = new Issues();
		parseCharacterRules({ falseInfo: {} }, 'x', bad, []);
		expect(bad.list.length).toBeGreaterThan(0);
	});
});

describe('Crossed Wire wiki examples, worked by the engine (M15e)', () => {
	// The ability test file holds the verbatim examples; these check what the app allows.
	it('Example 1: the Piano Player is told 1 with two good neighbours, then the rest is true', () => {
		// The Piano Player sits between the Card Counter and the Deputy here, both good.
		const s0 = scenario(['cardcounter', 'pianoplayer', 'deputy', 'outlaw', 'peepingtom']).rule(
			'crossedwire'
		);
		const pick = (s: Scenario) =>
			infoPicker(s.game, s.seat('pianoplayer'), 'pianoplayer', s.characters, 'other')!;
		expect(isAllowed(pick(s0), { seats: [], number: 1 })).toBe(true);
		const abnormal = abnormalCauses(pick(s0), { seats: [], number: 1 });
		const s1 = s0.do({
			type: 'RecordNightInfo',
			seatId: s0.seat('pianoplayer'),
			characterId: 'pianoplayer',
			text: '1',
			abnormal
		});
		expect(isAllowed(pick(s1), { seats: [], number: 1 })).toBe(false);
	});
});
