import { expect, test } from '@playwright/test';
import { listedAdmin, signIn } from './admin.ts';
import { goTo } from './shell.ts';

// The API page (Trevor, 2026-12-26: "there should be a page for it here as well", picked "A:
// list of calls, one shown at a time"): the calls in a list, each with a page of its own holding
// its fields and an example. What the examples answer is worker/api-guide.test.ts.

test('the API page lists every call and shows one at a time', async ({ page }) => {
	await page.goto('/');
	await goTo(page, 'App', 'API');
	await expect(page).toHaveURL(/\/developers$/);
	const main = page.getByRole('main');
	await expect(main.getByRole('heading', { level: 1 })).toHaveText('API');
	const calls = main.getByTestId('api-calls');
	await expect(calls.getByRole('link')).toHaveCount(38);

	await calls.getByRole('link', { name: 'Open public games' }).tap();
	await expect(page).toHaveURL(/\/developers\/open-games$/);
	const call = main.getByTestId('api-call');
	await expect(call).toContainText('/api/v1/open-games');
	await expect(call).toContainText('No key');
	await expect(call.locator('[data-guide-field="remainingAttendeeCapacity"]')).toBeVisible();
	await expect(main.getByTestId('api-example')).toContainText(
		'"Friday night, new players welcome"'
	);

	await main.getByRole('button', { name: 'All calls' }).tap();
	await calls.getByRole('link', { name: 'Start here' }).tap();
	await main.getByRole('link', { name: 'API keys' }).tap();
	await expect(page).toHaveURL(/\/account\/api-keys$/);
});

test('publishing shows how to work out the checksum, and the guide downloads', async ({ page }) => {
	await page.goto('/developers/publish');
	const main = page.getByRole('main');
	await expect(main.getByTestId('api-call')).toContainText('Workshop: Items, Write');
	await expect(main.getByTestId('api-example')).toContainText('export async function checksum');
	await main.getByRole('button', { name: 'Download the guide' }).tap();
	const [download] = await Promise.all([
		page.waitForEvent('download'),
		page.getByRole('button', { name: 'Markdown (.md)' }).tap()
	]);
	expect(download.suggestedFilename()).toBe('api-guide.md');
});

test('a laptop shows the list, the call and its example side by side', async ({ page }) => {
	await page.setViewportSize({ width: 1440, height: 900 });
	await page.goto('/developers');
	const main = page.getByRole('main');
	const calls = main.getByTestId('api-calls');
	await expect(calls.getByRole('link', { name: 'Start here' })).toHaveAttribute(
		'aria-current',
		'page'
	);
	await expect(main.getByRole('heading', { name: '1. Make a key' })).toBeVisible();
	await calls.getByRole('link', { name: 'Release a beta' }).click();
	await expect(calls.getByRole('link', { name: 'Release a beta' })).toHaveAttribute(
		'aria-current',
		'page'
	);
	await expect(main.getByTestId('api-call')).toBeVisible();
	await expect(main.getByTestId('api-example')).toBeVisible();
	// The list opens at the chosen call, even its last.
	await page.goto('/developers/ai-statement');
	await expect(calls.getByRole('link', { name: 'Change the AI statement' })).toBeInViewport();
});

// Trevor, 2026-12-27, picked "A: built into the API page"; what they answer is
// worker/admin-keys.test.ts.
test('an admin sees the calls of an admin key last, and nobody else does', async ({
	page
}, testInfo) => {
	await page.goto('/developers/admin-games');
	const main = page.getByRole('main');
	const calls = main.getByTestId('api-calls');
	await expect(calls.getByRole('link')).toHaveCount(38);
	await expect(main).not.toContainText('Games open now');

	await signIn(page, listedAdmin(testInfo, 27));
	await goTo(page, 'App', 'API');
	await expect(calls.getByRole('heading', { name: 'Admin' })).toBeVisible();
	await expect(calls.getByRole('link')).toHaveCount(45);
	await calls.getByRole('link', { name: 'Update feedback' }).tap();
	const call = main.getByTestId('api-call');
	await expect(call).toContainText('Admin: Feedback, Write');
	await expect(main.getByTestId('api-example')).toContainText('-X PATCH');
});
