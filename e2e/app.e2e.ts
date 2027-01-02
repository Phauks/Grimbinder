import { expect, test } from '@playwright/test';
import { toBoard, chooseScript } from './new-game.ts';
import packageJson from '../package.json' with { type: 'json' };
import { shownVersion } from '../build-info.ts';
import { APP_NAME, REPOSITORY_URL } from '../src/lib/core/brand.ts';
import { menuButton, openSettingsDialog, theMenu, menuAt, goTo, noNews } from './shell.ts';

test('home page renders on a touch device', async ({ page }) => {
	await page.goto('/');
	await expect(page.getByRole('heading', { level: 1 })).toHaveText(APP_NAME);
	expect(await page.evaluate(() => navigator.maxTouchPoints)).toBeGreaterThan(0);
});

// iOS 26 and later blur the top of an installed web app unless WebKit's hit test at the top
// edge finds a fixed, full-width, opaque element; it reports a ::before as its parent, so the
// status bar's strip must be a real element (blurry app name on an iPad, 2026-11-13). Chromium
// has no status bar inset, so the strip is zero high here; this checks its shape only.
test('the status bar strip is a real fixed, full-width, opaque element', async ({ page }) => {
	await page.goto('/');
	const strip = page.locator('.status-edge');
	await expect(strip).toHaveCount(1);
	const shape = await strip.evaluate((element) => {
		const style = getComputedStyle(element);
		const probe = document.createElement('canvas').getContext('2d')!;
		probe.fillStyle = style.backgroundColor;
		probe.fillRect(0, 0, 1, 1);
		return {
			position: style.position,
			top: element.getBoundingClientRect().top,
			width: element.getBoundingClientRect().width,
			alpha: probe.getImageData(0, 0, 1, 1).data[3]
		};
	});
	expect(shape).toEqual({
		position: 'fixed',
		top: 0,
		width: await page.evaluate(() => document.documentElement.clientWidth),
		alpha: 255
	});
});

test('deep links fall back to the app with HTTP 200', async ({ request }) => {
	const response = await request.get('/sheet/first-round/barkeep');
	expect(response.status()).toBe(200);
	expect(await response.text()).toContain('<html');
});

test('the Worker answers its health check and rejects bad room codes', async ({ request }) => {
	expect(await (await request.get('/api/health')).json()).toEqual({ ok: true });
	expect((await request.get('/api/room/ABCD0')).status()).toBe(400);
	expect((await request.get('/api/nope')).status()).toBe(404);
});

/** The menu: the sidebar where it shows, else the drawer, opened. */
// No footer (2026-10-23): its pages, Submit feedback and the build line moved to the end of the
// menu, the build line just above the CCC logo (Trevor's pick: the menu's bottom). They are
// Help, App and Legal now (Trevor, 2026-12-26: App was getting long).
test('the menu holds Help, App with the build line, and Legal; there is no footer', async ({
	page
}) => {
	await noNews(page);
	await page.goto('/');
	await expect(page.getByRole('contentinfo')).toHaveCount(0);
	const places = {
		// Status opens its own site, with a new-tab mark.
		Help: ['Features', 'FAQ', 'Status', 'Diagnostics'],
		Legal: ['Privacy', 'Terms', 'Age Requirements', 'Security and Rules'],
		// No News or Roadmap while they are empty.
		App: ['About', 'Contribute', 'Downloads', 'Extensions', 'Developer API', 'Changelog', 'Credits']
	} as const;
	let menu;
	for (const [section, names] of Object.entries(places)) {
		menu = await menuAt(page, section as keyof typeof places);
		await expect(
			menu.getByRole('list', { name: section, exact: true }).getByRole('link')
		).toHaveText([...names]);
	}
	menu = menu!;
	const build = menu.getByTestId('build-info');
	await expect(build).toContainText(`v${shownVersion(packageJson.version)} · `);
	await expect(build).toContainText(/ · [0-9a-f]{7}/);
	const commit = build.getByRole('link', { name: /^[0-9a-f]{7}$/ });
	expect(await commit.getAttribute('href')).toMatch(/\/commit\/[0-9a-f]{40}$/);
	// No Community Created Content logo: the app is not a Last Orders product
	// (Trevor, 2026-12-17).
	await expect(menu.getByRole('img', { name: /Community Created Content/ })).toHaveCount(0);

	await menu.getByRole('button', { name: 'Submit feedback' }).tap();
	await expect(page.getByRole('dialog', { name: 'Feedback' })).toBeVisible();
});

