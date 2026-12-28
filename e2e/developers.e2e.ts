import { expect, test } from '@playwright/test';
import { listedAdmin, signIn } from './admin.ts';
import { goTo } from './shell.ts';

// The API page (Trevor, 2026-12-26: "there should be a page for it here as well", picked "A:
// list of calls, one shown at a time"): the calls in a list, each with a page of its own holding
// its fields and an example. What the examples answer is worker/api-guide.test.ts.

test('the API page lists every call and shows one at a time', async ({ page }, testInfo) => {
	await page.goto('/');
	await goTo(page, 'App', 'Developers');
	await expect(page).toHaveURL(/\/developers$/);
	const main = page.getByRole('main');
	await expect(main.getByRole('heading', { level: 1 })).toHaveText('Developers');
	const calls = main.getByTestId('api-calls');
	await expect(calls.getByRole('link')).toHaveCount(43);

	await calls.getByRole('link', { name: 'Open public games' }).tap();
	await expect(page).toHaveURL(/\/developers\/open-games$/);
	const call = main.getByTestId('api-call');
	await expect(call).toContainText('/api/v1/open-games');
	await expect(call).toContainText('No key');
	await expect(call.locator('[data-guide-field="remainingAttendeeCapacity"]')).toBeVisible();
	await expect(main.getByTestId('api-example')).toContainText(
		'"Friday night, new players welcome"'
	);

	// A phone goes back to the list; on a tablet it stayed beside the call.
	const back = main.getByRole('button', { name: 'All calls' });
	if (testInfo.project.name === 'phone') await back.tap();
	else await expect(back).toBeHidden();
	await calls.getByRole('link', { name: 'Creating API Keys' }).tap();
	await expect(main.getByTestId('api-intro').getByRole('listitem')).toHaveCount(4);
	await main.getByRole('link', { name: 'Open API keys' }).tap();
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
	await expect(calls.getByRole('link', { name: 'API Keys', exact: true })).toHaveAttribute(
		'aria-current',
		'page'
	);
	await expect(main.getByRole('heading', { name: 'What a key can do' })).toBeVisible();
	await calls.getByRole('link', { name: 'Error Codes' }).click();
	await expect(main.getByTestId('api-intro')).toContainText('429');
	await expect(main.getByTestId('api-example')).toContainText('This call needs a key.');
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

// Trevor, 2026-12-27: "when left sidebar is open on api, i cannot see sub--pages".
test('a small laptop keeps the list beside the call with the sidebar open', async ({ page }) => {
	for (const width of [1280, 1024]) {
		await page.setViewportSize({ width, height: 720 });
		await page.goto('/developers/publish');
		const main = page.getByRole('main');
		await expect(page.getByRole('navigation', { name: 'Menu' })).toBeVisible();
		await expect(main.getByTestId('api-calls')).toBeVisible();
		await expect(main.getByTestId('api-call')).toBeVisible();
		await expect(main.getByTestId('api-example')).toBeVisible();
		await expect(main.getByRole('button', { name: 'All calls' })).toBeHidden();
	}
	// Another call opens at its top, however far down the last one was.
	const read = page.locator('main [data-main]');
	await read.evaluate((el) => el.scrollTo(0, 600));
	await page.getByTestId('api-calls').getByRole('link', { name: 'Release a beta' }).click();
	await expect(page.getByTestId('api-call')).toContainText('Release a beta');
	await expect.poll(() => read.evaluate((el) => el.scrollTop)).toBe(0);
});

// Trevor, 2026-12-27, picked "A: built into the API page"; what they answer is
// worker/admin-keys.test.ts.
test('an admin sees the calls of an admin key last, and nobody else does', async ({
	page
}, testInfo) => {
	await page.goto('/developers/admin-games');
	const main = page.getByRole('main');
	const calls = main.getByTestId('api-calls');
	await expect(calls.getByRole('link')).toHaveCount(43);
	await expect(main).not.toContainText('Games open now');

	await signIn(page, listedAdmin(testInfo, 27));
	await goTo(page, 'App', 'Developers');
	await expect(calls.getByRole('heading', { name: 'Admin' })).toBeVisible();
	await expect(calls.getByRole('link')).toHaveCount(50);
	await calls.getByRole('link', { name: 'Update feedback' }).tap();
	const call = main.getByTestId('api-call');
	await expect(call).toContainText('Admin: Feedback, Write');
	await expect(main.getByTestId('api-example')).toContainText('-X PATCH');
});
