import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { SALOON_PNG } from '../worker/account/email-picture.ts';
import { emailPictureFile } from './lib/brand-pictures.ts';

describe('the pictures that carry the logo', () => {
	// Run `npm run brand:pictures` when this fails after a change to the logo or a picture.
	it('at the top of an email is drawn from the logo the app has', () => {
		expect(readFileSync('worker/account/email-picture.ts', 'utf8')).toBe(
			emailPictureFile(SALOON_PNG)
		);
	});

	it('is small enough to travel inside every email', () => {
		expect(SALOON_PNG.length).toBeLessThan(100_000);
	});
});
