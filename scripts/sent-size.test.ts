import { describe, expect, it } from 'vitest';
import { sentSize } from './lib/sent-size.ts';

describe('the size a file is sent at', () => {
	const words = Buffer.from('the same words again '.repeat(200));

	it('is compressed for text, and as it is for pictures and fonts', () => {
		expect(sentSize('a.js', words)).toBeLessThan(words.length / 10);
		expect(sentSize('a.webp', words)).toBe(words.length);
		expect(sentSize('a.woff2', words)).toBe(words.length);
	});

	it('is never more than the file', () => {
		expect(sentSize('a.json', Buffer.from('{}'))).toBe(2);
	});
});
