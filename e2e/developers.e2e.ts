import { expect, test } from '@playwright/test';
import { listedAdmin, signIn } from './admin.ts';
import { goTo } from './shell.ts';

// The API page (Trevor, 2026-12-26: "there should be a page for it here as well", picked "A:
// list of calls, one shown at a time"): the calls in a list, each with a page of its own holding
// its fields and an example. What the examples answer is worker/api-guide.test.ts.

test('the API page lists every call and shows one at a time', async ({ page }, testInfo) => {
	await page.goto('/');
	await goTo(page, 'App', 'Developer API');
	await expect(page).toHaveURL(/\/developer-api$/);
	const main = page.getByRole('main');
	await expect(main.getByRole('heading', { level: 1 })).toHaveText('Developer API');
	const calls = main.getByTestId('api-calls');
	await expect(calls.getByRole('link')).toHaveCount(55);

	await calls.getByRole('link', { name: 'Open public games' }).tap();
	await expect(page).toHaveURL(/\/developer-api\/open-games$/);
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
	await page.goto('/developer-api/publish');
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

// Trevor, 2027-01-01, of a copy for AI agents: its address answers with words, not the app, also
// where the app is installed and its service worker answers every other page.
test.describe('with the app installed', { tag: '@data-check' }, () => {
	test.use({ serviceWorkers: 'allow' });

	test('the guide is plain text at its own address', async ({ page, request }) => {
		// Storing the whole app offline takes 13 s on a CI runner.
		test.slow();
		const answer = await request.get('/developer-api/guide.txt');
		expect(answer.headers()['content-type']).toContain('text/plain');
		expect(await answer.text()).toContain('/api/v1/open-games');

		await page.goto('/developer-api/sending-a-call');
		await expect(page.getByTestId('api-intro')).toContainText('/developer-api/guide.txt');
		await page.evaluate(() => navigator.serviceWorker.ready);
		await expect.poll(() => page.evaluate(() => !!navigator.serviceWorker.controller)).toBe(true);
		await page.goto('/developer-api/guide.txt');
		await expect(page.locator('body')).toContainText('Creating API Keys');
		await expect(page.getByRole('main')).toHaveCount(0);
	});
});

test('a laptop shows the list, the call and its example side by side', async ({ page }) => {
	await page.setViewportSize({ width: 1440, height: 900 });
	await page.goto('/developer-api');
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
	await page.goto('/developer-api/ai-statement');
	await expect(calls.getByRole('link', { name: 'Change the AI statement' })).toBeInViewport();
});

// Trevor, 2026-12-27: "when left sidebar is open on api, i cannot see sub--pages".
test('a small laptop keeps the list beside the call with the sidebar open', async ({ page }) => {
	for (const width of [1280, 1024]) {
		await page.setViewportSize({ width, height: 720 });
		await page.goto('/developer-api/publish');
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
	await page.goto('/developer-api/admin-games');
	const main = page.getByRole('main');
	const calls = main.getByTestId('api-calls');
	await expect(calls.getByRole('link')).toHaveCount(55);
	await expect(main).not.toContainText('Games open now');

	await signIn(page, listedAdmin(testInfo, 27));
	await goTo(page, 'App', 'Developer API');
	await expect(calls.getByRole('heading', { name: 'Admin' })).toBeVisible();
	await expect(calls.getByRole('link')).toHaveCount(62);
	await calls.getByRole('link', { name: 'Update feedback' }).tap();
	const call = main.getByTestId('api-call');
	await expect(call).toContainText('Admin: Feedback, Write');
	await expect(main.getByTestId('api-example')).toContainText('-X PATCH');
});
