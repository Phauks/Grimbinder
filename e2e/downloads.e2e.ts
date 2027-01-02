import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { expect, test, type Locator, type Page, type Route } from '@playwright/test';
import { BRAND } from '../src/lib/core/brand.ts';
import { expectNothingCovered } from './occlusion.ts';
import { goTo } from './shell.ts';

// Trevor (2026-12-26): "we do not properly delineate the difference in features between the PWA
// and the installed app", and "No popup modal for versions, should be built into the page". The
// web app and the desktop app side by side, then the newest files and checksums; older versions
// have a page of their own (Trevor, 2026-12-27).

/** What a row of the comparison says, its name first. */
const row = (page: Page, name: string) =>
	page.getByRole('row').filter({ has: page.getByRole('rowheader', { name, exact: true }) });

const AGENT = (system: string) =>
	`Mozilla/5.0 (${system}) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/142.0.0.0 Safari/537.36`;

test.describe('on an iPhone', () => {
	test.use({
		userAgent:
			'Mozilla/5.0 (iPhone; CPU iPhone OS 18_6 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.6 Mobile/15E148 Safari/604.1'
	});

	test('says what it gives, and how to install it here and elsewhere', async ({ page }) => {
		await page.goto('/');
		await goTo(page, 'App', 'Downloads');
		await expect(page.getByRole('heading', { level: 1, name: 'Downloads' })).toBeVisible();
		const main = page.getByRole('main');
		await expect(main.getByRole('heading', { level: 2 })).toHaveText([
			'Web app',
			'Desktop app',
			'Supported systems'
		]);
		await expect(row(page, 'Notifications').getByRole('cell')).toHaveText([
			'Included',
			/While it’s running/
		]);
		await expect(row(page, 'Keeps your saved games')).toBeVisible();
		// A Home Screen app there leaves links to Safari.
		await expect(row(page, 'Opens room links')).toHaveCount(0);
		await expect(main.getByText('On a computer')).toBeVisible();
		await expect(main.getByRole('button', { name: 'Download', exact: true })).toHaveCount(0);

		const works = main.getByTestId('downloads-systems');
		await expect(works.getByRole('heading')).toHaveText(['Web app', 'Desktop app']);
		await expect(works.getByRole('term')).toHaveText([
			'Chrome',
			'Edge',
			'Chromium',
			'Firefox',
			'Safari on a Mac',
			'iPhone and iPad',
			'Android',
			'Windows',
			'Mac',
			'Linux'
		]);
		// Apple's two are drawn in the page's own colour, the rest are pictures.
		await expect(works.locator('dt img')).toHaveCount(8);
		await expect(works.locator('dt svg')).toHaveCount(2);
		await expect(works).toContainText('iOS 18 or newer');
		await expect(works).toContainText('10 or newer');

		await main.getByRole('button', { name: 'Install', exact: true }).tap();
		const steps = page.getByRole('dialog', { name: 'Install app' });
		await expect(steps.getByRole('listitem').filter({ hasText: 'Tap Share' })).toBeVisible();
		await page.keyboard.press('Escape');
		await expect(steps).toBeHidden();

		const android = main.getByRole('button', { name: 'Android' });
		expect((await android.boundingBox())!.height).toBeGreaterThanOrEqual(43.9);
		await android.tap();
		await expect(page.getByRole('dialog', { name: 'Android' }).getByRole('listitem')).toHaveText([
			/Open the browser's menu/,
			/Tap Install/,
			/Tap Install/
		]);
	});
});

// Trevor (2026-12-29): Installed ran under the desktop app beside it on his phone.
test('the two apps stand apart once the web app is installed', async ({ page }) => {
	await page.addInitScript(() =>
		Object.defineProperty(navigator, 'standalone', { value: true, configurable: true })
	);
	await page.goto('/downloads');
	const main = page.getByRole('main');
	const installed = main.getByRole('button', { name: 'Installed' });
	await expect(installed).toBeDisabled();
	const button = (await installed.boundingBox())!;
	const beside = (await main.getByText('For hosting calls').boundingBox())!;
	expect(button.x + button.width).toBeLessThanOrEqual(beside.x);
	await expect(main.getByRole('columnheader', { name: 'Desktop app' })).toBeVisible();
	await expectNothingCovered(page);
});

