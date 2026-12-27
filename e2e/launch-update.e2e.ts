import { expect, test, type Page } from '@playwright/test';
import { SAVED_GAME_VERSION } from '../src/lib/core/engine/saved-game-version.ts';
import { LAUNCHED_KEY } from '../src/lib/features/about/launched.ts';
import { expectWayBack, menuButton, theMenu } from './shell.ts';

// These tests need a service worker to fake, which the config blocks for every other test.
test.use({ serviceWorkers: 'allow' });

// Trevor (2026-12-23): "Should we not allow launch until app update is loaded like discord?" He
// picked an update screen at launch, and an Update button in the menu. Trevor (2026-12-24): only
// the person opens the app past an update, so the screen has no time limit. Trevor (2026-12-24):
// "Can we allow people to read changelog of downloading items while the download commences?" He
// picked the list on the screen. Trevor (2026-12-26): "Add option in updater to auto-open when
// ready"; off, the screen waits for Update now.

interface FakeWindow {
	swFound: () => void;
	swProgress: (bytes: number, totalBytes: number, from?: 'running') => void;
	swInstalled: () => void;
	swFailed: () => void;
	/** Answers a check that `holds` left open: with a newer build, or none. */
	swAnswer: (newer: boolean) => void;
}

/**
 * A service worker the test drives: `swFound` starts a new build's download, as the browser's
 * check on opening does (`found` starts it before the app is up, `onAsk` when the app asks), `swProgress` moves it on, and
 * `swInstalled` or `swFailed` ends it. `swProgress` from 'running' is a report of the build in charge
 * of the page, which a first install's last ones are. SKIP_WAITING makes the build take over, after which
 * nothing waits. `savedGame` is the saved-game format the new build says it reads.
 */
async function fakeUpdates(
	page: Page,
	{ found = false, onAsk = false, holds = false, savedGame = SAVED_GAME_VERSION } = {}
) {
	await page.addInitScript(
		({ found, onAsk, holds, savedGame }) => {
			const on: Record<string, ((event: unknown) => void)[]> = {};
			const stateListeners: (() => void)[] = [];
			const foundListeners: (() => void)[] = [];
			const active = { state: 'activated', postMessage() {}, addEventListener() {} };
			const next = {
				state: 'installing',
				postMessage(message: { type?: string }, ports?: MessagePort[]) {
					if (message.type === 'BUILD_INFO') {
						ports?.[0]?.postMessage({ savedGame, notes: null });
						return;
					}
					sessionStorage.setItem('taken-over', '1');
					registration.waiting = null;
					(on.controllerchange ?? []).splice(0).forEach((listener) => listener({}));
				},
				addEventListener: (_: string, listener: () => void) => stateListeners.push(listener),
				removeEventListener() {}
			};
			const done = !!sessionStorage.getItem('taken-over');
			let answer = () => {};
			// `holds`: the check stays unanswered until `swAnswer`, as on a slow connection.
			const held = new Promise<void>((resolve) => (answer = resolve));
			const registration = {
				waiting: null as unknown,
				installing: (found && !done ? next : null) as unknown,
				active,
				addEventListener: (_: string, listener: () => void) => foundListeners.push(listener),
				// `onAsk`: the browser leaves its own check for later, so only asking finds the build.
				update: () => {
					if (onAsk && !done && !registration.installing && !registration.waiting) {
						registration.installing = next;
						foundListeners.forEach((listener) => listener());
					}
					return holds && !done ? held : Promise.resolve();
				}
			};
			Object.defineProperty(navigator, 'serviceWorker', {
				value: {
					controller: active,
					ready: Promise.resolve(registration),
					register: () => Promise.resolve(registration),
					getRegistration: () => Promise.resolve(registration),
					startMessages() {},
					addEventListener: (type: string, listener: (event: unknown) => void) =>
						(on[type] ??= []).push(listener),
					removeEventListener() {}
				}
			});
			const end = (state: string) => {
				next.state = state;
				registration.installing = null;
				if (state === 'installed') registration.waiting = next;
				stateListeners.forEach((listener) => listener());
			};
			Object.assign(window, {
				swAnswer: (newer: boolean) => {
					if (newer) {
						registration.installing = next;
						foundListeners.forEach((listener) => listener());
					}
					answer();
				},
				swFound: () => {
					registration.installing = next;
					foundListeners.forEach((listener) => listener());
				},
				swProgress: (bytes: number, totalBytes: number, from?: 'running') =>
					(on.message ?? []).forEach((listener) =>
						listener({
							data: { type: 'PRECACHE_PROGRESS', done: 1, total: 2, bytes, totalBytes },
							source: from === 'running' ? active : next
						})
					),
				swInstalled: () => end('installed'),
				swFailed: () => end('redundant')
			});
		},
		{ found, onAsk, holds, savedGame }
	);
	const running = await (await page.request.get('/build-notes.json')).json();
	await page.route('**/build-notes.json', (route) =>
		route.fulfill({
			json: {
				commit: 'd'.repeat(40),
				commits: [{ sha: 'd'.repeat(40), subject: 'A newer change' }, ...running.commits]
			}
		})
	);
}

