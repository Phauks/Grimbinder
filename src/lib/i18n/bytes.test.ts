import { expect, it } from 'vitest';
import { formatBytes, formatMaxBytes } from './bytes.ts';

it.each([
	[12_400, '12 kB'],
	[2_500_000, '2.5 MB'],
	[999_000_000, '999 MB'],
	[5_000_000_000, '5 GB']
])('%i bytes read as %s', (bytes, words) => {
	expect(formatBytes(bytes)).toBe(words);
});

it.each([
	[500_000, '500 kB'],
	[512_000, '512 kB'],
	[1_900_000, '1.9 MB'],
	[8_000_000, '8 MB']
])('a file of at most %i bytes reads as %s', (bytes, words) => {
	expect(formatMaxBytes(bytes)).toBe(words);
});
