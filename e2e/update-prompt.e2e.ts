import { expect, test, type Page } from '@playwright/test';
import { SAVED_GAME_VERSION } from '../src/lib/core/engine/saved-game-version.ts';
import { LAUNCHED_KEY } from '../src/lib/features/about/launched.ts';
import { toBoard, chooseScript } from './new-game.ts';
import { fakeUpdates, type FakeWindow } from './fake-updates.ts';
import { openSettingsDialog, goTo } from './shell.ts';

// These tests need the app's service worker, which the config blocks for every other test.
test.use({ serviceWorkers: 'allow' });

// Trevor (2026-10-16): the update prompt opens a list of what changed since the running build.

/** A commit the faked waiting build adds on top of the running one. */
const NEWER = { sha: 'd'.repeat(40), subject: 'A newer change' };

// The faked waiting build is newer than the running one, so the card offers it. A test that
// fakes other notes routes them itself, which Playwright tries first.
test.beforeEach(async ({ page, request }) => {
	const running = await (await request.get('/build-notes.json')).json();
	await page.route('**/build-notes.json', (route) =>
		route.fulfill({ json: { commit: NEWER.sha, commits: [NEWER, ...running.commits] } })
	);
	// The app is already open here: updates as it opens are launch-update.e2e.ts.
	await page.addInitScript((key) => sessionStorage.setItem(key, '1'), LAUNCHED_KEY);
});

/** Pretends a newer build is installed and waiting, as the service worker would report it. */
async function fakeWaitingUpdate(page: Page) {
	await page.addInitScript(() => {
		const worker = { postMessage() {}, addEventListener() {} };
		const registration = {
			waiting: worker,
			active: worker,
			addEventListener() {},
			update: () => Promise.resolve()
		};
		Object.defineProperty(navigator, 'serviceWorker', {
			value: {
				controller: worker,
				ready: Promise.resolve(registration),
				register: () => Promise.resolve(registration),
				addEventListener() {},
				removeEventListener() {}
			}
		});
	});
}

test('the update prompt lists the commits since the running build', async ({ page, request }) => {
	// The running build's own notes; the "new" build adds two commits on top.
	const running = await (await request.get('/build-notes.json')).json();
	const newer = [
		{ sha: 'b'.repeat(40), subject: 'Second new change' },
		{ sha: 'a'.repeat(40), subject: 'First new change' }
	];
	await page.route('**/build-notes.json', (route) =>
		route.fulfill({
			json: { commit: newer[0].sha, commits: [...newer, ...running.commits] }
		})
	);
	await fakeWaitingUpdate(page);
	await page.goto('/');

	const prompt = page.getByTestId('update-banner');
	const toggle = prompt.getByRole('button', { name: 'What changed' });
	await expect(toggle).toBeEnabled();
	await expect(toggle.getByTestId('section-count')).toHaveText('2');
	await expect(toggle).toHaveAttribute('aria-expanded', 'false');
	await expect(prompt.getByText('First new change')).toBeHidden();

	await toggle.tap();
	await expect(toggle).toHaveAttribute('aria-expanded', 'true');
	await expect(prompt.getByRole('listitem')).toHaveText([
		/^Second new change\s+bbbbbbb$/,
		/^First new change\s+aaaaaaa$/
	]);
	expect(await prompt.getByRole('link', { name: /aaaaaaa$/ }).getAttribute('href')).toMatch(
		/\/commit\/a{40}$/
	);
	// The card grows upward from its corner; Update stays reachable on screen.
	const after = await prompt.getByRole('button', { name: 'Update' }).boundingBox();
	expect(after!.y + after!.height).toBeLessThanOrEqual(page.viewportSize()!.height);

	await toggle.tap();
	await expect(prompt.getByText('First new change')).toBeHidden();
});

