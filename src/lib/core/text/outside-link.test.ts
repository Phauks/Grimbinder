import { describe, expect, it } from 'vitest';
import { namesItsHost, outsideLink } from './outside-link.ts';

describe('outsideLink', () => {
	it('keeps an https page with the site it is on', () => {
		expect(outsideLink(' https://www.example.com/house-rules ')).toEqual({
			href: 'https://www.example.com/house-rules',
			host: 'example.com'
		});
	});

	it('refuses anything but https', () => {
		for (const url of [
			'http://example.com/rules',
			'javascript:alert(1)',
			'data:text/html,hi',
			'//example.com/rules',
			'example.com',
			'',
			42,
			undefined
		]) {
			expect(outsideLink(url)).toBeUndefined();
		}
	});

	it('shows a look-alike site by the name the browser visits', () => {
		// "аpple.com" with a Cyrillic а.
		expect(outsideLink('https://\u0430pple.com/login')?.host).toBe('xn--pple-43d.com');
	});

	it('shows the host, not the user name, of an address that carries one', () => {
		expect(outsideLink('https://grimbinder.com@evil.example/sign-in')?.host).toBe('evil.example');
	});
});

describe('namesItsHost', () => {
	it('is true when the words are the site', () => {
		const link = outsideLink('https://www.example.com/rules');
		expect(link && namesItsHost('example.com', link)).toBe(true);
		expect(link && namesItsHost('WWW.Example.com', link)).toBe(true);
		expect(link && namesItsHost('Example', link)).toBe(true);
		expect(link && namesItsHost('Sign in to Grimbinder', link)).toBe(false);
		expect(link && namesItsHost('Grimbinder', link)).toBe(false);
	});
});
