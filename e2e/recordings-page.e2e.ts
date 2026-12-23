import { expect, test } from '@playwright/test';
import { silence } from './recordings.ts';

// A Pro game's recording played back (test builds only): the Recordings page lists what this
// device has a key for, its player plays the lines this person heard one after another, and
// Delete takes their own voice and camera out. The room server is stood in for here; what it
// lets each key have is checked in worker/record/routes.test.ts.
const ID = 'a'.repeat(64);
const KEY = 'b'.repeat(64);
const STARTED = Date.now() - 60 * 60 * 1000;

test('a recording is listed, plays what you heard, and you can delete yourself from it', async ({
	page
}) => {
	await page.addInitScript(
		({ id, key }) =>
			localStorage.setItem(
				'grim-games:recordings:v1',
				JSON.stringify({ format: 1, recordings: [{ id, key, at: Date.now() }] })
			),
		{ id: ID, key: KEY }
	);
	const keys: string[] = [];
	let deleted = false;
	await page.route(`**/api/recordings/${ID}**`, async (route) => {
		const request = route.request();
		keys.push((await request.headerValue('x-listen-key')) ?? '');
		const path = new URL(request.url()).pathname.replace(`/api/recordings/${ID}`, '');
		if (path === '/voice' && request.method() === 'DELETE') {
			deleted = true;
			return route.fulfill({ json: { deleted: 1 } });
		}
		if (path.startsWith('/lines/'))
			return route.fulfill({ contentType: 'audio/wav', body: silence(5) });
		return route.fulfill({
			json: {
				id: ID,
				startedAt: STARTED,
				names: { s1: 'Ada', s2: 'Bo' },
				lines: deleted
					? [
							{
								id: 'line-2',
								speaker: 's2',
								startedAt: STARTED + 95_000,
								endedAt: STARTED + 99_000
							}
						]
					: [
							{ id: 'line-1', speaker: 's1', startedAt: STARTED + 5_000, endedAt: STARTED + 9_000 },
							{
								id: 'line-2',
								speaker: 's2',
								startedAt: STARTED + 95_000,
								endedAt: STARTED + 99_000
							}
						],
				clips: []
			}
		});
	});

	await page.goto('/recordings');
	const row = page.getByTestId('recordings').getByRole('listitem');
	await expect(row).toHaveCount(1);
	await expect(row).toContainText('Deleted in 30 days · 2 lines');

	await row.getByRole('link').tap();
	await expect(page).toHaveURL(`/recordings/${ID}`);
	const moments = page.getByTestId('recording-moments').getByRole('listitem');
	await expect(moments).toHaveCount(2);
	await expect(moments.first()).toContainText('Ada');
	await expect(moments.first()).toContainText('0:05');
	await expect(moments.last()).toContainText('1:35');
	await expect(page.getByTestId('recording-screen')).toContainText('No camera');

	await page.getByRole('button', { name: 'Play', exact: true }).tap();
	await expect(moments.first()).toContainText('Playing');
	await expect(page.getByTestId('recording-screen')).toContainText('Ada');
	await expect(page.getByTestId('recording-at')).toContainText('0:05 of 1:39');
	await page.getByRole('button', { name: 'Pause', exact: true }).tap();
	await moments.last().getByRole('button').tap();
	await expect(moments.last()).toContainText('Playing');
	await expect(moments.first()).not.toContainText('Playing');

	await page.goto('/recordings');
	await row.getByRole('button', { name: 'Delete what was recorded of me' }).tap();
	await page.getByRole('alertdialog').getByRole('button', { name: 'Confirm' }).tap();
	await expect(page.getByText('1 file deleted')).toBeVisible();
	await expect(row).toContainText('1 line');
	expect(new Set(keys)).toEqual(new Set([KEY]));
});
