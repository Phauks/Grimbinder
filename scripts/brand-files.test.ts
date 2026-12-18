import { readdirSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { APP_NAME, BRAND } from '#lib/core/brand.ts';
import { BRAND_COPIES, withBrand } from './lib/brand-files.ts';

describe('the brand copies', () => {
	// Run `npm run brand:sync` when this fails after a change to src/lib/core/brand.ts.
	it.each(Object.keys(BRAND_COPIES))('%s matches src/lib/core/brand.ts', (path) => {
		const text = readFileSync(path, 'utf8');
		expect(withBrand(path, text)).toBe(text);
	});

	it('names the app in the installed app and the start-up failure screen', () => {
		const manifest = JSON.parse(readFileSync('static/manifest.webmanifest', 'utf8'));
		expect(manifest.name).toBe(APP_NAME);
		expect(manifest.short_name).toBe(BRAND.shortName);
		expect(manifest.icons.map((icon: { src: string }) => icon.src)).toEqual([
			BRAND.icons.small,
			BRAND.icons.large,
			BRAND.icons.maskable
		]);
		expect(readFileSync('static/boot-failure.js', 'utf8')).toContain(
			`var APP_NAME = '${APP_NAME}';`
		);
	});

	it('fails when a place it copies to is missing', () => {
		const sample = '{ "name": "Old", "short_name": "Old" }';
		expect(() => withBrand('static/manifest.webmanifest', sample)).toThrow(/description/);
	});
});

/** Where code lives that people's screens, files and emails read from. */
const SOURCE_DIRS = ['src', 'worker', 'scripts'];
const SOURCE_FILE = /\.(ts|svelte|js)$/;
const TEST_FILE = /\.(test|spec)\.ts$/;
/** A line that is only a comment, or the inside of one. */
const COMMENT = /^\s*(\/\/|\/\*|\*|<!--)/;

describe('the brand in code', () => {
	// Text and links read the name and addresses from src/lib/core/brand.ts, so a rename is
	// that file. Tests may use the real address as an example; comments may say the name.
	it('is never written out in place of BRAND', () => {
		const spelled = new RegExp(`${BRAND.name}|${BRAND.domain.replaceAll('.', '\\.')}`);
		const found: string[] = [];
		for (const dir of SOURCE_DIRS) {
			for (const file of readdirSync(dir, { recursive: true, encoding: 'utf8' })) {
				const path = `${dir}/${file}`;
				if (!SOURCE_FILE.test(path) || TEST_FILE.test(path) || path === 'src/lib/core/brand.ts') {
					continue;
				}
				readFileSync(path, 'utf8')
					.split('\n')
					.forEach((line, i) => {
						if (spelled.test(line) && !COMMENT.test(line)) found.push(`${path}:${i + 1}`);
					});
			}
		}
		expect(found).toEqual([]);
	});
});
