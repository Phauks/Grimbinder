import { expect, it } from 'vitest';
import { base64, fromBase64 } from './base64.ts';

it('encodes long files without overflowing, and reads them back', () => {
	const long = new Uint8Array(200_000).fill(65);
	expect(base64(long).slice(0, 4)).toBe('QUFB');
	expect(fromBase64(base64(long))).toEqual(long);
	expect(base64(new Uint8Array([104, 105]))).toBe('aGk=');
});
