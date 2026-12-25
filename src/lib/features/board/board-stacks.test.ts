import { describe, expect, it } from 'vitest';
import { scenario } from '#lib/core/testing/scenario.ts';
import { reminderStacks } from './board-stacks.ts';

/**
 * Stacks on a seat (Trevor, 2026-11-19: "Distiller drunk tokens aren't stacking on grim?
 * Shouldn't they do that and others?", look A, the top token with a ×N count).
 */
describe('reminderStacks', () => {
	const labels = (stacks: { label: string }[][]) => stacks.map((s) => s.map((r) => r.label));

	it("stacks a run's tokens on one seat, the latest on top", () => {
		const s = scenario(['distiller', 'schoolteacher', 'cardcounter', 'outlaw', 'apothecary'])
			.reminder('schoolteacher', 'distiller', 'Drunk 2')
			.reminder('schoolteacher', 'apothecary', 'Poisoned')
			.reminder('schoolteacher', 'distiller', 'Drunk 1');
		const seat = s.game.seats[s.seat('schoolteacher')].reminders;
		const stacks = reminderStacks(seat, (id) => s.characters.get(id), false);
		expect(labels(stacks)).toEqual([['Drunk 1', 'Drunk 2'], ['Poisoned']]);
	});

	it('stacks the same reminder twice only with "Stack duplicate reminders" on', () => {
		const s = scenario(['auditor', 'cardcounter', 'pianoplayer', 'outlaw', 'apothecary'])
			.reminder('cardcounter', 'auditor', 'Abnormal')
			.reminder('cardcounter', 'auditor', 'Abnormal');
		const seat = s.game.seats[s.seat('cardcounter')].reminders;
		const of = (id: string) => s.characters.get(id);
		expect(labels(reminderStacks(seat, of, false))).toEqual([['Abnormal'], ['Abnormal']]);
		expect(labels(reminderStacks(seat, of, true))).toEqual([['Abnormal', 'Abnormal']]);
	});

	it('never stacks generic tokens, each its own look', () => {
		const s = scenario(['cardcounter', 'pianoplayer', 'outlaw', 'apothecary', 'deputy'])
			.reminder('cardcounter', 'generic', '')
			.reminder('cardcounter', 'generic', '');
		const seat = s.game.seats[s.seat('cardcounter')].reminders;
		expect(reminderStacks(seat, (id) => s.characters.get(id), true)).toHaveLength(2);
	});
});
