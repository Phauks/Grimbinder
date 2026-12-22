import { describe, expect, it } from 'vitest';
import drawings from '#lib/ui/icons/generated/ready-made.ts';
import { discColour, READY_MADE_PICTURES, readyMadeSvg } from '#lib/core/avatars/ready-made.ts';

describe('ready-made profile pictures', () => {
	it('each have a drawing', () => {
		expect(Object.keys(drawings).sort()).toEqual([...READY_MADE_PICTURES].sort());
		READY_MADE_PICTURES.forEach((id, i) =>
			expect(readyMadeSvg(i, drawings[id])).toContain('<path')
		);
	});

	it.each([4, 6])('never sit beside one of the same colour in %i columns', (columns) => {
		READY_MADE_PICTURES.forEach((_, i) => {
			const right = i + 1;
			if (right % columns) expect(discColour(i)).not.toBe(discColour(right));
			if (i + columns < READY_MADE_PICTURES.length)
				expect(discColour(i)).not.toBe(discColour(i + columns));
		});
	});
});
