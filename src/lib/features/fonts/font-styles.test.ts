import { describe, expect, it } from 'vitest';
import { readMadeFonts } from '#lib/core/data/fonts.ts';
import { FONT_STYLES, styleOf } from './font-styles.ts';

describe('font styles', () => {
	it('set only fonts a script can carry, every part of them', () => {
		for (const { id, fonts } of FONT_STYLES) {
			expect(readMadeFonts(fonts) ?? {}, id).toEqual(fonts);
			expect([0, 3], id).toContain(Object.keys(fonts).length);
		}
	});

	it('are found again from their fonts, and a changed part makes a mix', () => {
		for (const style of FONT_STYLES) expect(styleOf(style.fonts)).toBe(style);
		expect(styleOf({ ...FONT_STYLES[1].fonts, ability: 'lexend' })).toBeUndefined();
	});
});