test.describe('on a computer', () => {
	test.use({
		userAgent: AGENT('Windows NT 10.0; Win64; x64'),
		viewport: { width: 1440, height: 900 },
		isMobile: false,
		hasTouch: false,
		deviceScaleFactor: 1
	});

	test('offers the browser’s install, our own app to hosts, and every file', async ({ page }) => {
		test.skip(test.info().project.name !== 'tablet', 'one desktop run is enough');
		const HASH = 'ab12'.repeat(16);
		const file =
			(size: number, headers: Record<string, string> = {}) =>
			(route: Route) =>
				route.fulfill({
					headers: {
						'Content-Type': 'application/octet-stream',
						'Content-Length': String(size),
						...headers
					},
					body: Buffer.alloc(size)
				});
		const ofApp = { 'App-Version': '1.0.7', 'File-SHA256': HASH };
		await page.route('**/api/app/file/**', file(11_400_000, ofApp));
		await page.route('**/api/app/file/windows-zip', file(12_100_000, ofApp));
		// One file's answer comes late.
		let answer = () => {};
		const late = new Promise<void>((resolve) => (answer = resolve));
		await page.route('**/api/app/file/mac', async (route) => {
			await late;
			await file(11_400_000, ofApp)(route);
		});
		await page.route('**/api/app/versions', (route) =>
			route.fulfill({
				json: [
					{
						version: '1.0.6',
						at: '2026-12-30T12:00:00Z',
						files: [{ file: 'windows', size: 11_300_000, hash: HASH }]
					}
				]
			})
		);
		await page.goto('/downloads');
		const main = page.getByRole('main');
		// Trevor (2026-12-26) picked "Browser install first, app for hosts".
		await expect(main.getByRole('heading', { level: 2 })).toHaveText([
			'Web app',
			'Desktop app',
			'Supported systems',
			'All files',
			'Checksums'
		]);
		await expect(row(page, 'Free 1080p video in calls you host').getByRole('cell')).toHaveText([
			'No',
			/With fast internet/
		]);
		await expect(row(page, 'Opens room links').getByRole('cell')).toHaveText([
			'Included',
			/Coming soon/
		]);
		await expect(main.getByText('a call of 13 needs about 28 Mbps upload')).toBeVisible();
		await expect(main.getByText('Version 1.0.7 · 11.4 MB · .exe')).toBeVisible();

		// No browser prompt has come yet, so the button says where the browser keeps it.
		await main.getByRole('button', { name: 'Install', exact: true }).click();
		const byHand = page.getByRole('dialog', { name: 'Install app' });
		await expect(byHand.getByText('address bar')).toBeVisible();
		await page.keyboard.press('Escape');
		await expect(byHand).toBeHidden();

		// A download goes past page.route, so this checks where it asks, not what comes back.
		const downloads = async (button: Locator, path: string) => {
			const got = page.waitForEvent('download');
			await button.click();
			expect(new URL((await got).url()).pathname).toBe(path);
			const next = page.getByRole('dialog', { name: 'Open it' });
			await expect(next.getByText('Choose More info, then Run anyway.')).toBeVisible();
			await page.keyboard.press('Escape');
			await expect(next).toBeHidden();
		};
		await downloads(page.getByTestId('download-app-windows'), '/api/app/file/windows');
		await downloads(page.getByTestId('download-app-windows-zip'), '/api/app/file/windows-zip');

		// One download for everyone (Trevor, 2026-12-27: "I only want one download").
		const app = main.getByTestId('downloads-versions');
		await expect(app.getByRole('listitem')).toHaveText([
			/^1\.0\.7 Newest.*Windows\s*11\.4 MB · \.exe.*Windows zip\s*12\.1 MB · \.zip.*Mac.*Linux/s
		]);
		// Their file waits for every checksum, so it never leaves one out.
		await expect(main.getByTestId('downloads-checksums').getByText(HASH)).toHaveCount(3);
		await expect(main.getByRole('button', { name: 'Download Checksums' })).toBeDisabled();
		answer();
		await expect(main.getByTestId('downloads-checksums').getByText(HASH)).toHaveCount(4);
		// "allow downloading of checksum file" (Trevor, 2026-12-28), as `sha256sum -c` reads it.
		const sums = async (name: string, lines: string[]) => {
			const got = page.waitForEvent('download');
			await main.getByRole('button', { name: 'Download Checksums' }).click();
			const file = await got;
			expect(file.suggestedFilename()).toBe(name);
			expect(await readFile(await file.path(), 'utf8')).toBe(
				lines.map((line) => `${HASH}  ${line}\n`).join('')
			);
		};
		await sums(
			`${BRAND.fileSlug}-1.0.7-sha256.txt`,
			['exe', 'zip', 'dmg', 'deb'].map((end) => `${BRAND.fileSlug}.${end}`)
		);

		await main.getByRole('link', { name: 'Older versions' }).click();
		await expect(page.getByRole('heading', { level: 1, name: 'Older versions' })).toBeVisible();
		await expect(app.getByRole('listitem')).toHaveText([
			/^1\.0\.6 December 30, 2026.*Windows\s*11\.3 MB · \.exe/s
		]);
		await downloads(
			app.getByRole('button', { name: 'Download Windows' }),
			'/api/app/file/windows/1.0.6'
		);
		await sums(`${BRAND.fileSlug}-1.0.6-sha256.txt`, [`${BRAND.fileSlug}-1.0.6.exe`]);
		await main.getByRole('link', { name: 'Downloads' }).click();
		await expect(page).toHaveURL(/\/downloads$/);
	});

	// Trevor (2026-12-27): "allow users to use the app to do the hash check".
	test('says whether a downloaded file is one of ours, and which', async ({ page }) => {
		test.skip(test.info().project.name !== 'tablet', 'one desktop run is enough');
		const newest = Buffer.from('the newest installer');
		const older = Buffer.from('the one before that');
		const sum = (bytes: Buffer) => createHash('sha256').update(bytes).digest('hex');
		const serve = (bytes: Buffer) => (route: Route) =>
			route.fulfill({
				headers: {
					'App-Version': '1.0.7',
					'Content-Length': String(bytes.length),
					'File-SHA256': sum(bytes)
				},
				body: bytes
			});
		await page.route('**/api/app/file/*', serve(Buffer.from('another system')));
		await page.route('**/api/app/file/windows', serve(newest));
		await page.route('**/api/app/versions', (route) =>
			route.fulfill({
				json: [
					{
						version: '1.0.6',
						at: '2026-12-30T12:00:00Z',
						files: [{ file: 'windows', size: older.length, hash: sum(older) }]
					}
				]
			})
		);
		const sent: string[] = [];
		page.on('request', (request) => {
			if (request.postData()?.includes('installer')) sent.push(request.url());
		});
		const versions = page.waitForResponse('**/api/app/versions');
		await page.goto('/downloads');
		await versions;
		const box = page.getByTestId('downloads-check');
		await expect(page.getByTestId('downloads-checksums')).toContainText(sum(newest));
		const tall = (await box.boundingBox())!.height;
		const choose = async (buffer: Buffer) => {
			const chooser = page.waitForEvent('filechooser');
			await box.getByRole('button', { name: 'Choose file' }).click();
			await (await chooser).setFiles({ name: 'setup.exe', mimeType: 'application/x-exe', buffer });
		};

		await choose(newest);
		await expect(box).toContainText(/It matches.*1\.0\.7 · Windows · setup\.exe/s);
		await choose(older);
		await expect(box).toContainText(/It matches.*1\.0\.6 · Windows · setup\.exe/s);
		// Of the same size, and of another.
		for (const changed of ['the newest installe!', 'something else'])
			for (const file of [Buffer.from(changed), newest]) {
				await choose(file);
				await expect(box).toContainText(file === newest ? 'It matches' : 'Delete it and download');
			}
		expect((await box.boundingBox())!.height).toBe(tall);

		const dropped = await page.evaluateHandle(() => {
			const data = new DataTransfer();
			data.items.add(new File(['not ours'], 'other.exe'));
			return data;
		});
		await page.getByRole('main').dispatchEvent('drop', { dataTransfer: dropped });
		await expect(box).toContainText('It doesn’t match any of our files');
		await expect(box).toContainText('other.exe');
		expect(sent).toEqual([]);
	});

	test('says when it can’t check a file', async ({ page }) => {
		test.skip(test.info().project.name !== 'tablet', 'one desktop run is enough');
		await page.route('**/api/app/**', (route) => route.abort());
		await page.goto('/downloads');
		const box = page.getByTestId('downloads-check');
		await box
			.locator('input')
			.setInputFiles({ name: 'setup.exe', mimeType: '', buffer: Buffer.from('any') });
		await expect(box).toContainText('Couldn’t check it');
		await page.goto('/downloads/older-versions');
		await expect(page.getByRole('main')).toContainText('Couldn’t load them');
	});
});

test.describe('on a Linux computer', () => {
	test.use({ userAgent: AGENT('X11; Linux x86_64'), isMobile: false, hasTouch: false });

	test('offers our own app, and says what it lacks there', async ({ page }) => {
		test.skip(test.info().project.name !== 'tablet', 'one desktop run is enough');
		await page.goto('/downloads');
		await expect(page.getByTestId('download-app-linux')).toBeEnabled();
		await expect(page.getByTestId('download-app-windows')).toHaveCount(0);
		await expect(row(page, 'Voice and video calls').getByRole('cell')).toHaveText([
			'Included',
			'No'
		]);
		await expect(row(page, 'Updates itself').getByRole('cell')).toHaveText(['Included', 'No']);
	});
});