// Trevor (2026-12-26): the chosen row turned bold, grew wider, and "Age requirements" wrapped.
test("choosing a place in the menu doesn't change the size of any name", async ({ page }) => {
	await page.goto('/about');
	const sections = ['Play', 'Workshop', 'Create', 'Social', 'You', 'Help', 'App', 'Legal'] as const;
	for (const section of sections) {
		const menu = await menuAt(page, section);
		// Each name's size as a place that isn't chosen, then as the chosen one.
		const changed = await menu
			.getByRole('listitem')
			.getByRole('link')
			.evaluateAll((links) =>
				links.flatMap((link) => {
					const name = link.querySelector('span')!;
					const size = () => `${name.offsetWidth} x ${name.offsetHeight}`;
					const was = link.getAttribute('aria-current');
					link.removeAttribute('aria-current');
					const plain = size();
					link.setAttribute('aria-current', 'page');
					const chosen = size();
					if (was) link.setAttribute('aria-current', was);
					else link.removeAttribute('aria-current');
					return plain === chosen ? [] : [`${name.textContent}: ${plain}, chosen ${chosen}`];
				})
			);
		expect(changed).toEqual([]);
		// The rail's own names, chosen and not.
		const tiles = await menu.getByRole('tab').evaluateAll((all) =>
			all.flatMap((tile) => {
				const name = tile.querySelector(':scope > span:nth-of-type(2)') as HTMLElement;
				const size = () => `${name.offsetWidth} x ${name.offsetHeight}`;
				const was = tile.hasAttribute('data-selected');
				tile.removeAttribute('data-selected');
				const plain = size();
				tile.setAttribute('data-selected', '');
				const chosen = size();
				tile.toggleAttribute('data-selected', was);
				return plain === chosen ? [] : [`${name.textContent}: ${plain}, chosen ${chosen}`];
			})
		);
		expect(tiles).toEqual([]);
	}
});

// At large text the four names along the bottom ran into each other (2026-12-26).
test("the menu's bottom row keeps each name in its button at the largest text", async ({
	page
}) => {
	await page.addInitScript(() =>
		localStorage.setItem('grim-games:preferences:v1', JSON.stringify({ textScale: 1.5 }))
	);
	await page.goto('/library');
	const menu = await theMenu(page);
	const spilling = await menu.locator('.actions > button').evaluateAll((buttons) =>
		buttons.flatMap((button) => {
			const name = button.children[1]!.getBoundingClientRect();
			const own = button.getBoundingClientRect();
			return name.left < own.left - 0.5 || name.right > own.right + 0.5
				? [button.textContent!.trim()]
				: [];
		})
	);
	expect(spilling).toEqual([]);
	await expect(menu.getByTestId('nav-action-settings')).toBeVisible();
});

// Trevor (2026-12-23): the Support page and its Ko-fi link are gone; an old link opens About.
test('an old link to the Support page opens About', async ({ page }) => {
	await page.goto('/support');
	await expect(page).toHaveURL(/\/about$/);
	await expect(page.getByRole('heading', { level: 1, name: 'About' })).toBeVisible();
});

test('an old link to the Game designer opens it', async ({ page }) => {
	await page.goto('/build-mode');
	await expect(page).toHaveURL(/\/game-designer$/);
	await expect(page.getByTestId('game-designer')).toBeVisible();
});

test.describe(() => {
	// This one needs the app's service worker, which the config blocks for every other test.
	test.use({ serviceWorkers: 'allow' });
	test('installs as a PWA and reopens offline', async ({ page, context }) => {
		// Storing the whole app offline takes 13 s on a CI runner, and took 28 s on a slow one.
		test.slow();
		const manifest = await (await page.request.get('/manifest.webmanifest')).json();
		expect(manifest.display).toBe('standalone');
		expect(manifest.icons.length).toBeGreaterThanOrEqual(2);

		await page.goto('/');
		await page.evaluate(() => navigator.serviceWorker.ready);
		await expect.poll(() => page.evaluate(() => !!navigator.serviceWorker.controller)).toBe(true);

		await context.setOffline(true);
		await page.goto('/sheet/first-round/barkeep');
		await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
		await context.setOffline(false);
	});
});