// Trevor (2027-01-02) thought an update was cut off at a number of changes. The list was, for a
// device some 200 behind: GitHub gives 250 commits at most.
test('a device far behind is told of every change @data-check', async ({ page, request }) => {
	const running = await (await request.get('/build-notes.json')).json();
	const newer = Array.from({ length: 300 }, (_, i) => ({
		sha: i.toString(16).padStart(40, '0'),
		subject: `Change ${300 - i}`
	}));
	// The notes stop long before the running build; the history reaches it.
	await page.route('**/build-notes.json', (route) =>
		route.fulfill({ json: { commit: newer[0].sha, commits: newer.slice(0, 100) } })
	);
	await page.route('**/change-history.json', (route) =>
		route.fulfill({
			json: {
				complete: true,
				changes: [...newer, { sha: running.commit, subject: 'Running' }].map((change) => ({
					...change,
					date: '2027-01-02'
				}))
			}
		})
	);
	await fakeWaitingUpdate(page);
	await page.goto('/');
	const prompt = page.getByTestId('update-banner');
	const toggle = prompt.getByRole('button', { name: 'What changed' });
	await expect(toggle.getByTestId('section-count')).toHaveText('300');
	await toggle.tap();
	await expect(prompt.getByRole('listitem')).toHaveCount(300);
	await expect(prompt.getByText('Older changes aren’t listed.')).toHaveCount(0);
});

// Trevor (2026-11-06): "What changed" sat on a dark band, the page's backdrop that a pinned
// section header is filled with. A header is only filled while it is stuck over rows.
test("the update card's What changed header shows the card behind it", async ({ page }) => {
	await fakeWaitingUpdate(page);
	await page.goto('/');
	const prompt = page.getByTestId('update-banner');
	const head = prompt.locator('.collapsible > .head');
	await expect(prompt.getByRole('button', { name: 'What changed' })).toBeEnabled();
	for (const open of [false, true]) {
		if (open) await prompt.getByRole('button', { name: 'What changed' }).tap();
		await expect(head).not.toHaveAttribute('data-stuck');
		expect(await head.evaluate((el) => getComputedStyle(el).backgroundImage)).toBe('none');
		expect(await head.evaluate((el) => getComputedStyle(el).backgroundColor)).toBe(
			'rgba(0, 0, 0, 0)'
		);
	}
});

// Trevor (2026-10-28): an update "had 0 changes". It was the running build deployed again, or an
// older one deployed after it; that is no update, so nothing offers it.
test('a waiting build that is the running one again is not offered', async ({ page, request }) => {
	const running = await (await request.get('/build-notes.json')).json();
	await page.route('**/build-notes.json', (route) => route.fulfill({ json: running }));
	await fakeServiceWorker(page, true);
	await page.goto('/about');
	const main = page.getByRole('main');
	await main.getByRole('button', { name: 'Check for updates' }).tap();
	await expect(main.getByTestId('update-check-result')).toHaveText(/ · Up to date$/);
	await expect(main.getByTestId('update-refresh')).toHaveCount(0);
	await expect(page.getByTestId('update-banner')).toHaveCount(0);
});

test('a waiting build older than the running one is not offered', async ({ page }) => {
	// GitHub's compare answers "behind" when the waiting build is older than the running one.
	await page.route('**/build-notes.json', (route) =>
		route.fulfill({ json: { commit: 'e'.repeat(40), commits: [] } })
	);
	await page.route('https://api.github.com/**', (route) =>
		route.fulfill({ json: { status: 'behind', total_commits: 0, commits: [] } })
	);
	await fakeServiceWorker(page, true);
	await page.goto('/about');
	const main = page.getByRole('main');
	await main.getByRole('button', { name: 'Check for updates' }).tap();
	await expect(main.getByTestId('update-check-result')).toHaveText(/ · Up to date$/);
	await expect(main.getByTestId('update-refresh')).toHaveCount(0);
	await expect(page.getByTestId('update-banner')).toHaveCount(0);
});

test('with no notes to fetch, What changed stays disabled', async ({ page }) => {
	await page.route('**/build-notes.json', (route) => route.abort());
	await fakeWaitingUpdate(page);
	await page.goto('/');
	const prompt = page.getByTestId('update-banner');
	await expect(prompt.getByRole('button', { name: 'Update' })).toBeVisible();
	await expect(prompt.getByRole('button', { name: 'What changed' })).toBeDisabled();
});

