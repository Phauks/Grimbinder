/**
 * Turns the pictures that carry the logo outside the app (`scripts/lib/brand-pictures.ts`) into
 * PNGs, as mail apps don't show SVGs. Usage: `npm run brand:pictures` after changing the logo or
 * a picture; `brand-pictures.test.ts` fails until it has run.
 */
import { writeFileSync } from 'node:fs';
import { chromium } from '@playwright/test';
import { chromiumPath } from './lib/chromium-path.ts';
import { emailPicture, emailPictureFile, EMAIL_PICTURE_SIZE } from './lib/brand-pictures.ts';

const { width, height } = EMAIL_PICTURE_SIZE;
const browser = await chromium.launch({ executablePath: chromiumPath() });
const page = await browser.newPage({ viewport: { width, height }, deviceScaleFactor: 2 });
await page.setContent(`<style>body{margin:0}svg{display:block}</style>${emailPicture()}`);
const png = await page.screenshot();
await browser.close();

writeFileSync(
	new URL('../worker/account/email-picture.ts', import.meta.url),
	emailPictureFile(png.toString('base64'))
);
console.log(`Updated worker/account/email-picture.ts (${Math.round(png.length / 1024)} KB)`);
