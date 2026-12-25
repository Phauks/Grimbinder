/**
 * The `evil-marked` answer and `wakes: 'marked'` (M15f): a rule character whose players are
 * the ones it marks (the Tea Party's visitors, Tea Party).
 */
import { describe, expect, it } from 'vitest';
import { parseCharacterRules } from '#lib/core/data/character-rules.ts';
import { Issues } from '#lib/core/data/validate.ts';
import { scenario } from '#lib/core/testing/scenario.ts';
import { answerOptions } from './answers.ts';
import { characterStepSeats, nightStepInfo, wakesMarked } from './steps.ts';
import type { NightAnswer } from './reliability.ts';

/** The Tea Party's answers tonight, by waking seat. */
function duchessAnswers(s: ReturnType<typeof scenario>): Map<string, NightAnswer> {
	const info = nightStepInfo(
		s.game,
		{ id: 'teaparty' },
		s.characters,
		undefined,
		undefined,
		'other'
	);
	expect(info?.kind).toBe('answer');
	const answers = info?.kind === 'answer' ? info.answers : [];
	return new Map(answers.map((a) => [a.seatId, a]));
}

describe('evil-marked answers (Tea Party)', () => {
	const base = () =>
		scenario(['sheriff', 'peacemaker', 'retiredranger', 'patientone', 'oddity']).rule('teaparty');

	it('wakes nobody while nobody is marked', () => {
		const s = base();
		expect(wakesMarked(s.game, 'teaparty', s.characters)).toBe(true);
		expect(characterStepSeats(s.game, 'teaparty', s.characters)).toEqual([]);
		expect(nightStepInfo(s.game, { id: 'teaparty' }, s.characters)).toBeUndefined();
	});

	it('gives each visitor the evil count among visitors, themself included', () => {
		const s = base()
			.reminder('oddity', 'teaparty', 'Visitor')
			.reminder('peacemaker', 'teaparty', 'Visitor')
			.reminder('patientone', 'teaparty', 'False Info');
		expect(characterStepSeats(s.game, 'teaparty', s.characters)).toEqual([
			s.seat('peacemaker'),
			s.seat('patientone'),
			s.seat('oddity')
		]);
		const answers = duchessAnswers(s);
		for (const seat of ['peacemaker', 'patientone', 'oddity'] as const) {
			const a = answers.get(s.seat(seat));
			expect(a?.kind === 'number' && a.value).toBe(1);
			expect(a?.because).toEqual([s.seat('patientone')]);
		}
	});

	it('marks the False Info visitor: the true count must not be given', () => {
		const s = base()
			.reminder('sheriff', 'teaparty', 'Visitor')
			.reminder('peacemaker', 'teaparty', 'Visitor')
			.reminder('retiredranger', 'teaparty', 'False Info');
		const answers = duchessAnswers(s);
		expect(answers.get(s.seat('sheriff'))?.mustBeFalse).toBeUndefined();
		const retiredranger = answers.get(s.seat('retiredranger'))!;
		expect(retiredranger.mustBeFalse).toBe(true);
		expect(retiredranger.falseBy).toBe('teaparty');
		const options = answerOptions(s.game, retiredranger, s.characters);
		expect(options[0]).toEqual({ reason: 'invalid', value: { kind: 'number', value: 0 } });
		expect(options.slice(1).map((o) => o.value)).toEqual([
			{ kind: 'number', value: 1 },
			{ kind: 'number', value: 2 },
			{ kind: 'number', value: 3 }
		]);
	});

	it('reads wakes and falseToken, and refuses a token the character lacks', () => {
		const issues = new Issues();
		const ok = parseCharacterRules(
			{ answers: { question: 'evil-marked', wakes: 'marked', falseToken: 'False Info' } },
			'x',
			issues,
			['Visitor', 'False Info']
		);
		expect(issues.list).toEqual([]);
		expect(ok?.answers).toEqual({
			question: 'count',
			among: 'marked',
			alignment: 'evil',
			preset: 'evil-marked',
			wakes: 'marked',
			falseToken: 'False Info'
		});
		const bad = new Issues();
		parseCharacterRules({ answers: { question: 'evil-marked', falseToken: 'Nope' } }, 'x', bad, [
			'Visitor'
		]);
		expect(bad.list.length).toBeGreaterThan(0);
	});
});

describe('Tea Party wiki examples, worked by the engine (M15f)', () => {
	// The ability test file holds the verbatim examples; these check the numbers the app gives.
	it('Example 1: no evil visitors, so the False Info visitor is told anything but 0', () => {
		const s = scenario(['sheriff', 'peacemaker', 'retiredranger', 'outlaw', 'railroadtycoon'])
			.rule('teaparty')
			.reminder('sheriff', 'teaparty', 'Visitor')
			.reminder('peacemaker', 'teaparty', 'Visitor')
			.reminder('retiredranger', 'teaparty', 'False Info');
		const answers = duchessAnswers(s);
		expect(answers.get(s.seat('sheriff'))).toMatchObject({ kind: 'number', value: 0 });
		expect(answers.get(s.seat('peacemaker'))).toMatchObject({ kind: 'number', value: 0 });
		expect(answers.get(s.seat('retiredranger'))).toMatchObject({ value: 0, mustBeFalse: true });
	});

	it('Example 3: two evil visitors, the Outlaw has False Info', () => {
		const s = scenario(['silentpartner', 'outlaw', 'banjoplayer', 'cardcounter', 'pianoplayer'])
			.rule('teaparty')
			.reminder('silentpartner', 'teaparty', 'Visitor')
			.reminder('banjoplayer', 'teaparty', 'Visitor')
			.reminder('outlaw', 'teaparty', 'False Info');
		const answers = duchessAnswers(s);
		expect(answers.get(s.seat('silentpartner'))).toMatchObject({ value: 2 });
		expect(answers.get(s.seat('banjoplayer'))).toMatchObject({ value: 2 });
		expect(answers.get(s.seat('outlaw'))).toMatchObject({ value: 2, mustBeFalse: true });
	});
});