test('a tab left behind by Update in another tab offers to reload', async ({ page }) => {
	// The new build activates for every tab; this one never asked, so it is still on the old build.
	await page.addInitScript(() => {
		const worker = { postMessage() {}, addEventListener() {} };
		const listeners: Array<() => void> = [];
		const registration = {
			waiting: null,
			active: worker,
			addEventListener() {},
			update: () => Promise.resolve()
		};
		Object.defineProperty(navigator, 'serviceWorker', {
			value: {
				controller: worker,
				ready: Promise.resolve(registration),
				register: () => Promise.resolve(registration),
				addEventListener: (type: string, listener: () => void) => {
					if (type === 'controllerchange') listeners.push(listener);
				},
				removeEventListener() {}
			}
		});
		(window as unknown as { controllerListeners: Array<() => void> }).controllerListeners =
			listeners;
	});
	type Fake = { controllerListeners: Array<() => void> };
	await page.goto('/');
	const prompt = page.getByTestId('update-banner');
	await expect
		.poll(() => page.evaluate(() => (window as unknown as Fake).controllerListeners.length))
		.toBe(1);
	await expect(prompt).toBeHidden();

	await page.evaluate(() =>
		(window as unknown as Fake).controllerListeners.forEach((listener) => listener())
	);
	await expect(prompt).toBeVisible();

	const reloaded = page.waitForEvent('load');
	await prompt.getByRole('button', { name: 'Update' }).tap();
	await reloaded;
	await expect(prompt).toBeHidden();
});

// Trevor (2026-10-18): About can check for a new build now; the result shows in place.
/** A service worker with nothing waiting, or with a build waiting when `waiting` is set. */
async function fakeServiceWorker(page: Page, waiting: boolean) {
	await page.addInitScript((waiting) => {
		const worker = { state: 'installed', postMessage() {}, addEventListener() {} };
		const registration = {
			waiting: waiting ? worker : null,
			installing: null,
			active: worker,
			addEventListener() {},
			update: () => Promise.resolve()
		};
		Object.defineProperty(navigator, 'serviceWorker', {
			value: {
				controller: worker,
				ready: Promise.resolve(registration),
				register: () => Promise.resolve(registration),
				getRegistration: () => Promise.resolve(registration),
				addEventListener() {},
				removeEventListener() {}
			}
		});
	}, waiting);
}

/** The About page, opened from the menu (its own page since 2026-10-23). */
async function openAbout(page: Page) {
	await goTo(page, 'App', 'About');
	await expect(page.getByRole('heading', { name: 'About', level: 1 })).toBeVisible();
	return page.getByRole('main');
}

test('Check for updates in About says Up to date in place', async ({ page }) => {
	await fakeServiceWorker(page, false);
	await page.goto('/');
	const dialog = await openAbout(page);
	const result = dialog.getByTestId('update-check-result');
	const button = dialog.getByRole('button', { name: 'Check for updates' });
	// Down the page on a phone, so the tap itself scrolls nothing.
	await button.scrollIntoViewIfNeeded();
	const before = await button.boundingBox();
	await button.tap();
	// When it checked and what it found, on the line kept for it (Trevor, 2026-10-18).
	await expect(result).toHaveText(/^Checked \d{1,2}:\d{2}.* · Up to date$/);
	// Once the pressed key is back up.
	await expect.poll(() => button.boundingBox()).toEqual(before);
	await page.reload();
	await openAbout(page);
	await expect(result).toHaveText(/^Checked \d{1,2}:\d{2}/);
	await expect(page.getByTestId('update-banner')).toHaveCount(0);
});

test('About still offers the update after Later', async ({ page }) => {
	await fakeServiceWorker(page, true);
	await page.goto('/about');
	const banner = page.getByTestId('update-banner');
	await banner.getByRole('button', { name: 'Later' }).tap();
	await expect(banner).toHaveCount(0);
	const dialog = page.getByRole('main');
	await expect(dialog.getByTestId('update-refresh')).toHaveText('Update now');
	await expect(dialog.getByRole('button', { name: 'Check for updates' })).toHaveCount(0);
});

