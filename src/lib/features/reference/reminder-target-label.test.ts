import { testGameCharacter } from '#lib/core/testing/game-data.ts';
import { describe, expect, it } from 'vitest';
import type { TargetRule } from '#lib/core/data/parts/reminder-targets.ts';
import { describeTarget as describe_, reminderTargetLabel } from './reminder-target-label.ts';

/** A rule's words; the note is only for the board's sheet. */
const describeTarget = (rule: Omit<TargetRule, 'note'>, nameOf: (id: string) => string) =>
	describe_({ ...rule, note: '' }, nameOf);

const nameOf = (id: string) => ({ outlaw: 'Outlaw', loner: 'Loner' })[id] ?? id;

describe('reminder target labels', () => {
	// Card Reader: the red herring is a good player.
	it('reads the board rules for a real reminder', () => {
		expect(reminderTargetLabel(testGameCharacter('cardreader'), 'Red Herring', nameOf)).toBe(
			'Good players'
		);
		// Barkeep: shown a Citizen, who may be
		// themself (Trevor, 2026-10-23).
		expect(reminderTargetLabel(testGameCharacter('barkeep'), 'Citizen', nameOf)).toBe('Citizens');
		// Doctor: never brings themself back.
		expect(reminderTargetLabel(testGameCharacter('owndoctor'), 'Alive', nameOf)).toBe(
			'Dead Citizens, not self'
		);
	});

	it('has no words for a reminder without a rule', () => {
		expect(reminderTargetLabel(testGameCharacter('barkeep'), 'Made up', nameOf)).toBeUndefined();
		expect(reminderTargetLabel({}, 'Anything', nameOf)).toBeUndefined();
	});

	it('describes each part of a rule', () => {
		expect(describeTarget({ global: true }, nameOf)).toBe('Not on a player');
		expect(describeTarget({ seat: 'self' }, nameOf)).toBe('Self');
		expect(describeTarget({ seat: 'any' }, nameOf)).toBe('Any player');
		expect(describeTarget({ seat: 'other' }, nameOf)).toBe('Players, not self');
		expect(describeTarget({ life: 'dead', alignment: 'evil' }, nameOf)).toBe('Dead evil players');
		expect(describeTarget({ characters: ['outlaw', 'loner'] }, nameOf)).toBe('Outlaw or Loner');
		expect(describeTarget({ types: ['minion', 'demon'], alignment: 'opposite' }, nameOf)).toBe(
			'Henchmen or Beasts, opposite alignment'
		);
		expect(
			describeTarget({ neighbour: { of: 'self', alive: true }, withLabel: 'Safe' }, nameOf)
		).toBe('Players, neighbours, skipping the dead, with Safe');
		// Plague Rider: its nearest Citizen each way round.
		expect(reminderTargetLabel(testGameCharacter('plaguerider'), 'Poisoned', nameOf)).toBe(
			'Citizens, nearest each side'
		);
		expect(describeTarget({ neighbour: { of: 'self', type: 'outsider' } }, nameOf)).toBe(
			'Players, nearest Outcasts each side'
		);
		expect(describeTarget({ notWithLabel: 'Poisoned' }, nameOf)).toBe('Players, not with Poisoned');
	});
});
