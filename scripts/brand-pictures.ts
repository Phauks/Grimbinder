/**
 * Writes the app's icons and the emails' picture (`scripts/lib/brand-pictures.ts`): the icon for
 * browser tabs as an SVG, the rest as PNGs, as phones and mail apps don't take SVGs. Usage:
 * `npm run brand:pictures` after changing the logo or a picture; `brand-pictures.test.ts` fails
 * until it has run.
 */
import { writeFileSync } from 'node:fs';
import { chromium } from '@playwright/test';
import { chromiumPath } from './lib/chromium-path.ts';
import {
	appIcon,
	emailPicture,
	emailPictureFile,
	EMAIL_PICTURE_SIZE,
	ICON_FILES,
	iconsMark
} from './lib/brand-pictures.ts';

const root = new URL('../', import.meta.url);
const browser = await chromium.launch({ executablePath: chromiumPath() });

/** An SVG as a PNG, `scale` pixels to each of its own. */
async function png(svg: string, size: { width: number; height: number }, scale = 1) {
	const page = await browser.newPage({ viewport: size, deviceScaleFactor: scale });
	await page.setContent(`<style>body{margin:0}svg{display:block}</style>${svg}`);
	const picture = await page.screenshot({ omitBackground: true });
	await page.close();
	return picture;
}

for (const { path, size, kind } of ICON_FILES)
	writeFileSync(
		new URL(`static${path}`, root),
		await png(appIcon(kind), { width: size, height: size })
	);
writeFileSync(new URL('scripts/lib/app-icons.mark', root), iconsMark());
writeFileSync(new URL('src/lib/assets/favicon.svg', root), `${appIcon('tab')}\n`);

const email = await png(emailPicture(), EMAIL_PICTURE_SIZE, 2);
writeFileSync(
	new URL('worker/account/email-picture.ts', root),
	emailPictureFile(email.toString('base64'))
);
await browser.close();