test('the menu links the changelog page, where a day of changes opens in a sheet', async ({
	page
}) => {
	await page.goto('/');
	await goTo(page, 'App', 'Changelog');
	await expect(page).toHaveURL(/\/changelog$/);
	await expect(page.getByRole('heading', { name: 'Changelog', level: 1 })).toBeVisible();
	await page.getByTestId('changelog-days').getByRole('button').first().tap();
	// A phone and an upright tablet have no room beside the days.
	const changes = page.getByRole('dialog').getByTestId('update-changes');
	// Each change opens its PR or commit on GitHub.
	await expect(changes.getByRole('link').first()).toHaveAttribute(
		'href',
		new RegExp(`^${REPOSITORY_URL.replaceAll('.', '\\.')}/`)
	);
	// A line between changes, none above the first.
	const rows = changes.getByRole('listitem');
	await expect(rows.first()).toHaveCSS('border-top-width', '0px');
	if ((await rows.count()) > 1) await expect(rows.nth(1)).not.toHaveCSS('border-top-width', '0px');
});

// The list is fetched when the page opens (2026-12-31), so it can fail to arrive.
test('the changelog says when its list could not be loaded @data-check', async ({ page }) => {
	await page.route('**/change-history.json', (route) => route.abort());
	await page.goto('/changelog');
	await expect(page.getByRole('main')).toContainText("Couldn't load the changes");
});

test('a wide window shows a day beside the days, and marks what the last update brought', async ({
	page
}) => {
	await page.setViewportSize({ width: 1440, height: 900 });
	await page.goto('/changelog');
	const days = page.getByTestId('changelog-days');
	const shown = page.getByTestId('changelog-changes');
	// A device that never updated has nothing marked.
	const since = days.getByRole('button', { name: /Since your last update/ });
	await days.getByRole('button').last().tap();
	const oldest = shown.getByRole('listitem').last();
	const sha = await oldest.getAttribute('data-sha');
	const title = (await oldest.getByRole('link').innerText()).split('\n')[0];
	await expect(since).toHaveCount(0);

	// As if the last update had come from the build of the oldest change.
	await page.evaluate(
		(current) => localStorage.setItem('grim-games:builds:v1', JSON.stringify({ current })),
		sha
	);
	await page.reload();
	await expect(since).toHaveAttribute('aria-pressed', 'true');
	await expect(shown.locator(`li[data-sha="${sha}"]`)).toHaveCount(0);
	const newestDay = days.getByRole('listitem').nth(1).getByRole('button');
	await expect(newestDay).toContainText('New');
	await newestDay.tap();
	await expect(shown.getByRole('listitem').first()).toContainText('New');

	// A search looks through every day.
	await page.getByRole('searchbox', { name: 'Search changes' }).fill(title);
	await expect(days.getByRole('button', { name: /All matches/ })).toBeVisible();
	await expect(shown.locator(`li[data-sha="${sha}"]`)).toBeVisible();
	await page.getByRole('searchbox', { name: 'Search changes' }).fill('nothing changed this way');
	await expect(days).toContainText('No matches');
});

test('the roadmap is empty for now and says so, with no row in the menu', async ({ page }) => {
	await page.goto('/roadmap');
	await expect(page.getByRole('heading', { name: 'Roadmap', level: 1 })).toBeVisible();
	const main = page.getByRole('main');
	// Trevor, 2026-11-06: the page and how it works stay, with no entries.
	await expect(main.getByTestId('roadmap-none')).toHaveText('No entries');
	await expect(main.getByTestId('roadmap-item')).toHaveCount(0);
	// Trevor, 2026-12-31: a page is in the menu once it has something.
	await goTo(page, 'App', 'Changelog');
	await expect(page.getByRole('link', { name: 'Roadmap', exact: true })).toHaveCount(0);
});

