import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { withLoadingScreen } from './lib/loading-screen.ts';

describe('the loading screen', () => {
	// Run `npm run moons:sync` when this fails after a change to the logo or its moves.
	it('in src/app.html is the logo and the moves the app has', () => {
		const html = readFileSync('src/app.html', 'utf8');
		expect(withLoadingScreen(html)).toBe(html);
	});

	it('says so when its place is gone', () => {
		expect(() => withLoadingScreen('<html></html>')).toThrow(/moons:sync/);
	});
});
