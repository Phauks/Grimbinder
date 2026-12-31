import { expect, test } from '@playwright/test';
import { signedIn } from './friends.ts';
import { itemAction } from './library-actions.ts';
import { sayNoAi } from './publish-dialog.ts';
import { searchWorkshop } from './page-actions.ts';

// A Workshop item's logo and its pictures, apart from each other (Trevor, 2026-12-24, mockups-15 B).

const PNG = Buffer.from(
	'iVBORw0KGgoAAAANSUhEUgAAAAMAAAACCAIAAAASFvFNAAAAFUlEQVR4nGM8wcXFwMDAwMDAxAADABByAOAp6i43AAAAAElFTkSuQmCC',
	'base64'
);
/** A second picture, so the two are told apart. */
const BLUE = Buffer.from(
	'iVBORw0KGgoAAAANSUhEUgAAAAMAAAACCAIAAAASFvFNAAAAEElEQVR4nGMQCVgAQQxwFgA5vAYZJsxGQwAAAABJRU5ErkJggg==',
	'base64'
);

test('a script publishes with its own logo and pictures, which its page and Search show', async ({
	browser
}) => {
	const { page } = await signedIn(browser, 'framer');
	// The script's logo is on another site, which lets anyone read it.
	await page.route('https://logos.example/**', (route) =>
		route.fulfill({
			body: PNG,
			contentType: 'image/png',
			headers: { 'Access-Control-Allow-Origin': '*' }
		})
	);
	const name = `Framed ${Date.now().toString(36)}`;
	await page.goto('/library');
	await page.getByLabel('Script file').setInputFiles({
		name: 'framed.json',
		mimeType: 'application/json',
		buffer: Buffer.from(
			JSON.stringify([
				{ id: '_meta', name, logo: 'https://logos.example/logo.png' },
				'outlaw',
				'cardcounter'
			])
		)
	});
	const opened = page.getByRole('dialog', { name }).or(page.getByRole('region', { name }));
	await expect(opened).toBeVisible();
	await (await itemAction(opened, 'Publish to the Workshop')).tap();
	const publish = page.getByRole('dialog', { name: `Publish ${name}` });
	const tiles = publish.getByTestId('publish-picture');
	await expect(tiles).toHaveCount(1);
	await expect(tiles.first()).toContainText('The script’s own');
	await publish.getByTestId('publish-pictures-file').setInputFiles([
		{ name: 'board.png', mimeType: 'image/png', buffer: PNG },
		{ name: 'night.png', mimeType: 'image/png', buffer: BLUE }
	]);
	await expect(publish.getByText('Pictures · 2 of 8')).toBeVisible();
	await sayNoAi(publish);
	await publish.getByLabel('Updates', { exact: true }).fill('First version.');
	await publish.getByRole('button', { name: 'Publish', exact: true }).tap();
	await expect(page).toHaveURL(/\/workshop\/[a-z0-9]{10}$/);
	const itemUrl = new URL(page.url()).pathname;

	/** The picture arrived and was read, not only asked for. */
	const loaded = (img: ReturnType<typeof page.getByTestId>) =>
		expect
			.poll(() => img.evaluate((el) => (el as HTMLImageElement).naturalWidth))
			.toBeGreaterThan(0);
	await loaded(page.getByTestId('workshop-logo'));
	// The gallery goes on by its arrows, its small pictures and a finger swiped across.
	const gallery = page.getByTestId('workshop-gallery');
	const stage = (n: number) => gallery.getByRole('button', { name: `Picture ${n}, full size` });
	await expect(stage(1)).toBeVisible();
	await gallery.getByRole('button', { name: 'Next picture' }).tap();
	await expect(stage(2)).toBeVisible();
	await gallery.getByRole('button', { name: 'Show picture 1' }).tap();
	await expect(gallery).toContainText('1 of 2');
	const finger = { pointerType: 'touch', pointerId: 7, clientY: 100 };
	await stage(1).dispatchEvent('pointerdown', { ...finger, clientX: 300 });
	await stage(1).dispatchEvent('pointerup', { ...finger, clientX: 100 });
	await expect(stage(2)).toBeVisible();

	// Full size, it goes on the same way, and by the arrow keys.
	await stage(2).tap();
	const full = page.getByRole('dialog', { name: 'Picture 2' });
	await loaded(page.getByTestId('workshop-picture-full'));
	await full.getByRole('button', { name: 'Next picture' }).tap();
	await expect(page.getByRole('dialog', { name: 'Picture 1' })).toBeVisible();
	await page.keyboard.press('ArrowRight');
	await expect(page.getByRole('dialog', { name: 'Picture 2' })).toBeVisible();
	await page.getByRole('dialog').getByRole('button', { name: 'Close' }).tap();

	// On a computer the logo stands above the column at the top right (Trevor, 2026-12-28).
	const phone = page.viewportSize()!;
	await page.setViewportSize({ width: 1440, height: 900 });
	const box = async (testid: string) => (await page.getByTestId(testid).boundingBox())!;
	await expect
		.poll(async () => (await box('workshop-logo')).x > (await box('workshop-gallery')).x)
		.toBe(true);
	const logo = await box('workshop-logo');
	const version = (await page.getByRole('combobox', { name: 'Version' }).boundingBox())!;
	expect(logo.x).toBeGreaterThan((await box('workshop-gallery')).x + 500);
	expect(logo.y + logo.height).toBeLessThanOrEqual(version.y);
	await page.setViewportSize(phone);

	await page.goto('/workshop/search');
	await searchWorkshop(page, name);
	const row = page
		.getByTestId('workshop-table')
		.getByRole('link', { name: new RegExp(`^${name}`) });
	await loaded(row.locator('img'));

	// The logo is taken out in the next version; the picture stays.
	await page.goto('/library');
	await page
		.getByRole('button', { name: new RegExp(`^${name}`) })
		.first()
		.tap();
	await (await itemAction(opened, 'Publish to the Workshop')).tap();
	const next = page.getByRole('dialog', { name: `Publish a new version of ${name}` });
	await expect(next.getByTestId('publish-picture')).toHaveCount(3);
	await next.getByRole('button', { name: 'Remove Logo' }).tap();
	await expect(next.getByRole('button', { name: 'Add a logo' })).toBeVisible();
	await next.getByLabel('Updates', { exact: true }).fill('No logo.');
	await next.getByRole('button', { name: 'Publish', exact: true }).tap();
	await expect(page).toHaveURL(new RegExp(itemUrl));
	await expect(
		page.getByTestId('workshop-gallery').getByRole('button', { name: /^Show picture/ })
	).toHaveCount(2);
	await expect(page.getByTestId('workshop-logo')).toHaveCount(0);
});
