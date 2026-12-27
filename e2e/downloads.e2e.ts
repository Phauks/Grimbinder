import { expect, test, type Locator, type Page, type Route } from '@playwright/test';
import { goTo } from './shell.ts';

// Trevor (2026-12-26): "we do not properly delineate the difference in features between the PWA
// and the installed app", and "No popup modal for versions, should be built into the page". The
// web app and the desktop app side by side, then every version and checksum.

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
		await expect(main.getByRole('heading', { level: 2 })).toHaveText(['Web app', 'Desktop app']);
		await expect(row(page, 'Notifications').getByRole('cell')).toHaveText([
			'Included',
			/While it’s running/
		]);
		await expect(row(page, 'Keeps your saved games')).toBeVisible();
		// A Home Screen app there leaves links to Safari.
		await expect(row(page, 'Opens room links')).toHaveCount(0);
		await expect(main.getByText('On a computer')).toBeVisible();
		await expect(main.getByRole('button', { name: 'Download', exact: true })).toHaveCount(0);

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
		await page.route('**/api/call-host/program/*', file(9_800_000));
		await page.route('**/api/app/versions', (route) =>
			route.fulfill({
				json: [
					{
						version: '1.0.6',
						at: '2026-12-30T12:00:00Z',
						files: [{ file: 'windows', size: 11_300_000 }]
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
			'Versions',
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

		const [app, host] = await main.getByTestId('downloads-versions').all();
		await expect(app.getByRole('listitem')).toHaveText([
			/^1\.0\.7 Newest.*Windows\s*11\.4 MB · \.exe.*Windows zip\s*12\.1 MB · \.zip.*Mac/s,
			/^1\.0\.6 Dec 30, 2026.*Windows\s*11\.3 MB · \.exe/s
		]);
		await expect(host.getByRole('listitem')).toHaveText([/Windows\s*9\.8 MB · \.exe.*Mac.*Linux/s]);
		await downloads(
			app.getByRole('listitem').nth(1).getByRole('button', { name: 'Download Windows' }),
			'/api/app/file/windows/1.0.6'
		);
		await expect(main.getByTestId('downloads-checksums').getByText(HASH)).toHaveCount(3);
		await expect(main.getByText('Get-FileHash *')).toBeVisible();
	});
});

test.describe('on a Linux computer', () => {
	test.use({ userAgent: AGENT('X11; Linux x86_64'), isMobile: false, hasTouch: false });

	test('gives hosts the program, as our own app has no calls there', async ({ page }) => {
		test.skip(test.info().project.name !== 'tablet', 'one desktop run is enough');
		await page.goto('/downloads');
		await expect(page.getByTestId('download-linux')).toBeEnabled();
		await expect(page.getByTestId('download-app-windows')).toHaveCount(0);
		await expect(row(page, 'Voice and video calls').getByRole('cell')).toHaveText([
			'Included',
			'No'
		]);
	});
});
