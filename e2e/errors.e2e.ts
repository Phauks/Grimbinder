import { expect, test, type Page } from '@playwright/test';
import packageJson from '../package.json' with { type: 'json' };
import { shownVersion } from '../build-info.ts';
import { APP_NAME, BRAND, REPOSITORY_URL } from '../src/lib/core/brand.ts';
import { notAutomated } from './not-automated.ts';

const CHOOSER = `${REPOSITORY_URL}/issues/new/choose`;

/** Fills the Feedback window, sends it, and returns what reached the Worker. */
async function sendReport(page: Page): Promise<Record<string, string>> {
	const form = page.getByRole('dialog', { name: 'Feedback' });
	await expect(form).toBeVisible();
	const title = form.getByRole('textbox', { name: 'Title' });
	if (!(await title.inputValue())) await title.fill('Testing a report');
	await form.getByRole('textbox', { name: 'Post' }).fill('It broke while testing.');
	const [request] = await Promise.all([
		page.waitForRequest((r) => r.url().endsWith('/api/reports') && r.method() === 'POST'),
		form.getByRole('button', { name: 'Send' }).tap()
	]);
	await expect(form.getByTestId('feedback-sent')).toContainText('Sent to the admins.');
	const sent = request.postDataJSON();
	await form.getByRole('button', { name: 'Close' }).last().tap();
	return sent;
}

test('an uncaught error shows the corner card, and Details offers a scrubbed report', async ({
	page
}) => {
	await page.goto('/');
	await expect(page.getByRole('heading', { level: 1 })).toHaveText(APP_NAME);
	// Something nothing in the app catches, with a private-looking URL in its message.
	await page.evaluate(() =>
		setTimeout(() => {
			throw new Error('test failure at https://example.com/room?code=SECRET#script=abc');
		})
	);

	const card = page.getByTestId('error-notice');
	await expect(card).toBeVisible();
	await expect(card).toContainText('Something went wrong');
	const box = await card.boundingBox();
	const viewport = page.viewportSize();
	// Over the page in a corner, never pushing content.
	expect(await card.evaluate((el) => getComputedStyle(el).position)).toBe('fixed');
	expect(box!.width).toBeLessThanOrEqual(viewport!.width);

	await card.getByRole('button', { name: 'Details' }).tap();
	await expect(card).toBeHidden();
	const dialog = page.getByRole('dialog', { name: 'Problems on this device' });
	await expect(dialog).toBeVisible();
	await expect(dialog).toContainText('test failure at example.com/room');
	// A row opens that problem's details over the list.
	await dialog
		.getByTestId('problems')
		.getByRole('button', { name: /test failure/ })
		.tap();
	const details = page.getByRole('dialog', { name: 'Error' });
	await expect(details).toContainText('test failure at example.com/room');
	const report = details.getByRole('button', { name: 'Report' });
	expect((await report.boundingBox())!.height).toBeGreaterThanOrEqual(44);
	// Report opens the in-app form as a bug, with the problem's details to send along.
	await report.tap();
	const sent = await sendReport(page);
	expect(sent.kind).toBe('bug');
	expect(sent.title).toContain('test failure');
	expect(sent.details).toContain('uncaught');
	expect(sent.build).toMatch(/^v/);
	expect(JSON.stringify(sent)).not.toContain('SECRET');
	expect(JSON.stringify(sent)).not.toContain('script=abc');

	// The log survives a reload (so a crash can be reported after reopening), until cleared.
	await page.reload();
	expect(await page.evaluate(() => localStorage.getItem('grim-games:error-log:v1'))).toContain(
		'test failure'
	);
	await expect(page.getByTestId('error-notice')).toBeHidden();
});

