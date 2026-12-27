import { describe, expect, it } from 'vitest';
import { authorLogo, logoInScriptJson, scriptLogo } from './script-logo.ts';

describe('script logos', () => {
	it("keeps only an author's https logo link", () => {
		expect(authorLogo(' https://example.com/logo.png ')).toBe('https://example.com/logo.png');
		expect(authorLogo('http://example.com/logo.png')).toBeUndefined();
		expect(authorLogo('data:image/png;base64,AAAA')).toBeUndefined();
		expect(authorLogo('javascript:alert(1)')).toBeUndefined();
		expect(authorLogo('https://')).toBeUndefined();
		expect(authorLogo(42)).toBeUndefined();
	});

	it('shows the author’s logo, else none', () => {
		const logo = 'https://example.com/logo.png';
		expect(scriptLogo({ meta: { name: 'Mine', logo } })).toBe(logo);
		expect(scriptLogo({ meta: { name: 'Mine' } })).toBeUndefined();
	});

	it('reads _meta.logo from listed script JSON', () => {
		const logo = 'https://example.com/logo.png';
		expect(logoInScriptJson([{ id: '_meta', name: 'A', logo }, 'outlaw'])).toBe(logo);
		expect(logoInScriptJson(['outlaw'])).toBeUndefined();
		expect(logoInScriptJson({ id: '_meta', logo })).toBeUndefined();
	});
});