test('the menu links the privacy policy page', async ({ page }) => {
	await page.goto('/');
	await goTo(page, 'Legal', 'Privacy');
	await expect(page).toHaveURL(/\/privacy$/);
	await expect(page.getByRole('heading', { name: 'Privacy', level: 1 })).toBeVisible();
});

test('the menu links the FAQ, whose button opens a report', async ({ page }) => {
	await page.goto('/');
	await goTo(page, 'Help', 'FAQ');
	await expect(page).toHaveURL(/\/faq$/);
	await expect(page.getByRole('heading', { name: 'FAQ', level: 1 })).toBeVisible();
	const main = page.getByRole('main');
	await expect(main.getByText('Do I need an account?')).toBeVisible();
	// Answers name buttons by the app's own words for them.
	await expect(main).toContainText('then Hand over the game');
	await main.getByRole('button', { name: 'Submit feedback' }).tap();
	await expect(page.getByRole('dialog', { name: 'Feedback' })).toBeVisible();
});

test('the menu links the Terms, whose button opens a report to ask for a removal', async ({
	page
}) => {
	await page.goto('/');
	await goTo(page, 'Legal', 'Terms');
	await expect(page).toHaveURL(/\/terms$/);
	await expect(page.getByRole('heading', { name: 'Terms', level: 1 })).toBeVisible();
	await expect(page.getByRole('main')).toContainText('within 48 hours');
	await page.getByRole('button', { name: 'Report something' }).tap();
	const form = page.getByRole('dialog', { name: 'Report' });
	await expect(form.getByRole('combobox', { name: 'Kind' })).toHaveText(
		/Harmful or private content/
	);
	// Signed out, it needs a way to answer.
	await form.getByRole('textbox', { name: 'Title' }).fill('A picture of me');
	await form.getByRole('textbox', { name: 'Description' }).fill('In the public game Moon.');
	await expect(form.getByRole('button', { name: 'Confirm' })).toBeDisabled();
	await form.getByRole('textbox', { name: 'Contact' }).fill('me on Discord');
	// What is wrong decides how soon it has to be gone, so it is asked too.
	await expect(form.getByRole('button', { name: 'Confirm' })).toBeDisabled();
	await form.getByRole('combobox', { name: 'What is wrong' }).tap();
	await page.getByRole('option', { name: 'Intimate pictures without consent' }).tap();
	await expect(form.getByRole('button', { name: 'Confirm' })).toBeEnabled();
});

test('the menu links Security and rules, whose button opens a private security report', async ({
	page
}) => {
	await page.goto('/');
	await goTo(page, 'Legal', 'Security and Rules');
	await expect(page).toHaveURL(/\/security-and-rules$/);
	await expect(page.getByRole('heading', { name: 'Security and Rules', level: 1 })).toBeVisible();
	await page.getByRole('button', { name: 'Report a security problem' }).tap();
	const form = page.getByRole('dialog', { name: 'Report' });
	await expect(form.getByRole('combobox', { name: 'Kind' })).toHaveText(/Security problem/);
});

// Trevor (2026-12-17): no Last Orders branding, so no affiliation notice.
test('Credits and the privacy policy carry no affiliation notice', async ({ page }) => {
	for (const route of ['/privacy', '/credits']) {
		await page.goto(route);
		await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
		await expect(page.getByRole('main')).not.toContainText('Pandemonium Institute');
		await expect(page.getByRole('main').getByRole('link', { name: 'Last Orders' })).toHaveCount(0);
	}
});

// About is its own page in the menu, not a Settings section, since it holds no settings
// (2026-10-23). Diagnostics is its own page under App too (Trevor, 2026-12-26).
test('About and Diagnostics are pages in the menu, neither in Settings', async ({ page }) => {
	await page.goto('/');
	await goTo(page, 'App', 'About');
	await expect(page).toHaveURL(/\/about$/);
	await expect(page.getByRole('heading', { name: 'About', level: 1 })).toBeVisible();
	await expect(page.getByRole('main').getByTestId('diagnostics')).toHaveCount(0);

	// Settings no longer lists About.
	const settings = await openSettingsDialog(page);
	await expect(
		settings
			.getByRole('navigation', { name: 'Settings sections' })
			.getByRole('button', { name: 'About' })
	).toHaveCount(0);

	await page.goto('/');
	await goTo(page, 'Help', 'Diagnostics');
	await expect(page).toHaveURL(/\/diagnostics$/);
	await expect(page.getByRole('heading', { name: 'Diagnostics', level: 1 })).toBeVisible();
	await expect(page.getByRole('main').getByTestId('diagnostics')).toBeVisible();
});

