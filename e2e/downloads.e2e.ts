import { expect, test, type Route } from '@playwright/test';
import { goTo } from './shell.ts';

// Trevor (2026-12-25, "Mock it, call it Downloads", picked "A: This device first"): the menu's
// Downloads page gives the app's install steps for this device and the others, and the program
// that hosts calls, which only a computer can download.

const AGENT = (system: string) =>
	`Mozilla/5.0 (${system}) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/142.0.0.0 Safari/537.36`;

test.describe('on an iPhone', () => {
	test.use({
		userAgent:
			'Mozilla/5.0 (iPhone; CPU iPhone OS 18_6 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.6 Mobile/15E148 Safari/604.1'
	});

	test('gives this device’s steps, the others’ in a window, and no download', async ({ page }) => {
		await page.goto('/');
		await goTo(page, 'App', 'Downloads');
		await expect(page.getByRole('heading', { level: 1, name: 'Downloads' })).toBeVisible();
		await expect(page.getByRole('listitem').filter({ hasText: 'Tap Share' })).toBeVisible();
		await expect(page.getByText('Open this page on a computer to download it.')).toBeVisible();
		await expect(page.getByTestId('downloads-programs').getByRole('listitem')).toHaveCount(3);
		await expect(page.getByRole('button', { name: 'Download', exact: true })).toHaveCount(0);

		const android = page.getByRole('button', { name: /^Android/ });
		expect((await android.boundingBox())!.height).toBeGreaterThanOrEqual(43.9);
		await android.tap();
		const dialog = page.getByRole('dialog', { name: 'Android' });
		await expect(dialog.getByRole('listitem')).toHaveText([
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

	test('offers our own app, then this system’s program, with their sizes', async ({ page }) => {
		test.skip(test.info().project.name !== 'tablet', 'one desktop run is enough');
		const file = (size: number) => (route: Route) =>
			route.fulfill({
				headers: { 'Content-Type': 'application/octet-stream', 'Content-Length': String(size) },
				body: Buffer.alloc(size)
			});
		await page.route('**/api/app/file/windows', file(11_400_000));
		await page.route('**/api/call-host/program/*', file(9_800_000));
		await page.goto('/downloads');
		await expect(page.getByText('11.4 MB · .exe file')).toBeVisible();
		await expect(page.getByText('Windows warns you the first time.')).toBeVisible();
		const programs = page.getByTestId('downloads-programs').getByRole('listitem');
		await expect(programs).toHaveText([/Windows 9\.8 MB · \.exe file/, /Mac/, /Linux/]);

		// A download goes past page.route, so this checks where it asks, not what comes back.
		for (const [button, path] of [
			['download-app', '/api/app/file/windows'],
			['download-windows', '/api/call-host/program/windows']
		]) {
			const got = page.waitForEvent('download');
			await page.getByTestId(button).click();
			expect(new URL((await got).url()).pathname).toBe(path);
		}
	});
});

test.describe('on a Linux computer', () => {
	test.use({ userAgent: AGENT('X11; Linux x86_64'), isMobile: false, hasTouch: false });

	test('installs the app from the browser, which has calls there', async ({ page }) => {
		test.skip(test.info().project.name !== 'tablet', 'one desktop run is enough');
		await page.goto('/downloads');
		// Nothing has offered an install yet, so the button waits in its place.
		await expect(
			page.getByRole('main').getByRole('button', { name: 'Install app' })
		).toBeDisabled();
		await expect(page.getByTestId('download-app')).toHaveCount(0);
	});
});