test('a check that finds a build shows its download, then Update ready', async ({ page }) => {
	// Trevor (2026-10-18): "don't just say checking, give status of download".
	await page.addInitScript(() => {
		const listeners: ((event: MessageEvent) => void)[] = [];
		const stateListeners: (() => void)[] = [];
		const active = { state: 'activated', postMessage() {}, addEventListener() {} };
		const next = {
			state: 'installing',
			postMessage() {},
			addEventListener: (_: string, listener: () => void) => stateListeners.push(listener),
			removeEventListener() {}
		};
		const registration = {
			waiting: null as unknown,
			installing: null as unknown,
			active,
			addEventListener() {},
			update: () => {
				registration.installing = next;
				return Promise.resolve();
			}
		};
		Object.defineProperty(navigator, 'serviceWorker', {
			value: {
				controller: active,
				ready: Promise.resolve(registration),
				register: () => Promise.resolve(registration),
				getRegistration: () => Promise.resolve(registration),
				startMessages() {},
				addEventListener: (type: string, listener: (event: MessageEvent) => void) => {
					if (type === 'message') listeners.push(listener);
				},
				removeEventListener() {}
			}
		});
		// The test drives the new worker: progress messages, then installed.
		Object.assign(window, {
			swProgress: (done: number, total: number, bytes?: number, totalBytes?: number) =>
				listeners.forEach((listener) =>
					listener(
						new MessageEvent('message', {
							data: { type: 'PRECACHE_PROGRESS', done, total, bytes, totalBytes }
						})
					)
				),
			swInstalled: () => {
				next.state = 'installed';
				registration.installing = null;
				registration.waiting = next;
				stateListeners.forEach((listener) => listener());
			}
		});
	});
	await page.goto('/');
	const dialog = await openAbout(page);
	const result = dialog.getByTestId('update-check-result');
	const button = dialog.getByRole('button', { name: 'Check for updates' });
	await button.tap();
	await expect(result).toHaveText('Downloading update…');
	await expect(button).toBeDisabled();
	const box = await result.boundingBox();
	await page.evaluate(() =>
		(window as unknown as { swProgress: (d: number, t: number) => void }).swProgress(2, 5)
	);
	await expect(result).toHaveText('Downloading update… 40%');
	// In place, on its own line: nothing moves.
	expect((await result.boundingBox())!.y).toBeCloseTo(box!.y, 0);
	// With the build's sizes, the sizes too (Trevor, 2026-10-18: "show size of update as well").
	await page.evaluate(() =>
		(
			window as unknown as { swProgress: (d: number, t: number, b: number, tb: number) => void }
		).swProgress(3, 5, 2_400_000, 6_100_000)
	);
	await expect(result).toHaveText('Downloading update… 2.4 MB of 6.1 MB · 39%');
	expect((await result.boundingBox())!.y).toBeCloseTo(box!.y, 0);
	await page.evaluate(() => (window as unknown as { swInstalled: () => void }).swInstalled());
	await expect(result).toHaveText(/ · Update ready$/);
	await expect(page.getByTestId('update-banner')).toBeVisible();
});

// Trevor (2026-10-19): "If update is already downloading, show this in about instead of
// requiring user to press the check icon".
test('About shows a download the app started by itself, without a check', async ({ page }) => {
	await page.addInitScript(() => {
		const listeners: ((event: MessageEvent) => void)[] = [];
		const stateListeners: (() => void)[] = [];
		const active = { state: 'activated', postMessage() {}, addEventListener() {} };
		// The browser's own update check found a build and is storing it as the page opens.
		const next = {
			state: 'installing',
			postMessage() {},
			addEventListener: (_: string, listener: () => void) => stateListeners.push(listener),
			removeEventListener() {}
		};
		const registration = {
			waiting: null as unknown,
			installing: next as unknown,
			active,
			addEventListener() {},
			update: () => Promise.resolve()
		};
		Object.defineProperty(navigator, 'serviceWorker', {
			value: {
				controller: active,
				ready: Promise.resolve(registration),
				register: () => Promise.resolve(registration),
				getRegistration: () => Promise.resolve(registration),
				startMessages() {},
				addEventListener: (type: string, listener: (event: MessageEvent) => void) => {
					if (type === 'message') listeners.push(listener);
				},
				removeEventListener() {}
			}
		});
		Object.assign(window, {
			swProgress: (done: number, total: number, bytes: number, totalBytes: number) =>
				listeners.forEach((listener) =>
					listener(
						new MessageEvent('message', {
							data: { type: 'PRECACHE_PROGRESS', done, total, bytes, totalBytes }
						})
					)
				),
			swInstalled: () => {
				next.state = 'installed';
				registration.installing = null;
				registration.waiting = next;
				stateListeners.forEach((listener) => listener());
			}
		});
	});
	await page.goto('/');
	const dialog = await openAbout(page);
	const result = dialog.getByTestId('update-check-result');
	await expect(result).toHaveText('Downloading update…');
	await expect(dialog.getByRole('button', { name: 'Check for updates' })).toBeDisabled();
	await page.evaluate(() =>
		(
			window as unknown as { swProgress: (d: number, t: number, b: number, tb: number) => void }
		).swProgress(3, 5, 2_400_000, 6_100_000)
	);
	await expect(result).toHaveText('Downloading update… 2.4 MB of 6.1 MB · 39%');
	await page.evaluate(() => (window as unknown as { swInstalled: () => void }).swInstalled());
	await expect(result).toHaveText(/ · Update ready$/);
	await expect(dialog.getByTestId('update-refresh')).toBeVisible();
});