test("a problem's stack names the source files, not the build's minified ones", async ({
	page
}) => {
	await page.goto('/');
	await expect(page.getByRole('heading', { level: 1 })).toHaveText(APP_NAME);
	// A frame at the first mapped place in one of this build's own files, as a crash in the app
	// would have (source-stack.ts reads the map the build writes beside it).
	await page.evaluate(async () => {
		const file = performance
			.getEntriesByType('resource')
			.map((entry) => new URL(entry.name).pathname)
			.find((path) => /^\/_app\/immutable\/nodes\/.+\.js$/.test(path))!;
		const map = await (await fetch(`${file}.map`)).json();
		const lines: string[] = map.mappings.split(';');
		const line = lines.findIndex((segments) => segments.length > 0);
		// The first segment's first value is its column: base64 VLQ, 5 bits per digit, low first,
		// with 32 marking a digit that continues and the lowest bit the sign.
		const digits = /^[g-z0-9+/]*[A-Za-f]/.exec(lines[line])![0];
		const B64 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';
		let column = 0;
		for (const [i, digit] of [...digits].entries()) column += (B64.indexOf(digit) & 31) << (5 * i);
		column >>= 1;
		const error = new Error('source map test');
		error.stack = `Error: source map test\n    at x (${location.origin}${file}:${line + 1}:${column + 1})`;
		setTimeout(() => {
			throw error;
		});
	});
	await page.getByTestId('error-notice').getByRole('button', { name: 'Details' }).tap();
	await page
		.getByRole('dialog', { name: 'Problems on this device' })
		.getByRole('button', { name: /source map test/ })
		.tap();
	const details = page.getByRole('dialog', { name: 'Error' });
	// Any source file: which one a built file starts with changes from build to build.
	await expect(details).toContainText(/at (src|node_modules)\/[\w/@+.-]+\.\w+:\d+:\d+/);
	await expect(details).not.toContainText('/_app/immutable/');
});

test('dismissing the card keeps the page as it was', async ({ page }) => {
	await page.goto('/');
	const heading = page.getByRole('heading', { level: 1 });
	// Measured once the fonts are in: a heading font arriving later widens it on its own.
	await page.evaluate(() => document.fonts.ready);
	const before = await heading.boundingBox();
	await page.evaluate(() => {
		void Promise.reject(new Error('rejected promise'));
	});
	const card = page.getByTestId('error-notice');
	await expect(card).toContainText('rejected promise');
	expect(await heading.boundingBox()).toEqual(before);
	await card.getByRole('button', { name: 'Dismiss' }).tap();
	await expect(card).toBeHidden();
});

test('an unknown address shows the logo and ways out, without reporting an error', async ({
	page
}) => {
	await page.goto('/library');
	await page.goto('/no-such-page');
	await expect(page.getByRole('heading', { name: 'Page not found' })).toBeVisible();
	const main = page.getByTestId('not-found');
	await expect(main).toContainText('Nothing behind these doors.');
	// The logo, with no menu beside it.
	await expect(main).toContainText(APP_NAME);
	await expect(main.locator('svg[data-moons]')).toBeVisible();
	await expect(page.getByRole('navigation')).toHaveCount(0);
	await expect(page.getByTestId('error-notice')).toBeHidden();
	for (const name of ['Library', 'Submit feedback', 'Home']) {
		const box = await main
			.getByRole(name === 'Submit feedback' ? 'button' : 'link', { name })
			.boundingBox();
		expect(box!.height).toBeGreaterThanOrEqual(44);
	}
	// The logo and the ways out fit on one screen, with no sideways scroll.
	const homeBox = await main.getByRole('link', { name: 'Home' }).boundingBox();
	expect(homeBox!.y + homeBox!.height).toBeLessThanOrEqual(page.viewportSize()!.height);
	expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(
		true
	);

	// Submit feedback opens its window, already titled; the address goes with it.
	await main.getByRole('button', { name: 'Submit feedback' }).tap();
	const form = page.getByRole('dialog', { name: 'Feedback' });
	await expect(form.getByRole('textbox', { name: 'Title' })).toHaveValue('Page not found');
	await form.getByRole('button', { name: 'See what’s sent' }).tap();
	const sent = page.getByRole('dialog', { name: 'See what’s sent' });
	await expect(sent).toContainText('/no-such-page');
	await sent.getByRole('button', { name: 'Close' }).tap();
	await form.getByRole('button', { name: 'Cancel' }).tap();

	await main.getByRole('link', { name: 'Library' }).tap();
	await expect(page).toHaveURL(/\/library$/);
	await page.goto('/no-such-page');
	await page.getByRole('link', { name: 'Home' }).tap();
	await expect(page.getByRole('heading', { level: 1 })).toHaveText(APP_NAME);
});

