/**
 * Wake steps for changed characters: the new Outlaw is woken and shown "You are" and the Outlaw
 * token; a player the Taxidermist changes learns
 * their new character.
 */
import { describe, expect, it } from 'vitest';
import { plainGame, testCharacters as characters } from '#lib/core/model/fixtures.test-support.ts';
import { withCharacterChangeSteps } from './character-changes.ts';
import type { NightStep } from './night-order.ts';
import { nightTextSegments } from './night-text.ts';
import { nightTextPlain } from '#lib/core/item-tests/plain-text.ts';

const marker = (id: string, afterDawn = false): NightStep => ({
	id,
	kind: 'marker',
	afterDawn,
	placement: 'marker',
	notes: []
});

describe('withCharacterChangeSteps', () => {
	it('adds a wake step before Dawn for each changed seat, in the order given', () => {
		const steps = [marker('dusk'), marker('dawn'), marker('doomsdaytrain', true)];
		const out = withCharacterChangeSteps(
			plainGame(),
			steps,
			[
				{ seatId: 's1', characterId: 'outlaw' },
				{ seatId: 's4', characterId: 'bodyhopper' }
			],
			characters
		);
		expect(out.map((s) => s.id)).toEqual([
			'dusk',
			'changed@s1',
			'changed@s4',
			'dawn',
			'doomsdaytrain'
		]);
		expect(out[1]).toMatchObject({
			kind: 'custom',
			character: { id: 'outlaw' },
			changed: { seatId: 's1', characterId: 'outlaw' }
		});
	});

	it('shows the "You are" info token, then the new character', () => {
		const [step] = withCharacterChangeSteps(
			plainGame(),
			[],
			[{ seatId: 's1', characterId: 'outlaw' }],
			characters
		);
		expect(
			nightTextPlain(nightTextSegments(step.reminder ?? '', { reminders: [], remindersGlobal: [] }))
		).toBe('Wake this player. Show the «You are» info token, then the Outlaw token.');
	});

	it('changes nothing without changes, and skips unknown characters', () => {
		const steps = [marker('dusk'), marker('dawn')];
		expect(withCharacterChangeSteps(plainGame(), steps, [], characters)).toEqual(steps);
		expect(
			withCharacterChangeSteps(
				plainGame(),
				steps,
				[{ seatId: 's1', characterId: 'nobody' }],
				characters
			)
		).toEqual(steps);
	});
});