// Trevor (2026-10-19): "once update has been loaded from about, also add a refresh button there".
test('About offers Update once a build is ready, and it moves onto the new build', async ({
	page
}) => {
	await page.addInitScript(() => {
		const seen: unknown[] = [];
		const listeners: Array<() => void> = [];
		const active = { state: 'activated', postMessage() {}, addEventListener() {} };
		const waiting = {
			state: 'installed',
			postMessage: (message: unknown) => {
				seen.push(message);
				// The new build takes over, as the real worker does after SKIP_WAITING.
				registration.waiting = null;
				listeners.splice(0).forEach((listener) => listener());
			},
			addEventListener() {}
		};
		const registration = {
			waiting: null as unknown,
			installing: null,
			active,
			addEventListener() {},
			update: () => {
				// Only the first page load finds the build; the reload runs it.
				if (!sessionStorage.getItem('refreshed')) registration.waiting = waiting;
				return Promise.resolve();
			}
		};
		Object.defineProperty(navigator, 'serviceWorker', {
			value: {
				controller: active,
				ready: Promise.resolve(registration),
				register: () => Promise.resolve(registration),
				getRegistration: () => Promise.resolve(registration),
				addEventListener: (type: string, listener: () => void) => {
					if (type === 'controllerchange') listeners.push(listener);
				},
				removeEventListener() {}
			}
		});
		(window as unknown as { seen: unknown[] }).seen = seen;
	});
	await page.goto('/');
	const dialog = await openAbout(page);
	const refresh = dialog.getByTestId('update-refresh');
	const check = dialog.getByRole('button', { name: 'Check for updates' });
	await expect(refresh).toHaveCount(0);
	await check.scrollIntoViewIfNeeded();
	const before = await check.boundingBox();

	await check.tap();
	await expect(dialog.getByTestId('update-check-result')).toHaveText(/ · Update ready$/);
	await expect(refresh).toBeVisible();
	// It takes the check's place at its size, as in the menu, so nothing moves.
	await expect(check).toHaveCount(0);
	await expect.poll(() => refresh.boundingBox()).toEqual(before);
	expect((await refresh.boundingBox())!.height).toBeGreaterThanOrEqual(44);
	// Trevor (2026-10-25): on a phone it ran off the screen. It stays inside the page's width.
	const box = (await refresh.boundingBox())!;
	expect(box.x + box.width).toBeLessThanOrEqual(page.viewportSize()!.width);
	expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(
		page.viewportSize()!.width
	);

	await page.evaluate(() => sessionStorage.setItem('refreshed', '1'));
	const reloaded = page.waitForEvent('load');
	await refresh.tap();
	await reloaded;
	await expect(page.getByTestId('update-banner')).toHaveCount(0);
});

test('About offers Update when the update card already found a build', async ({ page }) => {
	await fakeServiceWorker(page, true);
	await page.goto('/about');
	await expect(page.getByTestId('update-banner')).toBeVisible();
	const dialog = page.getByRole('main');
	await expect(dialog.getByTestId('update-refresh')).toHaveText('Update now');
});

// Trevor (2026-10-19): "we should also proffer the changes there [About], just as we do on the
// main screen. so you don't have to back out to see the changes."
test('About shows what a ready build changed, in a dialog', async ({ page, request }) => {
	const running = await (await request.get('/build-notes.json')).json();
	const newer = [{ sha: 'c'.repeat(40), subject: 'A change worth seeing' }];
	await page.route('**/build-notes.json', (route) =>
		route.fulfill({ json: { commit: newer[0].sha, commits: [...newer, ...running.commits] } })
	);
	await fakeServiceWorker(page, true);
	await page.goto('/about');
	const settings = page.getByRole('main');
	const whatChanged = settings.getByRole('button', { name: 'Changelog', exact: true });
	expect((await whatChanged.boundingBox())!.height).toBeGreaterThanOrEqual(44);
	await whatChanged.tap();
	const dialog = page.getByRole('dialog', { name: 'What changed' });
	await expect(dialog.getByRole('listitem')).toHaveText([/^A change worth seeing\s+ccccccc$/]);
});

