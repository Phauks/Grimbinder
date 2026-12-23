import { afterEach, describe, expect, it, vi } from 'vitest';
import { BRAND } from '../../src/lib/core/brand.ts';
import { isLeaked, isPersonal } from './password-check.ts';

afterEach(() => vi.restoreAllMocks());

describe('a password that is easy to guess', () => {
	it('is little more than the app, the address or the username', () => {
		const known = ['rowan.hill@example.com', 'rowan.hill', 'MoonOwl'];
		for (const password of [
			`${BRAND.name}1!`,
			'Rowan.Hill2026',
			'moonowl-moonowl',
			'rowan.hill@example.com'
		]) {
			expect(isPersonal(password, known), password).toBe(true);
		}
		for (const password of ['correct horse battery', 'moonowl likes cold tea', '1234567890']) {
			expect(isPersonal(password, known), password).toBe(false);
		}
	});

	// SHA-1 of "password" is 5BAA61E4C9B93F3F0682250B6CF8331B7EE68FD8.
	it('is in the list of leaked ones, which is sent 5 characters of its hash', async () => {
		const fetched = vi
			.spyOn(globalThis, 'fetch')
			.mockImplementation(async () =>
				Promise.resolve(
					new Response(
						'0018A45C4D1DEF81644B54AB7F969B88D65:0\r\n1E4C9B93F3F0682250B6CF8331B7EE68FD8:9'
					)
				)
			);
		expect(await isLeaked('password')).toBe(true);
		expect(String(fetched.mock.calls[0][0])).toMatch(/\/range\/5BAA6$/);
		expect(await isLeaked('another one entirely')).toBe(false);
	});

	it('is let through when the list pads the answer with it, or cannot be reached', async () => {
		vi.spyOn(console, 'warn').mockImplementation(() => {});
		const fetched = vi.spyOn(globalThis, 'fetch');
		fetched.mockResolvedValueOnce(new Response('1E4C9B93F3F0682250B6CF8331B7EE68FD8:0'));
		expect(await isLeaked('password')).toBe(false);
		fetched.mockRejectedValueOnce(new Error('down'));
		expect(await isLeaked('password')).toBe(false);
	});
});
