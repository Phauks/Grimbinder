import { plainGame } from '#lib/core/model/fixtures.test-support.ts';
import { describe, expect, it } from 'vitest';
import { testGameData, testGameCharacters } from '#lib/core/testing/game-data.ts';
import { promptApplies, reminderPrompt } from './reminder-prompts.ts';

const data = testGameData();

describe('reminderPrompt', () => {
	it('asks to mark dead for the reminders that record a death', () => {
		// The Outlaw marks the player it kills as dead; the Coroner's reminder
		// marks the player executed today.
		expect(reminderPrompt(plainGame(), 'Dead', undefined, testGameCharacters())).toBe('markDead');
		expect(reminderPrompt(plainGame(), ' died today ', undefined, testGameCharacters())).toBe(
			'markDead'
		);
	});

	it('asks to mark dead for every official character whose reminder records a death', () => {
		// The Liar King kills a player each night* (Liar King), as
		// do the other Demons with a "Dead" reminder; Trevor (2026-11-02, M21) found the Liar King's
		// not asking, so each one is checked by its own id, not only by its words.
		const deaths = data.characters.flatMap((c) =>
			c.reminders
				.filter((label) => /^(dead|died today)$/i.test(label))
				.map((label) => [c.id, label] as const)
		);
		expect(deaths.map(([id]) => id)).toContain('liarking');
		for (const [id, label] of deaths)
			expect(reminderPrompt(plainGame(), label, id, testGameCharacters()), id).toBe('markDead');
	});

	it('asks to revive for the reminders that bring a dead player back', () => {
		// The Doctor once per game may resurrect a dead player
		// (Doctor); the Two-Gun Devil may regurgitate a
		// player it killed, who comes back alive.
		expect(reminderPrompt(plainGame(), 'Alive', undefined, testGameCharacters())).toBe('revive');
	});

	it('asks nothing for reminders about a death that has not happened', () => {
		// The Ballot Burner's and The Posse's "About To Die", the Schoolteacher's
		// "Cannot Die" and the Crooked Judge's "Survives Execution"
		// (Crooked Judge) never mean the player is dead.
		for (const label of ['About To Die', 'Cannot Die', 'Survives Execution', 'Poisoned'])
			expect(reminderPrompt(plainGame(), label, undefined, testGameCharacters())).toBeUndefined();
	});

	it('only asks when the seat is not already in that state', () => {
		expect(promptApplies('markDead', false)).toBe(true);
		expect(promptApplies('markDead', true)).toBe(false);
		expect(promptApplies('revive', true)).toBe(true);
		expect(promptApplies('revive', false)).toBe(false);
	});
});