// Trevor (2026-10-27): phones ran builds hours old, so a downloaded build takes over by itself
// where that interrupts nothing; the update card stays for a game on screen.
/**
 * A build waiting to take over, which does when told to, as the real worker does. With
 * `savedGame`, it answers what it is (waiting-build.ts) with that saved-game format.
 */
async function fakeTakeOver(page: Page, savedGame?: number) {
	await page.addInitScript((savedGame) => {
		const seen: unknown[] = [];
		const listeners: Array<() => void> = [];
		const active = { state: 'activated', postMessage() {}, addEventListener() {} };
		const waiting = {
			state: 'installed',
			postMessage: (message: { type?: string }, ports?: MessagePort[]) => {
				if (message?.type === 'BUILD_INFO') {
					if (savedGame !== undefined) ports?.[0]?.postMessage({ savedGame, notes: null });
					return;
				}
				seen.push(message);
				sessionStorage.setItem('taken-over', '1');
				registration.waiting = null;
				listeners.splice(0).forEach((listener) => listener());
			},
			addEventListener() {}
		};
		const registration = {
			// Once taken over, the page runs the new build: nothing waits any more.
			waiting: sessionStorage.getItem('taken-over') ? null : (waiting as unknown),
			installing: null,
			active,
			addEventListener() {},
			update: () => Promise.resolve()
		};
		Object.defineProperty(navigator, 'serviceWorker', {
			value: {
				controller: active,
				ready: Promise.resolve(registration),
				register: () => Promise.resolve(registration),
				getRegistration: () => Promise.resolve(registration),
				addEventListener: (type: string, listener: () => void) => {
					if (type === 'controllerchange') listeners.push(listener);
				},
				removeEventListener() {}
			}
		});
		(window as unknown as { seen: unknown[] }).seen = seen;
	}, savedGame);
}

type Seen = { seen: unknown[]; samePage?: boolean };

test('outside a game, a waiting build takes over on the way to the next page', async ({ page }) => {
	await fakeTakeOver(page);
	await page.goto('/');
	await expect(page.getByTestId('update-banner')).toBeVisible();
	await page.evaluate(() => ((window as unknown as Seen).samePage = true));

	const loaded = page.waitForEvent('load');
	await goTo(page, 'App', 'About');
	await loaded;
	await expect(page).toHaveURL(/\/about$/);
	await expect(page.getByRole('heading', { name: 'About', level: 1 })).toBeVisible();
	// A new page, on the new build: nothing waits and no card shows.
	expect(await page.evaluate(() => (window as unknown as Seen).samePage)).toBeUndefined();
	await expect(page.getByTestId('update-banner')).toHaveCount(0);
});

test('a waiting build takes over after the app spends a while in the background', async ({
	page
}) => {
	await page.clock.install();
	await fakeTakeOver(page);
	await page.goto('/');
	await expect(page.getByTestId('update-banner')).toBeVisible();

	const hide = (state: 'hidden' | 'visible') =>
		page.evaluate((state) => {
			Object.defineProperty(document, 'visibilityState', { value: state, configurable: true });
			document.dispatchEvent(new Event('visibilitychange'));
		}, state);
	// A short trip away changes nothing.
	await hide('hidden');
	await page.clock.runFor(5_000);
	await hide('visible');
	expect(await page.evaluate(() => (window as unknown as Seen).seen)).toEqual([]);

	await hide('hidden');
	const loaded = page.waitForEvent('load');
	await page.clock.runFor(31_000);
	await loaded;
	await expect(page.getByTestId('update-banner')).toHaveCount(0);
});

test('a Settings file gone from the running build reloads the page instead of failing', async ({
	page
}) => {
	// The 2026-10-27 cog that did nothing: this build's Settings files are gone from the server.
	let gone = true;
	await page.route('**/_app/immutable/assets/SettingsModal.*.css', (route) =>
		gone ? route.abort() : route.continue()
	);
	let loads = 0;
	// The reload loads the newest build, whose files are all there.
	page.on('load', () => {
		if (++loads > 1) gone = false;
	});
	await page.goto('/');
	await expect.poll(() => loads).toBe(2);
	const dialog = await openSettingsDialog(page);
	await expect(dialog).toBeVisible();
});