const sw = (page: Page, call: 'swFound' | 'swInstalled' | 'swFailed') =>
	page.evaluate((call) => (window as unknown as FakeWindow)[call](), call);
const progress = (page: Page, bytes: number, total: number, from?: 'running') =>
	page.evaluate(
		([bytes, total, from]) => (window as unknown as FakeWindow).swProgress(bytes, total, from),
		[bytes, total, from] as const
	);
const answer = (page: Page, newer: boolean) =>
	page.evaluate((newer) => (window as unknown as FakeWindow).swAnswer(newer), newer);
/** The app goes to the background for half a minute and comes back. */
async function comeBack(page: Page) {
	const show = (state: 'hidden' | 'visible') =>
		page.evaluate((state) => {
			Object.defineProperty(document, 'visibilityState', { value: state, configurable: true });
			document.dispatchEvent(new Event('visibilitychange'));
		}, state);
	await page.evaluate(() => {
		const now = Date.now.bind(Date);
		Date.now = () => now() + 31_000;
	});
	await show('hidden');
	await show('visible');
}
const screenOf = (page: Page) => page.getByTestId('launch-update');
const takenOver = (page: Page) => page.evaluate(() => sessionStorage.getItem('taken-over'));

test('an update found as the app opens shows its download, then waits for Update now', async ({
	page
}) => {
	await fakeUpdates(page, { found: true });
	await page.goto('/');
	const screen = screenOf(page);
	await expect(screen).toBeVisible();
	await progress(page, 1_100_000, 1_800_000);
	await expect(screen.getByText('1.1 MB of 1.8 MB')).toBeVisible();
	await expect(screen.getByRole('progressbar')).toHaveAttribute('aria-valuenow', '61');
	await expect(screen.getByRole('heading', { name: /^Updates/ })).toBeVisible();
	await expect(screen.getByText('A newer change')).toBeVisible();
	await expectWayBack(page);
	const button = (await screen.getByRole('button').boundingBox())!;
	expect(button.height).toBeGreaterThanOrEqual(44);
	expect(button.y + button.height).toBeLessThanOrEqual(page.viewportSize()!.height);

	await sw(page, 'swInstalled');
	const update = screen.getByRole('button', { name: 'Update now' });
	await expect(update).toBeVisible();
	// Coming back after a while doesn't restart it either.
	await comeBack(page);
	expect(await takenOver(page)).toBeNull();

	const loaded = page.waitForEvent('load');
	await update.tap();
	await loaded;
	expect(await takenOver(page)).toBe('1');
	await expect(menuButton(page)).toBeVisible();
	await expect(screen).toHaveCount(0);
});

test('Open now opens the app, and the update waits behind the usual card', async ({ page }) => {
	await fakeUpdates(page, { found: true });
	await page.goto('/');
	await screenOf(page).getByRole('button', { name: 'Open now, update later' }).tap();
	await expect(screenOf(page)).toHaveCount(0);
	await sw(page, 'swInstalled');
	await expect(page.getByTestId('update-banner')).toBeVisible();
	expect(await takenOver(page)).toBeNull();
});

test('with Open when ready on, the app starts on the update by itself', async ({
	page,
	context
}) => {
	await fakeUpdates(page, { found: true });
	await page.goto('/');
	await screenOf(page).getByText('Open when ready').tap();
	const loaded = page.waitForEvent('load');
	await sw(page, 'swInstalled');
	await loaded;
	expect(await takenOver(page)).toBe('1');

	// The device remembers it for the next update.
	const again = await context.newPage();
	await fakeUpdates(again, { found: true });
	await again.goto('/');
	await expect(screenOf(again).getByRole('checkbox', { name: 'Open when ready' })).toBeChecked();
});

