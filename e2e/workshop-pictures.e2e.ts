import { expect, test } from '@playwright/test';
import { signedIn } from './friends.ts';
import { itemAction } from './library-actions.ts';
import { sayNoAi } from './publish-dialog.ts';

// A Workshop item's logo and its pictures, apart from each other (Trevor, 2026-12-24, mockups-15 B).

const PNG = Buffer.from(
	'iVBORw0KGgoAAAANSUhEUgAAAAMAAAACCAIAAAASFvFNAAAAFUlEQVR4nGM8wcXFwMDAwMDAxAADABByAOAp6i43AAAAAElFTkSuQmCC',
	'base64'
);

test('a script publishes with its own logo and a picture, which its page and Search show', async ({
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
	await publish
		.getByTestId('publish-pictures-file')
		.setInputFiles({ name: 'board.png', mimeType: 'image/png', buffer: PNG });
	await expect(publish.getByText('Pictures · 1 of 8')).toBeVisible();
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
	await page.getByRole('button', { name: 'Picture 1, full size' }).tap();
	await loaded(page.getByTestId('workshop-picture-full'));

	await page.goto('/workshop/search');
	await page.getByRole('searchbox').fill(name);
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
	await expect(next.getByTestId('publish-picture')).toHaveCount(2);
	await next.getByRole('button', { name: 'Remove Logo' }).tap();
	await expect(next.getByRole('button', { name: 'Add a logo' })).toBeVisible();
	await next.getByLabel('Updates', { exact: true }).fill('No logo.');
	await next.getByRole('button', { name: 'Publish', exact: true }).tap();
	await expect(page).toHaveURL(new RegExp(itemUrl));
	await expect(page.getByTestId('workshop-pictures').getByRole('button')).toHaveCount(1);
	await expect(page.getByTestId('workshop-logo')).toHaveCount(0);
});
