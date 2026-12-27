import { describe, expect, it } from 'vitest';
import { LARGE_PICTURES } from '#lib/features/voice/call-pictures.ts';
import { en } from '#lib/i18n/messages/en.ts';

/**
 * Text gives a call's picture by its lines, such as 480p, never "SD" or "HD" (Trevor, 2026-12-27:
 * they "can mean many things"), and only the sizes a call really sends.
 */
describe('sizes of a call’s picture in the text', () => {
	const texts = Object.entries(en).map(
		([key, message]) =>
			`${key}: ${typeof message === 'string' ? message : Object.values(message).join(' ')}`
	);

	it('never says SD or HD', () => {
		expect(texts.filter((text) => /\b[SH]D\b/.test(text))).toEqual([]);
	});

	it('names only the sizes a call sends', () => {
		const said = new Set(texts.flatMap((text) => text.match(/\b\d{3,4}p\b/g) ?? []));
		const sent = Object.values(LARGE_PICTURES).map(({ height }) => `${height}p`);
		expect([...said].sort()).toEqual(sent.sort());
	});
});