test.describe(() => {
	// This one needs the app's service worker, which the config blocks for every other test.
	test.use({ serviceWorkers: 'allow' });
	test('a bad address shows Page not found once, even while a newer build waits', async ({
		page,
		context
	}) => {
		// A newer build is deployed while this device still runs the one its service worker holds
		// (it changes only when the person taps Refresh). SvelteKit reloads a page that ends in an
		// error when it sees a newer version, which here loaded the held build again: endlessly.
		await page.goto('/');
		await page.evaluate(() => navigator.serviceWorker.ready);
		await expect.poll(() => page.evaluate(() => !!navigator.serviceWorker.controller)).toBe(true);
		await context.route('**/_app/version.json', (route) =>
			route.fulfill({ json: { version: 'a newer build' } })
		);
		let loads = 0;
		page.on('request', (request) => {
			if (request.resourceType() === 'document') loads++;
		});
		await page.goto('/accoun');
		await expect(page.getByRole('heading', { name: 'Page not found' })).toBeVisible();
		await page.waitForTimeout(3000);
		expect(loads).toBe(1);
		await expect(page.getByRole('heading', { name: 'Page not found' })).toBeVisible();
	});
});

test('if the app cannot start, a plain screen shows the error with Reload and Report', async ({
	page
}) => {
	// Simulates a broken deploy: the app's entry chunk fails to load, each time it tries again.
	// Starts at its last try (boot-failure.js), as all six take over a minute.
	test.setTimeout(60_000);
	await page.addInitScript(() => {
		const tries = JSON.stringify({ tries: 5, at: Date.now() });
		sessionStorage['grim-games:boot-tries'] ??= tries;
	});
	await page.route('**/_app/immutable/entry/**', (route) => route.abort());
	await notAutomated(page);
	const counted = page.waitForRequest('**/api/counts');
	await page.goto('/');
	const screen = page.locator('#boot-failure');
	await expect(screen).toBeVisible({ timeout: 40_000 });
	await expect(screen.getByRole('heading')).toHaveText("Couldn't start");
	await expect(screen.getByRole('img', { name: APP_NAME })).toBeVisible();
	await expect(screen).toContainText(`v${shownVersion(packageJson.version)} · `);
	// Counted by its kind only, so a build that can't start shows on the admins' Server page.
	expect((await counted).postDataJSON()).toMatchObject({
		kind: 'error',
		error: { area: 'boot', name: 'FileNotLoaded', place: '', handled: false }
	});
	for (const name of ['Reload', 'Load the latest version']) {
		const button = screen.getByRole('button', { name });
		expect((await button.boundingBox())!.height).toBeGreaterThanOrEqual(44);
	}
	await expect(screen.getByRole('link', { name: 'Copy and report on GitHub' })).toHaveAttribute(
		'href',
		CHOOSER
	);
});

test('a browser that blocks site storage gets a screen that says how to allow it', async ({
	page
}) => {
	// What Brave Shields, or any browser set to block all cookies, does to the page's storage.
	await page.addInitScript(() => {
		for (const name of ['localStorage', 'sessionStorage'])
			Object.defineProperty(window, name, {
				get() {
					throw new DOMException('Access is denied for this document.', 'SecurityError');
				}
			});
	});
	await page.goto('/');
	const screen = page.locator('#boot-failure');
	await expect(screen).toBeVisible();
	await expect(screen.getByRole('heading')).toHaveText("Couldn't start");
	await expect(screen.getByRole('img', { name: APP_NAME })).toBeVisible();
	await expect(screen).toContainText('This browser blocks site storage here');
	const reload = screen.getByRole('button', { name: 'Reload' });
	expect((await reload.boundingBox())!.height).toBeGreaterThanOrEqual(44);
	await expect(screen.getByRole('button', { name: 'Load the latest version' })).toHaveCount(0);
	await expect(screen.getByRole('link', { name: 'Copy and report on GitHub' })).toHaveCount(0);
});

test('a working app never shows the boot-failure screen', async ({ page }) => {
	await page.goto('/');
	await expect(page.getByRole('heading', { level: 1 })).toHaveText(APP_NAME);
	await page.waitForTimeout(3500);
	await expect(page.locator('#boot-failure')).toHaveCount(0);
});

