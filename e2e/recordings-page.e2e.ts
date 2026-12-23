import { expect, test } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { silence } from './recordings.ts';

// A Pro game's recording played back (test builds only): the Recordings page lists what this
// device has a key for, its player plays the lines this person heard one after another, and
// Delete takes their own voice and camera out. The room server is stood in for here; what it
// lets each key have is checked in worker/record/routes.test.ts.
const ID = 'a'.repeat(64);
/** A player's key, and the Storyteller's from after they took over the same game. */
const KEY = 'b'.repeat(64);
const LATER_KEY = 'c'.repeat(64);
const STARTED = Date.now() - 60 * 60 * 1000;
const line = (id: string, speaker: string, at: number) => ({
	id,
	speaker,
	startedAt: STARTED + at,
	endedAt: STARTED + at + 4_000
});

test('a recording is listed, plays what you heard, and you can delete yourself from it', async ({
	page
}) => {
	await page.addInitScript(
		({ id, keys }) =>
			localStorage.setItem(
				'grim-games:recordings:v1',
				JSON.stringify({
					format: 1,
					recordings: keys.map((key) => ({ id, key, at: Date.now() }))
				})
			),
		{ id: ID, keys: [LATER_KEY, KEY] }
	);
	const deletedBy = new Set<string>();
	await page.route(`**/api/recordings/${ID}**`, async (route) => {
		const request = route.request();
		const key = (await request.headerValue('x-listen-key')) ?? '';
		const path = new URL(request.url()).pathname.replace(`/api/recordings/${ID}`, '');
		if (path === '/voice' && request.method() === 'DELETE') {
			deletedBy.add(key);
			return route.fulfill({ json: { deleted: 1 } });
		}
		if (path.startsWith('/lines/'))
			return route.fulfill({ contentType: 'audio/wav', body: silence(5) });
		// Each key may play its own part: the player's first line, and what the Storyteller heard.
		const lines =
			key === KEY
				? [line('line-1', 's1', 5_000), line('line-2', 's2', 95_000)]
				: [line('line-2', 's2', 95_000)];
		return route.fulfill({
			json: {
				id: ID,
				startedAt: STARTED,
				names: { s1: 'Ada', s2: 'Bo' },
				lines: deletedBy.size ? lines.filter((l) => l.speaker !== 's1') : lines,
				clips: [],
				yours: true
			}
		});
	});

	await page.goto('/recordings');
	const row = page.getByTestId('recordings').getByRole('listitem');
	await expect(row).toHaveCount(1);
	await expect(row).toContainText('Deleted in 30 days · 2 lines');
	// The 15 GB is the owner's; this person isn't it.
	await expect(page.getByTestId('recordings-storage')).toBeHidden();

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

	// Something in it shouldn't be kept: the Report form names this recording for an admin.
	await page.getByRole('button', { name: 'Report this recording' }).tap();
	const form = page.getByTestId('report-form');
	await expect(form.getByRole('textbox', { name: 'Title' })).toHaveValue('Call recording');
	await page.keyboard.press('Escape');
	await expect(form).toBeHidden();
	// Reporting stopped it playing.
	await expect(page.getByRole('button', { name: 'Play', exact: true })).toBeVisible();

	await page.goto('/recordings');
	await row.getByRole('button', { name: 'Delete what was recorded of me' }).tap();
	await page.getByRole('alertdialog').getByRole('button', { name: 'Confirm' }).tap();
	await expect(page.getByText('2 files deleted')).toBeVisible();
	await expect(row).toContainText('1 line');
	// Delete goes with every key this device holds for the recording.
	expect(deletedBy).toEqual(new Set([KEY, LATER_KEY]));
});

test('a recording that couldn’t be asked for is not said to be gone', async ({ page }) => {
	await page.addInitScript(
		({ id, key }) =>
			localStorage.setItem(
				'grim-games:recordings:v1',
				JSON.stringify({ format: 1, recordings: [{ id, key, at: Date.now() }] })
			),
		{ id: ID, key: KEY }
	);
	let gone = false;
	await page.route(`**/api/recordings/${ID}**`, (route) =>
		gone ? route.fulfill({ status: 404, json: { error: 'not found' } }) : route.abort()
	);
	await page.goto('/recordings');
	const row = page.getByTestId('recordings').getByRole('listitem');
	await expect(row).toContainText('Couldn’t load');
	gone = true;
	await page.reload();
	await expect(row).toContainText('No longer here');
});