// Turned on by the board's +layout.ts ({ chrome: 'game' }); the board's toolbar opens the
// app menu, and leaving asks first (src/lib/features/shell/shell.ts).
test('a game in progress hides the sidebar, so a stray tap cannot leave it', async ({ page }) => {
	await page.goto('/new-game');
	await chooseScript(page, 'First Round');
	await page.getByRole('button', { name: 'Create game' }).tap();
	await toBoard(page);
	await expect(page.locator('.app-body.bare')).toHaveCount(1);

	// Every step of setting a game up is the same: no sidebar at any width (Trevor, 2026-10-23),
	// and the menu button at the top left (Trevor, 2026-12-24: "A: Menu button on every step").
	const board = new URL(page.url()).pathname;
	for (const [step, title] of [
		['setup', 'Build the bag'],
		['draw', 'Draw'],
		['extras', 'Special rules']
	] as const) {
		await page.goto(`${board}/${step}`);
		await expect(page.getByRole('heading', { name: title, level: 1 })).toBeVisible();
		await expect(page.locator('.app-body.bare')).toHaveCount(1);
		// Asked again until the step itself is up in place of its loading screen.
		await expect
			.poll(async () => {
				const menu = await menuButton(page).boundingBox();
				return menu && [menu.x, menu.y];
			})
			.toEqual([8, 8]);
		await theMenu(page);
		await page.keyboard.press('Escape');
	}
});

// Join game's code form is an app page, with the sidebar (Trevor, 2026-10-24: "join game page
// appears to use different left sidebar"). The player view, on /play or a room's link, is a
// game's own screen like the Storyteller's board (Trevor, 2026-12-16: "as opposed to being it's
// own screen like when you play a real game"): no sidebar at any width, only the hamburger
// before its title, which opens the same drawer.
test('Join game keeps the sidebar; the player view is its own screen with the menu', async ({
	page
}) => {
	const sidebar = page.getByRole('navigation', { name: 'Menu', exact: true });
	for (const [path, current, gameScreen] of [
		['/join-game', 'Join game', false],
		['/join/123456', 'Join game', true],
		['/play', undefined, true]
	] as const) {
		await page.setViewportSize({ width: 1280, height: 800 });
		await page.goto(path);
		const title = page.getByRole('heading', { level: 1 });
		await expect(title).toBeVisible();
		await expect(sidebar).toBeVisible({ visible: !gameScreen });
		await expect(page.locator('.app-body.bare')).toHaveCount(gameScreen ? 1 : 0);
		// One hamburger: the sidebar's, or the one before the title on a game's screen.
		await expect(menuButton(page)).toHaveCount(1);
		if (gameScreen) {
			const [m, h] = [(await menuButton(page).boundingBox())!, (await title.boundingBox())!];
			expect(h.x).toBeGreaterThanOrEqual(m.x + m.width);
		} else if (current)
			await expect(sidebar.getByRole('link', { name: current })).toHaveAttribute(
				'aria-current',
				'page'
			);

		// Narrow, the hamburger sits where every app page has it and opens the same drawer.
		await page.setViewportSize({ width: 400, height: 800 });
		await expect(sidebar).toBeHidden();
		const nav = await theMenu(page);
		if (current)
			await expect(nav.getByRole('link', { name: current })).toHaveAttribute(
				'aria-current',
				'page'
			);
		await page.keyboard.press('Escape');
	}
});

