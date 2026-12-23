import { expect, it } from 'vitest';
import { webLinks } from './web-links.ts';

it('finds an address and leaves the words round it', () => {
	expect(webLinks('See https://example.com/a?b=1, then vote.')).toEqual([
		{ text: 'See ' },
		{ text: 'https://example.com/a?b=1', href: 'https://example.com/a?b=1' },
		{ text: ', then vote.' }
	]);
});

it('keeps brackets that belong to the address, and not those round it', () => {
	expect(webLinks('(https://example.com/x_(y))')[1].text).toBe('https://example.com/x_(y)');
	expect(webLinks('(https://example.com/x).')[1].text).toBe('https://example.com/x');
});

it('links nothing but https', () => {
	const text = 'javascript:alert(1) http://example.com data:text/html,x https://';
	expect(webLinks(text)).toEqual([{ text }]);
	expect(webLinks('')).toEqual([]);
});
