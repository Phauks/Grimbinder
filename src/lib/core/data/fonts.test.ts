import { describe, expect, it } from 'vitest';
import { readMadeFonts } from './fonts.ts';

describe('readMadeFonts', () => {
	it('keeps the fonts the app ships, for the parts a creator sets', () => {
		const fonts = { heading: 'creepster', character: 'fraunces', ability: 'andika' };
		expect(readMadeFonts(fonts)).toEqual(fonts);
	});

	it('leaves out other fonts and parts, and a display font for rules text', () => {
		expect(
			readMadeFonts({
				heading: 'https://example.com/font.woff2',
				character: 'toString',
				ability: 'creepster',
				body: 'inter'
			})
		).toBeUndefined();
		expect(readMadeFonts({ heading: 'inter', ability: 'pirata-one' })).toEqual({
			heading: 'inter'
		});
	});

	it('reads anything else as none', () => {
		for (const raw of [undefined, null, 'creepster', 3, []]) {
			expect(readMadeFonts(raw)).toBeUndefined();
		}
	});
});