/** Holds the app's page chunks back until `ms` after the page's load event, so it starts late. */
function startLate(page: Page, ms: number) {
	const loaded = new Promise<number>((done) => page.once('load', () => done(Date.now())));
	return page.route('**/_app/immutable/nodes/**', async (route) => {
		const at = await loaded;
		await new Promise((done) => setTimeout(done, Math.max(0, at + ms - Date.now())));
		await route.continue();
	});
}

test("another site's script that the page blocks never shows the boot-failure screen", async ({
	page
}) => {
	// What a host's injected script (Cloudflare's Web Analytics beacon) does: the Content
	// Security Policy blocks it, and its error fires before the app has started.
	await page.addInitScript(() => {
		addEventListener('DOMContentLoaded', () => {
			const beacon = document.createElement('script');
			beacon.src = 'https://static.example.com/beacon.min.js';
			document.head.append(beacon);
		});
	});
	await startLate(page, 4500);
	await page.goto('/');
	await expect(page.getByRole('heading', { level: 1 })).toHaveText(APP_NAME, { timeout: 15_000 });
	await expect(page.locator('#boot-failure')).toHaveCount(0);
});

test('the boot-failure screen goes away once a slow app starts', async ({ page }) => {
	// One of our own files failing shows the screen 3 seconds after load; the app starts later.
	await page.addInitScript(() => {
		addEventListener('DOMContentLoaded', () => {
			const missing = document.createElement('script');
			missing.src = '/not-a-file.js';
			document.head.append(missing);
		});
	});
	await startLate(page, 6000);
	await page.goto('/');
	await expect(page.locator('#boot-failure')).toBeVisible({ timeout: 10_000 });
	await expect(page.getByRole('heading', { level: 1 })).toHaveText(APP_NAME, { timeout: 15_000 });
	await expect(page.locator('#boot-failure')).toHaveCount(0);
});

test('a slow connection shows the loading sign, not the boot-failure screen, until the app starts', async ({
	page
}) => {
	test.setTimeout(60_000);
	// The app's pages arrive 14 seconds after the load event, with other files still arriving.
	await startLate(page, 14_000);
	await page.goto('/');
	const sign = page.getByRole('status', { name: 'Loading' });
	await expect(sign).toBeVisible();
	await page.waitForTimeout(11_500);
	await expect(sign).toBeVisible();
	await expect(page.locator('#boot-failure')).toHaveCount(0);
	await expect(page.getByRole('heading', { level: 1 })).toHaveText(APP_NAME, { timeout: 15_000 });
	await expect(sign).toHaveCount(0);
	await expect(page.locator('#boot-failure')).toHaveCount(0);
});

test('Diagnostics gathers build, device and problems on the device, without game data', async ({
	page
}) => {
	await page.goto('/');
	await expect(page.getByRole('heading', { level: 1 })).toHaveText(APP_NAME);
	await page.evaluate(() => {
		localStorage.setItem('grim-games:player-name-test', 'Sam the Storyteller');
		setTimeout(() => {
			throw new Error('diagnostics test at https://example.com/room?code=SECRET');
		});
	});
	await expect(page.getByTestId('error-notice')).toBeVisible();

	await page.goto('/diagnostics');
	const panel = page.getByTestId('diagnostics');
	await expect(page.getByRole('heading', { level: 1, name: 'Diagnostics' })).toBeVisible();
	await expect(panel).toHaveAttribute('aria-busy', 'false');
	for (const name of [
		'Build',
		'Problems',
		'App updates',
		'Storage',
		'Device',
		'Settings',
		'Live room'
	]) {
		await expect(panel.getByRole('heading', { level: 2, name })).toBeVisible();
	}
	await expect(panel).toContainText('1 problem');
	// The version and commit are here, and times carry the time of day.
	await expect(panel.locator('dt:text-is("Version")')).toHaveCount(1);
	await expect(panel.getByRole('link', { name: /^[0-9a-f]{7,}$/ })).toHaveAttribute(
		'href',
		new RegExp(`^${REPOSITORY_URL.replaceAll('.', '\\.')}/commit/`)
	);
	await expect(panel.locator('dt:text-is("Timestamp") + dd')).toHaveText(/\d{1,2}:\d{2}:\d{2}/);
	await expect(panel.getByRole('link', { name: 'Manage data' })).toHaveCount(0);
	// The settings, one long line, start closed; the copy carries them all the same.
	await expect(panel.getByRole('button', { name: 'Settings' })).toHaveAttribute(
		'aria-expanded',
		'false'
	);

	// Copy and Download are icons on the title's row, with no Refresh (Trevor, 2026-10-19).
	const main = page.getByRole('main');
	const h = (await main.getByRole('heading', { level: 1 }).boundingBox())!;
	for (const name of ['Copy diagnostics', 'Download diagnostics']) {
		const icon = (await main.getByRole('button', { name, exact: true }).boundingBox())!;
		expect(icon.height).toBeGreaterThanOrEqual(44);
		expect(Math.abs(icon.y + icon.height / 2 - (h.y + h.height / 2))).toBeLessThan(12);
	}
	await expect(main.getByRole('button', { name: 'Refresh', exact: true })).toHaveCount(0);
	await expect(panel.getByRole('button', { name: /Copy|Download/ })).toHaveCount(0);

	// The page's Submit feedback attaches the same diagnostics as the menu's (Trevor, 2026-12-23).
	await main.getByRole('button', { name: 'Submit feedback' }).tap();
	const sent = await sendReport(page);
	expect(sent.details).toContain('diagnostics test at example.com/room');
	expect(JSON.stringify(sent)).not.toContain('SECRET');
	expect(JSON.stringify(sent)).not.toContain('Sam the Storyteller');

	const [download] = await Promise.all([
		page.waitForEvent('download'),
		main.getByRole('button', { name: 'Download diagnostics' }).tap()
	]);
	expect(download.suggestedFilename()).toMatch(
		new RegExp(`^${BRAND.fileSlug}-diagnostics-\\d{4}-\\d{2}-\\d{2}-\\d{6}\\.txt$`)
	);
});