test('turning Open when ready on while it waits opens at once @data-check', async ({ page }) => {
	await fakeUpdates(page, { found: true });
	await page.goto('/');
	await expect(screenOf(page)).toBeVisible();
	await sw(page, 'swInstalled');
	await expect(screenOf(page).getByRole('button', { name: 'Update now' })).toBeVisible();
	const loaded = page.waitForEvent('load');
	await screenOf(page).getByText('Open when ready').tap();
	await loaded;
	expect(await takenOver(page)).toBe('1');
});

test('a slow update holds the app until the person opens it @data-check', async ({ page }) => {
	await page.clock.install();
	await fakeUpdates(page, { found: true });
	await page.goto('/');
	await expect(screenOf(page)).toBeVisible();
	await page.clock.runFor(60_000);
	await expect(screenOf(page)).toBeVisible();
	await screenOf(page).getByRole('button', { name: 'Open now, update later' }).tap();
	await expect(screenOf(page)).toHaveCount(0);
	await sw(page, 'swInstalled');
	await expect(page.getByTestId('update-banner')).toBeVisible();
	expect(await takenOver(page)).toBeNull();
});

test('opening the app asks for a newer build instead of waiting for the browser', async ({
	page
}) => {
	await fakeUpdates(page, { onAsk: true });
	await page.goto('/');
	await expect(screenOf(page)).toBeVisible();
});

const away = async (page: Page, ms: number) => {
	const show = (state: 'hidden' | 'visible') =>
		page.evaluate((state) => {
			Object.defineProperty(document, 'visibilityState', { value: state, configurable: true });
			document.dispatchEvent(new Event('visibilitychange'));
		}, state);
	await show('hidden');
	await page.clock.runFor(ms);
	await show('visible');
};

test('coming back after a while in the background is an opening too @data-check', async ({
	page
}) => {
	await page.clock.install();
	await fakeUpdates(page);
	await page.goto('/about');
	await page.getByRole('heading', { name: 'About', level: 1 }).tap();
	// A short trip away isn't one.
	await away(page, 5_000);
	await sw(page, 'swFound');
	await (await theMenu(page)).getByRole('button', { name: 'Updating' }).waitFor();
	await expect(screenOf(page)).toHaveCount(0);
	await sw(page, 'swFailed');

	await page.reload();
	await expect(page.getByRole('heading', { name: 'About', level: 1 })).toBeVisible();
	await away(page, 31_000);
	await sw(page, 'swFound');
	await expect(screenOf(page)).toBeVisible();
});

test('a page restored after a while in the background is an opening @data-check', async ({
	page
}) => {
	await page.addInitScript(
		(key) => sessionStorage.setItem(key, String(Date.now() - 60_000)),
		LAUNCHED_KEY
	);
	await fakeUpdates(page, { found: true });
	await page.goto('/');
	await expect(screenOf(page)).toBeVisible();
});

test('an update that fails to download opens the app @data-check', async ({ page }) => {
	await fakeUpdates(page, { found: true });
	await page.goto('/');
	await expect(screenOf(page)).toBeVisible();
	await sw(page, 'swFailed');
	await expect(screenOf(page)).toHaveCount(0);
	await expect(menuButton(page)).toBeVisible();
});

// A first visit stores the app too, and on a slow start its last progress reports arrive once
// that build already runs the page. The screen covered the sign-in form for 5 seconds then.
test('storing the app on a first visit is not an update @data-check', async ({ page }) => {
	await fakeUpdates(page);
	await page.goto('/');
	await expect(menuButton(page)).toBeVisible();
	await progress(page, 1_100_000, 1_800_000, 'running');
	await expect((await theMenu(page)).getByTestId('nav-action-update')).toHaveText('Updates');
	await expect(screenOf(page)).toHaveCount(0);
});

test('nothing covers a page someone already touched, or a reload @data-check', async ({ page }) => {
	await fakeUpdates(page);
	await page.goto('/about');
	await page.getByRole('heading', { name: 'About', level: 1 }).tap();
	await sw(page, 'swFound');
	await (await theMenu(page)).getByRole('button', { name: 'Updating' }).waitFor();
	await expect(screenOf(page)).toHaveCount(0);

	await page.reload();
	await expect(page.getByRole('heading', { name: 'About', level: 1 })).toBeVisible();
	await sw(page, 'swFound');
	await (await theMenu(page)).getByRole('button', { name: 'Updating' }).waitFor();
	await expect(screenOf(page)).toHaveCount(0);
});

