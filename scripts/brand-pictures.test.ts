import { existsSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { SALOON_PNG } from '../worker/account/email-picture.ts';
import { appIcon, emailPictureFile, ICON_FILES, iconsMark } from './lib/brand-pictures.ts';

describe('the pictures that carry the logo', () => {
	// Run `npm run brand:pictures` when this fails after a change to the logo or a picture.
	it('at the top of an email is drawn from the logo the app has', () => {
		expect(readFileSync('worker/account/email-picture.ts', 'utf8')).toBe(
			emailPictureFile(SALOON_PNG)
		);
	});

	it('are the app icons, in every size', () => {
		expect(readFileSync('scripts/lib/app-icons.mark', 'utf8')).toBe(iconsMark());
		expect(readFileSync('src/lib/assets/favicon.svg', 'utf8')).toBe(`${appIcon('tab')}\n`);
		for (const { path } of ICON_FILES) expect(existsSync(`static${path}`)).toBe(true);
	});

	it('at the top of an email is small enough to travel inside it', () => {
		expect(SALOON_PNG.length).toBeLessThan(100_000);
	});
});