test('the owner saves everything recorded as one zip, once the game is over', async ({ page }) => {
	await page.addInitScript(
		({ id, key }) =>
			localStorage.setItem(
				'grim-games:recordings:v1',
				JSON.stringify({ format: 1, recordings: [{ id, key, at: Date.now() }] })
			),
		{ id: ID, key: KEY }
	);
	let ended = false;
	await page.route(`**/api/recordings/${ID}**`, (route) => {
		const path = new URL(route.request().url()).pathname.replace(`/api/recordings/${ID}`, '');
		// Bo deleted their voice after the page opened: their line is gone, and is left out.
		if (path === '/lines/line-2') return route.fulfill({ status: 404, body: 'Not found' });
		if (path.startsWith('/lines/'))
			return route.fulfill({ contentType: 'audio/webm', body: Buffer.from('voice') });
		if (path === '/timeline') return route.fulfill({ json: { log: [] } });
		return route.fulfill({
			json: {
				id: ID,
				startedAt: STARTED,
				names: { s1: 'Ada', s2: 'Bo' },
				lines: [line('line-1', 's1', 5_000), line('line-2', 's2', 95_000)],
				clips: [],
				owner: true,
				bytes: 2_000_000,
				...(ended ? { all: true, endedAt: STARTED + 100_000, timeline: true } : {})
			}
		});
	});
	await page.goto('/recordings');
	const row = page.getByTestId('recordings').getByRole('listitem');
	// The owner's 15 GB, and Download only once the game is over.
	await expect(page.getByTestId('recordings-storage')).toBeVisible();
	await expect(page.getByTestId('recordings-storage')).toContainText('of 15 GB used');
	await expect(
		row.getByRole('button', { name: 'Download everything recorded, after Game over' })
	).toBeDisabled();

	ended = true;
	await page.reload();
	const saved = page.waitForEvent('download');
	await row.getByRole('button', { name: 'Download everything recorded', exact: true }).tap();
	const download = await saved;
	expect(download.suggestedFilename()).toMatch(/^Recording \d{4}-\d{2}-\d{2}\.zip$/);
	const zip = readFileSync((await download.path())!);
	for (const name of ['voices/1 00-00-05 Ada.webm', 'timeline.json'])
		expect(zip.includes(name), name).toBe(true);
	expect(zip.includes('Bo.webm')).toBe(false);
	await expect(page.getByText('Recording saved')).toBeVisible();
});

test('the Pro member sees their recording on a device with no key, and deletes it for everyone', async ({
	page
}) => {
	let deleted = false;
	const asked: (string | null)[] = [];
	await page.route('**/api/recordings/mine', (route) =>
		route.fulfill({ json: { recordings: deleted ? [] : [{ id: ID, startedAt: STARTED }] } })
	);
	await page.route(`**/api/recordings/${ID}`, async (route) => {
		const request = route.request();
		asked.push(await request.headerValue('x-listen-key'));
		if (request.method() === 'DELETE') {
			deleted = true;
			return route.fulfill({ json: { deleted: 4 } });
		}
		if (deleted) return route.fulfill({ status: 404, json: { error: 'not found' } });
		return route.fulfill({
			json: {
				id: ID,
				startedAt: STARTED,
				names: { s1: 'Ada' },
				lines: [line('line-1', 's1', 5_000)],
				clips: [],
				owner: true,
				all: true,
				bytes: 3_000_000,
				endedAt: STARTED + 50 * 60 * 1000
			}
		});
	});
	await page.goto('/recordings');
	const row = page.getByTestId('recordings').getByRole('listitem');
	await expect(row).toContainText('1 line');
	await expect(page.getByTestId('recordings-storage')).toBeVisible();
	await row.getByRole('button', { name: 'Delete this recording' }).tap();
	const ask = page.getByRole('alertdialog', { name: 'Delete this recording for everyone?' });
	await ask.getByRole('button', { name: 'Confirm' }).tap();
	await expect(page.getByText('4 files deleted')).toBeVisible();
	await expect(row).toContainText('No longer here');
	// The owner is known by their sign-in: no listen key is sent.
	expect(asked.every((key) => key === null)).toBe(true);
});

test('someone recorded, signed in on another device, deletes what was recorded of them', async ({
	page
}) => {
	const deleted: (string | null)[] = [];
	await page.route('**/api/recordings/mine', (route) =>
		route.fulfill({ json: { recordings: [{ id: ID, startedAt: STARTED }] } })
	);
	await page.route(`**/api/recordings/${ID}**`, async (route) => {
		const request = route.request();
		if (request.method() === 'DELETE') {
			deleted.push(await request.headerValue('x-listen-key'));
			return route.fulfill({ json: { deleted: 2 } });
		}
		return route.fulfill({
			json: {
				id: ID,
				startedAt: STARTED,
				names: { s1: 'Ada' },
				lines: deleted.length ? [] : [line('line-1', 's1', 5_000)],
				clips: [],
				yours: true
			}
		});
	});
	await page.goto('/recordings');
	const row = page.getByTestId('recordings').getByRole('listitem');
	await expect(row).toContainText('1 line');
	// Not the owner: no 15 GB line, and the bin takes out only their own part.
	await expect(page.getByTestId('recordings-storage')).toBeHidden();
	await row.getByRole('button', { name: 'Delete what was recorded of me' }).tap();
	await page.getByRole('alertdialog').getByRole('button', { name: 'Confirm' }).tap();
	await expect(page.getByText('2 files deleted')).toBeVisible();
	await expect(row).toContainText('0 lines');
	expect(deleted).toEqual([null]);
});
