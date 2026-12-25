import { describe, expect, it } from 'vitest';
import { WORKSHOP_KINDS } from '#lib/core/workshop/workshop.ts';
import { cantReview, countLabel, countText, kindIcon } from './workshop-text.ts';

describe('how each Workshop kind reads', () => {
	it('gives every kind an icon', () => {
		for (const kind of WORKSHOP_KINDS) expect(kindIcon(kind)).toBeTruthy();
	});

	it("counts each kind's own things", () => {
		expect(countText('info-tokens', 9)).toBe('9 cards');
		expect(countText('sound-pack', 1)).toBe('1 sound');
		expect(countText('achievements', 4)).toBe('4 achievements');
		expect(countText('collection', 12)).toBe('12 characters');
		expect(countLabel('sound-pack')).toBe('Sounds');
		expect(countLabel('art-pack')).toBe('Characters');
	});
});

it('someone who works on an item hears why they can’t review it', () => {
	expect(cantReview({ hidden: false })).toBeUndefined();
	expect(cantReview({ role: 'owner', hidden: false })).toBe(
		'You made it, and reviews come from other people.'
	);
	for (const role of ['member', 'collaborator'] as const) {
		expect(cantReview({ role, hidden: false })).toBe(
			'You work on it, and reviews come from other people.'
		);
	}
	expect(cantReview({ hidden: true })).toBe('It’s hidden from the Workshop.');
});
