import { describe, expect, it } from 'vitest';
import drawings from '#lib/ui/icons/generated/ready-made.ts';
import {
	FIRST_READY_MADE_COLOUR,
	isReadyMadeColour,
	READY_MADE_COLOURS,
	READY_MADE_PICTURES,
	readyMadeInk,
	readyMadeSvg
} from '#lib/core/avatars/ready-made.ts';
import { contrastRatio } from '#lib/core/themes/contrast.ts';

describe('ready-made profile pictures', () => {
	it('each have a drawing, on whatever colour is chosen', () => {
		expect(Object.keys(drawings).sort()).toEqual([...READY_MADE_PICTURES].sort());
		for (const id of READY_MADE_PICTURES) {
			const svg = readyMadeSvg('#123456', drawings[id]);
			expect(svg).toContain('<path');
			expect(svg).toContain('fill="#123456"');
		}
	});

	// 3:1 is WCAG's least for a picture's shapes (1.4.11); the worst case is a mid tone.
	it.each([...READY_MADE_COLOURS.map((c) => c.hex), '#ffffff', '#000000', '#808080', '#ffff00'])(
		'keep the icon easy to see on %s',
		(disc) => {
			expect(contrastRatio(disc, readyMadeInk(disc))).toBeGreaterThanOrEqual(3);
		}
	);

	it('start on one of the offered colours', () => {
		expect(READY_MADE_COLOURS.map((c) => c.hex)).toContain(FIRST_READY_MADE_COLOUR);
		expect(READY_MADE_COLOURS.every((c) => isReadyMadeColour(c.hex))).toBe(true);
		expect(isReadyMadeColour('red')).toBe(false);
	});
});
