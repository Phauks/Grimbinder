import { describe, expect, it } from 'vitest';
import { filesLoaded, routeNodes } from './check-load-size.ts';

describe('check-load-size', () => {
	it('counts each file a screen loads once, styles and shared files included', () => {
		const manifest = {
			page: { file: 'page.js', imports: ['a', 'b'], css: ['page.css'] },
			a: { file: 'a.js', imports: ['shared'] },
			b: { file: 'b.js', imports: ['shared', 'a'] },
			shared: { file: 'shared.js', css: ['shared.css'] },
			other: { file: 'other.js' }
		};
		expect([...filesLoaded(manifest, ['page'])].sort()).toEqual(
			['a.js', 'b.js', 'page.css', 'page.js', 'shared.css', 'shared.js'].sort()
		);
	});

	it('says which file the build lacks rather than counting nothing', () => {
		expect(() => filesLoaded({}, ['page'])).toThrow('no page');
	});

	it("reads each route's page from the app SvelteKit generates", () => {
		const app =
			'export const nodes = [];\nexport const dictionary = {\n\t\t"/": [3],\n\t\t"/join/[code]": [21,[2]],\n\t\t"/x": [~4]\n\t};';
		expect([...routeNodes(app)]).toEqual([
			['/', 3],
			['/join/[code]', 21],
			['/x', 4]
		]);
	});
});