/** A game on its board, opened before any update waits. */
async function gameOnBoard(page: Page) {
	await page.goto('/new-game');
	await chooseScript(page, 'First Round');
	await page.getByRole('button', { name: 'Create game' }).tap();
	await toBoard(page);
}

/** The app goes to the background (`hidden`) or comes back. */
async function setVisibility(page: Page, state: 'hidden' | 'visible') {
	await page.evaluate((state) => {
		Object.defineProperty(document, 'visibilityState', { value: state, configurable: true });
		document.dispatchEvent(new Event('visibilitychange'));
	}, state);
}

// Saved games are never migrated (Trevor, 2026-11-10): a build that reads another format can't
// reopen the game on screen, so it never takes a game over by itself, and Update asks first.
test('a waiting build that cannot open the game in progress never takes it over unasked', async ({
	page
}) => {
	// Makes a game and then loads the whole app twice: about 20 s beside other tests, and more than
	// the 30 s limit on a slow runner (2027-01-01).
	test.slow();
	await page.clock.install();
	await gameOnBoard(page);
	await fakeTakeOver(page, SAVED_GAME_VERSION + 1);
	await page.reload();
	const card = page.getByTestId('update-banner');
	await expect(card.getByText("This update can't open the game in progress.")).toBeVisible({
		timeout: 20_000
	});

	await setVisibility(page, 'hidden');
	await page.clock.runFor(90_000);
	await setVisibility(page, 'visible');
	expect(await page.evaluate(() => (window as unknown as Seen).seen)).toEqual([]);

	await card.getByRole('button', { name: 'Update' }).tap();
	const ask = page.getByRole('alertdialog', { name: 'Update now?' });
	await expect(ask).toBeVisible();
	await ask.getByRole('button', { name: 'Cancel' }).tap();
	await expect(ask).toBeHidden();
	expect(await page.evaluate(() => (window as unknown as Seen).seen)).toEqual([]);

	await card.getByRole('button', { name: 'Update' }).tap();
	const loaded = page.waitForEvent('load');
	await ask.getByRole('button', { name: 'Confirm' }).tap();
	await loaded;
	expect(await page.evaluate(() => sessionStorage.getItem('taken-over'))).toBe('1');
});

test('a waiting build that opens the same games still takes a board over from the background', async ({
	page
}) => {
	// Loads the whole app twice, as the test above: on a slow runner the second load was still
	// fetching its files when the 10 s and the 30 s ran out (2027-01-02).
	test.slow();
	await page.clock.install();
	await gameOnBoard(page);
	await fakeTakeOver(page, SAVED_GAME_VERSION);
	await page.reload();
	const card = page.getByTestId('update-banner');
	await expect(card.getByText('Your game is saved and will reopen.')).toBeVisible({
		timeout: 20_000
	});

	await setVisibility(page, 'hidden');
	const loaded = page.waitForEvent('load');
	await page.clock.runFor(31_000);
	await loaded;
	expect(await page.evaluate(() => sessionStorage.getItem('taken-over'))).toBe('1');
});

// Trevor (2026-12-28): "pressing back from a group page reopens the app in a new page". The new
// build taken on the way to a page had split the history there, so Back loaded the app again.
test('Back after a page that took a new build stays in the app @data-check', async ({ page }) => {
	await fakeUpdates(page);
	let loads = 0;
	page.on('load', () => loads++);
	await page.goto('/');
	await goTo(page, 'Help', 'FAQ');
	await expect(page).toHaveURL(/\/faq$/);
	expect(loads).toBe(1);
	await page.evaluate(() => {
		const { swFound, swInstalled } = window as unknown as FakeWindow;
		swFound();
		swInstalled();
	});
	await expect(page.getByTestId('update-banner')).toBeVisible();
	await goTo(page, 'Create', 'Character Analyzer');
	await expect(page).toHaveURL(/\/character-analyzer$/);
	await expect.poll(() => loads).toBe(2);
	await expect(page.getByRole('heading', { name: 'Character Analyzer', level: 1 })).toBeVisible();

	await page.goBack();
	await expect(page).toHaveURL(/\/faq$/);
	await expect(page.getByRole('heading', { name: 'FAQ', level: 1 })).toBeVisible();
	await page.goBack();
	await expect(page).toHaveURL(/\/$/);
	expect(loads).toBe(2);
});
