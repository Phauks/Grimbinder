import { describe, expect, it } from 'vitest';
import { WORKSHOP_KINDS } from '#lib/core/workshop/workshop.ts';
import { countLabel, countText, kindIcon } from './workshop-text.ts';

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