// Trevor (2026-10-19): the phone's top and bottom bars match the palette. The page draws under
// them (viewport-fit=cover) and the status bar takes the surface colour, in every theme. With no
// app header (2026-10-22), a strip of that colour stays under the status bar as the page scrolls.
test("the phone's bars follow the surface colour, custom colours included", async ({ page }) => {
	const hex = (rgb: string) =>
		'#' +
		(rgb.match(/\d+/g) ?? [])
			.slice(0, 3)
			.map((n) => Number(n).toString(16).padStart(2, '0'))
			.join('');
	const barColours = () =>
		page.evaluate(() => ({
			meta: document.querySelector('meta[name="theme-color"]')?.getAttribute('content'),
			header: getComputedStyle(document.querySelector('.status-edge')!).backgroundColor
		}));

	await page.goto('/');
	await expect(page.locator('meta[name="viewport"]')).toHaveAttribute(
		'content',
		/viewport-fit=cover/
	);
	await expect(menuButton(page)).toBeVisible();
	const before = await barColours();
	expect(before.meta).toBe(hex(before.header));

	await page.evaluate(() =>
		localStorage.setItem(
			'grim-games:preferences:v1',
			JSON.stringify({ colors: { '--surface': '#203040' } })
		)
	);
	await page.reload();
	await expect(menuButton(page)).toBeVisible();
	const after = await barColours();
	expect(after.meta).toBe('#203040');
	expect(hex(after.header)).toBe('#203040');
});

// Trevor (2026-10-19): on an iPhone the bars stayed flat --surface on the board, because a
// home-screen app paints the body's fixed background only between them.
test("the theme's backdrop is a fixed layer that reaches under the phone's bars", async ({
	page
}) => {
	await page.goto('/');
	await expect(menuButton(page)).toBeVisible();
	const looks = await page.evaluate(() => {
		const layer = getComputedStyle(document.body, '::before');
		return {
			body: getComputedStyle(document.body).backgroundImage,
			position: layer.position,
			image: layer.backgroundImage,
			zIndex: layer.zIndex,
			height: parseFloat(layer.height)
		};
	});
	expect(looks.body).toBe('none');
	expect(looks.position).toBe('fixed');
	expect(looks.image).toMatch(/gradient/);
	expect(looks.zIndex).toBe('-1');
	expect(looks.height).toBeGreaterThanOrEqual(page.viewportSize()!.height);
});

// Trevor (2026-10-19, on a Pixel): the bars (flat theme-color) stood apart from the backdrop.
// With no header or footer on any screen, every backdrop fades to --surface at the top and bottom.
test("every screen's backdrop fades into the phone's bars", async ({ page }) => {
	const layer = () =>
		page.evaluate(() => getComputedStyle(document.body, '::before').backgroundImage);
	const surface = () =>
		page.evaluate(() => {
			const probe = document.createElement('i');
			probe.style.color = 'var(--surface)';
			document.body.append(probe);
			const colour = getComputedStyle(probe).color;
			probe.remove();
			return colour;
		});
	await page.goto('/');
	await expect(menuButton(page)).toBeVisible();
	expect((await layer()).match(/linear-gradient/g)).toHaveLength(2);
	expect(await layer()).toContain(await surface());

	await page.goto('/new-game');
	await chooseScript(page, 'First Round');
	await page.getByRole('button', { name: 'Create game' }).tap();
	await toBoard(page);
	await expect(page.locator('.app-body.bare')).toBeVisible();
	const image = await layer();
	expect(image.match(/linear-gradient/g)).toHaveLength(2);
	expect(image).toContain(await surface());
	expect(image).toMatch(/radial-gradient/);
});

test('only the fonts in use are fetched', { tag: '@data-check' }, async ({ page }) => {
	await page.goto('/');
	const dialog = await openSettingsDialog(page);
	await dialog
		.getByRole('navigation', { name: 'Settings sections' })
		.getByRole('button', { name: 'Text', exact: true })
		.tap();
	await dialog.getByRole('combobox', { name: 'Ability and rules text' }).tap();
	await page.getByRole('option', { name: /^Lexend/ }).tap();
	await expect(page.getByRole('listbox')).toBeHidden();

	// Settings itself fetches every font, to draw its lists. After a reload only the chosen ones
	// are there. The app built as one file has them all, so this belongs to the deployed build.
	await page.reload();
	const families = () => page.evaluate(() => [...document.fonts].map((face) => face.family).join());
	await expect.poll(families).toContain('Lexend');
	expect(await families()).not.toContain('IM Fell');
});
