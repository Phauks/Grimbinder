import { expect, test } from '@playwright/test';
import { listedAdmin, signIn } from './admin.ts';
import { menuAt, goTo } from './shell.ts';

// Plans (Trevor, 2026-12-22): Free Forever beside Pro in one table. Admins only until
// everything it promises works (core/payments/plans.ts `PLANS_OPEN`).

test('an admin compares the plans, and nobody else sees them yet', async ({ page }, testInfo) => {
	await page.goto('/plans');
	await expect(page.getByText('There are no paid plans yet.')).toBeVisible();
	await expect((await menuAt(page, 'App')).getByRole('link', { name: 'Plans' })).toHaveCount(0);

	await signIn(page, listedAdmin(testInfo, 9));
	await goTo(page, 'Alpha', 'Plans');
	await expect(page).toHaveURL(/\/plans$/);
	const table = page.getByRole('table', { name: 'What each plan includes' });
	const row = (name: string) =>
		table.getByRole('row').filter({ has: page.getByRole('rowheader', { name }) });
	await expect(table.getByRole('columnheader', { name: 'Free Forever' })).toContainText('$0');
	await expect(table.getByRole('columnheader', { name: 'Pro' })).toContainText('$5');
	await expect(row('Anyone you enlarge').getByRole('cell')).toHaveText([
		'Up to 480p',
		'Up to 720p for the whole game'
	]);
	await expect(row('Record your games').getByRole('cell')).toHaveText(['No', 'Kept for 30 days']);
	await expect(row('AI Helper for characters and games, 18 or over').getByRole('cell')).toHaveText([
		'No',
		'100 asks a month'
	]);
	await expect(row('Space for your Workshop items').getByRole('cell')).toHaveText([
		'300 MB',
		'5 GB'
	]);
	await expect(
		page.getByRole('listitem').filter({ hasText: 'Voice, video and chat' })
	).toBeVisible();
	// Buying is subscription.e2e.ts.
	await expect(page.getByRole('button', { name: 'Get Pro' })).toBeVisible();
	// The table fits the screen it is on.
	const width = await page.evaluate(() => document.documentElement.clientWidth);
	const box = (await table.boundingBox())!;
	expect(box.x + box.width).toBeLessThanOrEqual(width);
});

// Trevor (2026-12-31) picked "A: Everything on one screen" for a laptop.
test.describe('on a laptop', () => {
	test.use({ viewport: { width: 1440, height: 900 }, isMobile: false, deviceScaleFactor: 1 });

	test('the whole page shows without scrolling, Pro’s buttons under its price', async ({
		page
	}, testInfo) => {
		test.skip(testInfo.project.name !== 'tablet', 'one laptop run is enough');
		await signIn(page, listedAdmin(testInfo, 9));
		await page.goto('/plans');
		const pro = page.getByRole('columnheader', { name: 'Pro' });
		await expect(pro.getByRole('button', { name: 'Try Pro free for 7 days' })).toBeVisible();
		await expect(pro.getByRole('button', { name: 'Get Pro' })).toBeVisible();
		const more = page.getByRole('link', { name: 'Want to give more?' });
		await expect(more).toBeInViewport({ ratio: 1 });
	});
});
