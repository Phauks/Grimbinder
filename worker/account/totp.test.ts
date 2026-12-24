import { describe, expect, it } from 'vitest';
import { base32, newTotpKey, totpCode, totpMatch, totpStep } from './totp.ts';

// RFC 6238, Appendix B: the SHA-1 rows, whose 8 digits end in the 6 an app shows.
const KEY = base32(new TextEncoder().encode('12345678901234567890'));
const VECTORS = [
	[59, '94287082'],
	[1111111109, '07081804'],
	[1111111111, '14050471'],
	[1234567890, '89005924'],
	[2000000000, '69279037'],
	[20000000000, '65353130']
] as const;

describe('codes from an authenticator app', () => {
	it.each(VECTORS)('are the RFC’s at %i seconds', async (seconds, code) => {
		expect(await totpCode(KEY, totpStep(seconds * 1000))).toBe(code.slice(-6));
	});

	it('write a key as RFC 4648 does', () => {
		const text = (words: string) => base32(new TextEncoder().encode(words));
		expect(text('foobar')).toBe('MZXW6YTBOI');
		expect(text('foob')).toBe('MZXW6YQ');
		expect(newTotpKey()).toMatch(/^[A-Z2-7]{32}$/);
	});

	it('count for one step either side, and no further', async () => {
		const now = 1111111111_000;
		const at = async (steps: number) =>
			totpMatch(KEY, await totpCode(KEY, totpStep(now) + steps), now);
		expect(await at(-1)).toBe(totpStep(now) - 1);
		expect(await at(0)).toBe(totpStep(now));
		expect(await at(1)).toBe(totpStep(now) + 1);
		expect(await at(-2)).toBeUndefined();
		expect(await at(2)).toBeUndefined();
	});
});