test('every problem on this device is in one table, repeats counted', async ({ page }) => {
	await page.goto('/');
	await expect(page.getByRole('heading', { level: 1 })).toHaveText(APP_NAME);
	await page.evaluate(() => {
		for (const message of ['first problem', 'second problem', 'second problem']) {
			setTimeout(() => {
				throw new Error(message);
			});
		}
	});
	await expect(page.getByTestId('error-notice')).toContainText('second problem');
	await page.getByTestId('error-notice').getByRole('button', { name: 'Details' }).tap();
	const table = page
		.getByRole('dialog', { name: 'Problems on this device' })
		.getByTestId('problems');
	const second = table.getByRole('row', { name: /second problem/ });
	await expect(table.getByRole('row', { name: /first problem/ })).toBeVisible();
	await expect(second.getByRole('cell').last()).toHaveText('2');
	// The whole row is the tap target, at least 44px tall.
	const box = (await second.boundingBox())!;
	expect(box.height).toBeGreaterThanOrEqual(44);
	await page.touchscreen.tap(box.x + box.width - 4, box.y + box.height / 2);
	await expect(page.getByRole('dialog', { name: 'Error' })).toContainText('second problem');
});

test('Clear problems is a trash can beside the X and asks first', async ({ page }) => {
	await page.goto('/');
	await expect(page.getByRole('heading', { level: 1 })).toHaveText(APP_NAME);
	await page.evaluate(() =>
		setTimeout(() => {
			throw new Error('clear me');
		})
	);
	await page.getByTestId('error-notice').getByRole('button', { name: 'Details' }).tap();
	const dialog = page.getByRole('dialog', { name: 'Problems on this device' });
	const clear = dialog.getByRole('button', { name: 'Clear problems' });
	const close = dialog.getByRole('button', { name: 'Close' }).first();
	const [c, x] = [(await clear.boundingBox())!, (await close.boundingBox())!];
	// Same header row, right beside the X.
	expect(Math.abs(c.y - x.y)).toBeLessThan(4);
	expect(x.x - (c.x + c.width)).toBeLessThan(c.width);
	await clear.tap();
	await page.getByRole('alertdialog').getByRole('button', { name: 'Confirm' }).tap();
	await expect(dialog).toContainText('No problems');
	await expect(clear).toBeDisabled();
});

test('a missing saved game keeps the setup title, with the reason under it', async ({ page }) => {
	await page.goto('/game/no-such-game/setup');
	await expect(page.getByRole('heading', { level: 1 })).toHaveText('Characters');
	await expect(page.getByText("This game isn't saved on this device.")).toBeVisible();
});
