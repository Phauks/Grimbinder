import { describe, expect, it } from 'vitest';
import { isFetchedForUs } from './fetched-pictures.ts';

describe('isFetchedForUs', () => {
	it('takes a picture on a site that is listed', () => {
		expect(isFetchedForUs('https://files.timwi.de/Tabletop%20Simulator/wire.png')).toBe(true);
	});
	it('refuses every other address, however like one it looks', () => {
		for (const link of [
			'https://example.com/a.png',
			'https://files.timwi.de.example.com/a.png',
			'https://example.com/files.timwi.de/a.png',
			'https://a.files.timwi.de/a.png',
			'http://files.timwi.de/a.png',
			'https://files.timwi.de:8443/a.png',
			'https://me@files.timwi.de/a.png',
			'https://files.timwi.de@example.com/a.png',
			`https://files.timwi.de/${'a'.repeat(2000)}`,
			'files.timwi.de/a.png',
			undefined,
			4
		])
			expect(isFetchedForUs(link), String(link)).toBe(false);
	});
});