test('a game or a room is never held back @data-check', async ({ page }) => {
	await fakeUpdates(page, { found: true });
	await page.goto('/play');
	await expectWayBack(page);
	await progress(page, 1_100_000, 1_800_000);
	await expect(screenOf(page)).toHaveCount(0);
});

test('an update that reads another saved-game format waits for a tap @data-check', async ({
	page
}) => {
	await fakeUpdates(page, { found: true, savedGame: SAVED_GAME_VERSION + 1 });
	await page.goto('/');
	await expect(screenOf(page)).toBeVisible();
	await sw(page, 'swInstalled');
	await expect(screenOf(page)).toHaveCount(0);
	await expect(page.getByTestId('update-banner')).toBeVisible();
	expect(await takenOver(page)).toBeNull();
});

test("the menu's Check for updates becomes Update now, in the same place", async ({ page }) => {
	await fakeUpdates(page);
	await page.goto('/about');
	await page.getByRole('heading', { name: 'About', level: 1 }).tap();
	const button = (await theMenu(page)).getByTestId('nav-action-update');
	await expect(button).toHaveText('Updates');
	await button.tap();
	await expect(page.getByText('Up to date', { exact: true })).toBeVisible();
	await expect(button).not.toHaveCSS('transform', /matrix/);
	await page.evaluate(() => document.fonts.ready);
	const before = await button.boundingBox();

	await sw(page, 'swFound');
	await expect(button).toHaveText('Updating');
	await expect(button).toBeDisabled();
	await sw(page, 'swInstalled');
	await expect(button).toHaveText('Update');
	await expect(button).toHaveAccessibleName('Update now');
	await expect.poll(() => button.boundingBox()).toEqual(before);

	const loaded = page.waitForEvent('load');
	await button.tap();
	await loaded;
	expect(await takenOver(page)).toBe('1');
});

// Trevor, 2026-12-26: "Could we add a setting for update order. So players can choose update
// before or after open?" He picked it on About, by Check for updates.
test('a device set to install after opening opens at once, with the update behind', async ({
	page,
	context
}) => {
	await fakeUpdates(page, { found: true });
	await page.goto('/about');
	await screenOf(page).getByRole('button', { name: 'Open now, update later' }).tap();
	await page.getByText('After opening', { exact: true }).tap();
	await expect(page.getByRole('radio', { name: 'After opening' })).toBeChecked();

	// A new tab is a new opening.
	const again = await context.newPage();
	await fakeUpdates(again, { found: true });
	await again.goto('/about');
	await expect(again.getByRole('radio', { name: 'After opening' })).toBeChecked();
	await progress(again, 1_100_000, 1_800_000);
	await expect(screenOf(again)).toHaveCount(0);
	await sw(again, 'swInstalled');
	await expect(again.getByTestId('update-banner')).toBeVisible();
	expect(await takenOver(again)).toBeNull();
});

// Trevor, 2026-12-26: "it opened to the real app for a split second before loading to the
// updater. Should go straight to the updater".
test('a fresh open is covered until the app has heard, then shows the update', async ({ page }) => {
	await fakeUpdates(page, { holds: true });
	await page.goto('/');
	const screen = screenOf(page);
	await expect(screen).toHaveAttribute('data-checking', '');
	await expect(screen.getByText('Checking…')).toBeVisible();
	await expect(screen.getByRole('button')).toBeHidden();

	await answer(page, true);
	await expect(screen).not.toHaveAttribute('data-checking');
	await progress(page, 1_100_000, 1_800_000);
	await expect(screen.getByRole('button', { name: 'Open now, update later' })).toBeVisible();
});

test('a fresh open with nothing new gives way to the app @data-check', async ({ page }) => {
	await fakeUpdates(page, { holds: true });
	await page.goto('/');
	await expect(screenOf(page)).toHaveAttribute('data-checking', '');
	await answer(page, false);
	await expect(screenOf(page)).toHaveCount(0);
	await expect(menuButton(page)).toBeVisible();
});

test('a slow answer opens the app, and a build found later never covers it @data-check', async ({
	page
}) => {
	await page.clock.install();
	await fakeUpdates(page, { holds: true });
	await page.goto('/');
	await expect(screenOf(page)).toHaveAttribute('data-checking', '');
	await page.clock.runFor(3_500);
	await expect(screenOf(page)).toHaveCount(0);
	await answer(page, true);
	await sw(page, 'swInstalled');
	await expect(page.getByTestId('update-banner')).toBeVisible();
	await expect(screenOf(page)).toHaveCount(0);
});
