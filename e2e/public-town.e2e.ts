import { addBackgrounds } from './backgrounds.ts';
import { walkThrough } from './night-step.ts';
import { expect, test, type Page } from '@playwright/test';
import { openSoundSettings, playSound } from './board-menu.ts';
import { expectMatchingIconRow } from './icon-row.ts';
import { toBoard, chooseScript } from './new-game.ts';
import { noteMadeSounds } from './recordings.ts';
import { closePane, openPane, paneBar, paneButton, storytellerPane } from './players.ts';
import { openBoardTheme } from './theme.ts';

// Public Town (Trevor, 2026-10-26): "an additional tablet could be used to display the player
// grim and that is it. Placed in the center of the table."

async function startGame(page: Page) {
	await page.goto('/new-game');
	await chooseScript(page, 'First Round');
	await page.getByRole('button', { name: 'Create game' }).tap();
	await toBoard(page);
	return new URL(page.url()).pathname;
}

test("a table's tablet shows the players' grim live, with nothing to tap and no member", async ({
	page,
	browser
}, testInfo) => {
	// A new game and a second device, each drawing a whole background: close to the usual 30
	// seconds on a machine with no graphics card.
	test.setTimeout(60_000);
	const board = await startGame(page);
	await page.goto(`${board}/room`);
	await expect(page.getByRole('status').filter({ hasText: 'Connected' })).toBeVisible();
	await expect(page.getByTestId('share-code')).toHaveText(/^\d{3} \d{3}$/);
	const code = (await page.getByTestId('share-code').textContent())!.replace(/\s/g, '');

	// Join game opens it with the room's code, from ⋯ beside Join as player (Trevor,
	// 2026-10-26: "more advanced").
	const tabletContext = await browser.newContext({ ...testInfo.project.use });
	// The table's tablet runs the installed app (display-mode: standalone).
	await tabletContext.addInitScript(() => {
		const real = window.matchMedia.bind(window);
		window.matchMedia = (query: string) =>
			query === '(display-mode: standalone)'
				? ({ ...real(query), matches: true, media: query } as MediaQueryList)
				: real(query);
	});
	const tablet = await tabletContext.newPage();
	await tablet.goto('/join-game');
	const more = tablet.getByRole('button', { name: 'More ways to join' });
	const open = tablet.getByRole('menuitem', { name: 'Public Town' });
	await more.tap();
	await expect(open).toBeDisabled();
	await tablet.keyboard.press('Escape');
	await expect(open).toHaveCount(0);
	const field = tablet.getByRole('textbox', { name: 'Room Code' });
	await field.tap();
	await field.pressSequentially(code);
	await expect(tablet.getByTestId('room-preview')).toContainText('First Round');
	await more.tap();
	await open.tap();
	await expect(tablet).toHaveURL(new RegExp(`/town/${code}$`));

	const town = tablet.getByTestId('player-grim');
	const seats = town.getByTestId('grim-seat');
	await expect(seats).toHaveCount(8);
	await expect(seats.first()).toHaveAttribute('aria-label', 'Seat 1: Seat 1');
	// Only drawn: no seat is a button, and a tap opens nothing.
	await expect(town.getByRole('button')).toHaveCount(0);
	await seats.nth(1).tap();
	await expect(tablet.getByRole('dialog')).toHaveCount(0);
	// The top of the app is the player screen's (Trevor, 2026-10-26: "same as storyteller/player
	// shared grim"): the script's name and byline, Print and Share, and the app's menu.
	await expect(tablet.getByRole('heading', { name: 'First Round', level: 1 })).toBeVisible();
	await expect(tablet.getByTestId('script-byline')).toContainText('Wildheart');
	await expect(tablet.getByRole('button', { name: 'Print script' })).toBeVisible();
	await expect(tablet.getByRole('button', { name: 'Share script' })).toBeVisible();
	await expect(tablet.getByRole('button', { name: 'Menu' }).first()).toBeVisible();
	// The name has the width the logo and the buttons leave (Trevor, 2026-12-24: the logo on
	// tablets), as on /play, so it stays on one line.
	const heading = (await tablet.getByRole('heading', { level: 1 }).boundingBox())!;
	expect(heading.width).toBeGreaterThan(tablet.viewportSize()!.width * 0.35);
	expect(heading.height).toBeLessThan(60);
	// The title line's buttons all look alike (Trevor, 2026-10-26).
	await expectMatchingIconRow(tablet.getByRole('banner').or(tablet.locator('header')).first(), [
		'Sheet background',
		'Print script',
		'Share script'
	]);
	// Full screen sits in the town's own top right corner, and the town alone fills the screen
	// (Trevor, 2026-10-26: "supposed to be in the town square, and makes it so the townsquare
	// takes up the whole screen"). This tablet runs as the installed app, which hides the
	// board's full screen but not the town's (Trevor, on his phone: "don't see full screen
	// button to enlarge town grim").
	const fullScreen = tablet
		.getByTestId('public-town')
		.getByRole('button', { name: 'Full screen', exact: true });
	const box = (await town.boundingBox())!;
	const corner = (await fullScreen.boundingBox())!;
	expect(corner.x + corner.width).toBeGreaterThan(box.x + box.width * 0.85);
	expect(corner.y).toBeLessThan(box.y + box.height * 0.15);
	// Only public things show, so no eye, cover or count over the town (Trevor, 2026-10-26: "no
	// need for a eyeball or hide grim view"; the count is the corner's, when it is on).
	const stage = tablet.getByTestId('public-town');
	await expect(stage.getByTestId('hide-guesses')).toHaveCount(0);
	await expect(stage.getByTestId('grim-counts')).toHaveCount(0);
	expect((await stage.boundingBox())!.y).toBeCloseTo(box.y, 0);
	// A settings cog beside it (Trevor, 2026-10-26: "pre-emptively place a setting cog next to
	// full screen"), holding the board's shape (2026-10-27, grim-shape.e2e.ts).
	const cog = stage.getByRole('button', { name: 'Public Town settings' });
	await expect(cog).toBeEnabled();
	const gear = (await cog.boundingBox())!;
	expect(gear.x + gear.width).toBeLessThanOrEqual(corner.x + 1);
	expect(Math.abs(gear.y - corner.y)).toBeLessThan(2);
	// And Theme, the board's looks beside the town (Trevor, 2026-11-18), then the one Settings
	// (Trevor, 2026-10-27: one Settings everywhere).
	await cog.tap();
	await tablet.getByRole('menuitem', { name: 'Theme', exact: true }).tap();
	const settings = tablet.getByRole('dialog', { name: 'Theme', exact: true });
	await settings.getByRole('button', { name: 'Character tokens', exact: true }).tap();
	const tokenSize = settings.getByRole('slider', { name: 'Character token size' });
	await tokenSize.scrollIntoViewIfNeeded();
	await tokenSize.fill('1.5');
	await expect(tokenSize).toHaveAttribute('aria-valuetext', '150%');
	await expect
		.poll(() =>
			tablet.evaluate(() =>
				getComputedStyle(document.documentElement).getPropertyValue('--token-scale')
			)
		)
		.toBe('1.5');
	await tablet.keyboard.press('Escape');
	await expect(settings).toBeHidden();
	await fullScreen.tap();
	await expect(fullScreen).toHaveAttribute('aria-pressed', 'true');
	// The installed app fills the window without the browser's full screen, which would only
	// add Chrome's "drag from the top to exit" notice (Trevor, 2026-11-10).
	expect(await tablet.evaluate(() => document.fullscreenElement)).toBeNull();
	// The whole screen, under the camera too: only the text and controls step in (Trevor,
	// 2026-10-27: "moving out text and controls").
	const filled = (await town.boundingBox())!;
	const screen = tablet.viewportSize()!;
	expect(Math.round(filled.x)).toBe(0);
	expect(Math.round(filled.y)).toBe(0);
	expect(Math.round(filled.width)).toBe(screen.width);
	expect(Math.round(filled.height)).toBe(screen.height);
	// Filling the screen, Settings still opens over the town.
	await cog.tap();
	await tablet.getByRole('menuitem', { name: 'Settings', exact: true }).tap();
	const all = tablet.getByRole('dialog', { name: 'Settings' });
	await expect(all.getByRole('navigation', { name: 'Settings sections' })).toBeInViewport();
	await tablet.keyboard.press('Escape');
	await expect(all).toBeHidden();
	await fullScreen.tap();
	await expect.poll(() => tablet.evaluate(() => !!document.fullscreenElement)).toBe(false);
	await expect(fullScreen).toHaveAttribute('aria-pressed', 'false');

	// The display is not a player: the Storyteller's room counts no one.
	await expect(page.getByTestId('status-players')).toHaveText('0 players');

	// What the Storyteller does in front of the town shows on it.
	await page.getByRole('link', { name: 'Binder' }).tap();
	// The board's info, on one line along the town's foot as under the board's bank (Trevor,
	// 2026-12-31), clear of every seat, with the code so anyone at the table can join.
	await expect(town.getByTestId('board-room-code')).toContainText(code.slice(3));
	await expect(town.getByTestId('board-game-clock')).toContainText('0:00');
	const line = (await town.getByTestId('script-title').boundingBox())!;
	const foot = (await town.boundingBox())!;
	expect(line.height).toBeLessThan(30);
	expect(line.width).toBeGreaterThan(foot.width * 0.9);
	expect(line.y + line.height).toBeLessThanOrEqual(foot.y + foot.height);
	const cogBox = (await cog.boundingBox())!;
	const boxes = await seats.evaluateAll((all) =>
		all.map((el) => el.getBoundingClientRect().toJSON() as DOMRect)
	);
	for (const { x, y, width, height } of boxes) {
		// Nor is one under the settings cog: both are round, so by how far apart they are.
		const across = x + width / 2 - (cogBox.x + cogBox.width / 2);
		const down = y + width / 2 - (cogBox.y + cogBox.height / 2);
		expect(Math.hypot(across, down)).toBeGreaterThan((width + cogBox.width) / 2);
		expect(y + height).toBeLessThanOrEqual(line.y + 1);
	}
	await page.getByRole('button', { name: /^Seat 1:/ }).tap();
	await page
		.locator('[data-scope="drawer"][data-part="content"]')
		.getByRole('combobox', { name: 'Status: Alive' })
		.tap();
	await page.getByRole('listbox').getByRole('option', { name: 'Executed' }).tap();
	await expect(seats.first()).toHaveAttribute(
		'aria-label',
		'Seat 1: Seat 1, dead, ghost vote not used'
	);

	// Your games opens it the way it was last opened (Trevor, 2026-10-26: "shouldn't it reopen
	// to that mode").
	await tablet.goto('/join-game');
	const recent = tablet.getByTestId('recent-rooms').getByRole('button');
	await expect(recent).toHaveCount(1);
	await expect(recent).toContainText('Public Town');
	await recent.tap();
	await expect(tablet).toHaveURL(new RegExp(`/town/${code}$`));
	await expect(seats).toHaveCount(8);
	await tabletContext.close();
});

test('the Storyteller adds, names, sees as and removes Public Towns from Players', async ({
	page,
	browser
}, testInfo) => {
	// A new game and a second device, each drawing a whole background: close to the usual 30
	// seconds on a machine with no graphics card.
	test.setTimeout(60_000);
	// Trevor, 2026-12-18: "Public Town will need some sort of name, for example, if there were
	// two. Or a quick way to add a public town from this part of the screen"; "move trash into a
	// ... menu".
	const board = await startGame(page);
	await page.goto(`${board}/room`);
	await expect(page.getByRole('status').filter({ hasText: 'Connected' })).toBeVisible();
	const code = (await page.getByTestId('share-code').textContent())!.replace(/\s/g, '');
	await page.getByRole('link', { name: 'Binder' }).tap();

	const pane = await openPane(page, 'Players');
	const towns = pane.getByTestId('room-towns');
	await towns.scrollIntoViewIfNeeded();
	await expect(towns.getByTestId('room-town')).toHaveCount(0);
	await expect(towns).toContainText('No towns');
	// Add Public Town: the room's code and its /town link, on the one share screen.
	await towns.getByTestId('add-town').tap();
	const add = page.getByRole('dialog', { name: 'Add Public Town' });
	await expect(add.getByTestId('share-code')).toHaveText(`${code.slice(0, 3)} ${code.slice(3)}`);
	await expect(add.getByRole('textbox')).toHaveValue(new RegExp(`/town/${code}$`));
	await page.keyboard.press('Escape');
	await expect(add).toBeHidden();

	const tabletContext = await browser.newContext({ ...testInfo.project.use });
	const tablet = await tabletContext.newPage();
	await tablet.goto(`/town/${code}`);
	await expect(tablet.getByTestId('player-grim').getByTestId('grim-seat')).toHaveCount(8);
	// Its own screen on a laptop too, as every game's is (Trevor, 2026-12-22): no sidebar, only
	// the menu button.
	const upright = tablet.viewportSize()!;
	await tablet.setViewportSize({ width: 1440, height: 900 });
	await expect(tablet.getByRole('navigation', { name: 'Menu', exact: true })).toBeHidden();
	await expect(tablet.getByRole('button', { name: 'Menu', exact: true })).toBeVisible();
	await tablet.setViewportSize(upright);

	// Listed by number, connected, drawn in the Storyteller's board's shape (the default).
	const row = towns.getByTestId('room-town');
	await expect(row).toHaveCount(1);
	await expect(row).toContainText('Public Town 1');
	await expect(row).toContainText('Connected · Board shape');
	// Rename, under the row's ⋯.
	await row.getByRole('button', { name: 'Public Town 1 options' }).tap();
	await page.getByRole('menuitem', { name: 'Rename' }).tap();
	const rename = page.getByRole('dialog', { name: 'Rename' });
	await rename.getByRole('textbox', { name: 'Name' }).fill('Living room TV');
	await rename.getByRole('button', { name: 'Confirm' }).tap();
	await expect(row).toContainText('Living room TV');

	// See as Town: the town in the board's place; the toolbar's See as Town brings the board back.
	await row.getByRole('button', { name: 'See as Town' }).tap();
	const preview = page.getByTestId('town-preview');
	await expect(preview.getByTestId('grim-seat')).toHaveCount(8);
	// With the board's line of game info (Trevor, 2026-12-31).
	await expect(preview.getByTestId('board-room-code')).toContainText(code.slice(3));
	await expect(preview.getByRole('button')).toHaveCount(0);
	const toolbarToggle = page.getByTestId('see-as-town');
	await expect(toolbarToggle).toHaveAttribute('aria-pressed', 'true');
	// Beside Script, the other view of what players see (Trevor, 2026-12-23).
	await expect(page.locator('[data-testid="see-as-town"] + button')).toHaveAccessibleName('Script');
	if (await paneBar(page).isVisible()) await expect(storytellerPane(page)).toBeHidden();
	await toolbarToggle.tap();
	await expect(preview).toBeHidden();
	await expect(toolbarToggle).toHaveAttribute('aria-pressed', 'false');

	// Remove, under ⋯ too: the display closes and says why; the list is empty again.
	await openPane(page, 'Players');
	await towns.scrollIntoViewIfNeeded();
	await row.getByRole('button', { name: 'Living room TV options' }).tap();
	await page.getByRole('menuitem', { name: 'Remove' }).tap();
	await page
		.getByRole('alertdialog')
		.or(page.getByRole('dialog', { name: 'Remove Living room TV?' }))
		.getByRole('button', { name: 'Confirm' })
		.tap();
	await expect(tablet.getByTestId('town-status')).toContainText(
		'The Storyteller removed this Public Town.'
	);
	await expect(row).toHaveCount(0);
	await tabletContext.close();
});

test('Public Town with a wrong or closed code says so', async ({ page }) => {
	await page.goto('/town/12345');
	await expect(page.getByRole('alert')).toHaveText('Room codes have six digits.');
	await page.goto('/town/000001');
	await expect(page.getByRole('alert')).toHaveText('That room is closed, or the code is wrong.');
	await expect(page.getByTestId('player-grim')).toHaveCount(0);
});

test("Public Town shows the Storyteller's day timer during the day, as phones do", async ({
	page,
	browser
}, testInfo) => {
	// Trevor, 2026-10-26: "During day, public Town can show the timer as well".
	const board = await startGame(page);
	await page.goto(`${board}/room`);
	await expect(page.getByTestId('share-code')).toHaveText(/^\d{3} \d{3}$/);
	const code = (await page.getByTestId('share-code').textContent())!.replace(/\s/g, '');
	await page.getByRole('link', { name: 'Binder' }).tap();

	const tabletContext = await browser.newContext({ ...testInfo.project.use });
	const tablet = await tabletContext.newPage();
	await tablet.goto(`/town/${code}`);
	await expect(tablet.getByTestId('player-grim').getByTestId('grim-seat')).toHaveCount(8);
	const shown = tablet.getByTestId('players-timer');
	const title = tablet.getByRole('heading', { name: 'First Round', level: 1 });
	const before = (await title.boundingBox())!;

	// One character, so the bank offers Start game; the first night shows no timer.
	await page.getByRole('button', { name: /^Seat 1:/ }).tap();
	const seat = page.locator('[data-scope="drawer"][data-part="content"]');
	await seat.getByRole('button', { name: 'Choose' }).first().tap();
	await page
		.getByRole('dialog', { name: 'Character for Seat 1' })
		.getByRole('button', { name: 'Outlaw', exact: true })
		.tap();
	await page.keyboard.press('Escape');
	await expect(seat).toBeHidden();
	const bank = page.getByRole('list', { name: 'Reminder bank' }).locator('..');
	await bank.getByRole('button', { name: 'Start game', exact: true }).tap();
	const ask = page.getByRole('alertdialog', { name: 'Start the game?' });
	const strip = walkThrough(page);
	await expect(strip.or(ask)).toBeVisible();
	if (await ask.isVisible()) await ask.getByRole('button', { name: 'Confirm', exact: true }).tap();
	await expect(strip).toBeVisible();
	await expect(shown).toHaveCount(0);
	// The status line says where the game is up to (Trevor, 2026-10-26).
	await expect(tablet.getByTestId('players-status').first()).toHaveText('Night 1');
	// In its own row over the town, the town's width, as on /play's Grim tab.
	const statusBox = (await tablet.getByTestId('players-status').first().boundingBox())!;
	const townBox = (await tablet.getByTestId('player-grim').boundingBox())!;
	expect(statusBox.y + statusBox.height).toBeLessThanOrEqual(townBox.y);
	expect(Math.abs(statusBox.width - townBox.width)).toBeLessThan(2);

	// The day: the sun, in the title line, which keeps its place.
	await bank.getByRole('button', { name: 'End night', exact: true }).tap();
	await page
		.getByRole('alertdialog', { name: 'End the night?' })
		.getByRole('button', { name: 'Confirm' })
		.tap();
	await expect(page.getByTestId('pane-day')).toBeVisible();
	await expect(shown.getByRole('img')).toHaveAttribute(
		'aria-label',
		'Day timer: 100% of the day left'
	);
	const after = (await title.boundingBox())!;
	expect(Math.abs(after.y - before.y)).toBeLessThan(2);
	// In full screen the title line is gone, so it moves to the town's own corner.
	const townFull = tablet
		.getByTestId('public-town')
		.getByRole('button', { name: 'Full screen', exact: true });
	await tablet.getByRole('button', { name: 'Full screen', exact: true }).tap();
	await expect(townFull).toHaveAttribute('aria-pressed', 'true');
	await expect(tablet.getByTestId('public-town').getByTestId('players-timer')).toBeVisible();
	await townFull.tap();
	await expect(townFull).toHaveAttribute('aria-pressed', 'false');
	await tabletContext.close();
});

test("every shared grim has the Storyteller's background, whatever the device's own theme", async ({
	page,
	browser
}, testInfo) => {
	// A new game, a second device and three backgrounds: longer than the usual 30 seconds.
	test.setTimeout(60_000);
	// Trevor (2026-10-26): "Even if player changes settings for their theme, the background for
	// the shared grim should be the same. Although font settings may be different."
	await addBackgrounds(page);
	const board = await startGame(page);
	let settings = await openBoardTheme(page, 'Background');
	await settings
		.getByRole('group', { name: 'Background', exact: true })
		.getByRole('button', { name: 'Green cloth', exact: true })
		.tap();
	await closePane(page);
	await expect(page.getByTestId('board-background')).toHaveAttribute('data-layers', '1');
	await page.goto(`${board}/room`);
	await expect(page.getByRole('status').filter({ hasText: 'Connected' })).toBeVisible();
	const code = (await page.getByTestId('share-code').textContent())!.replace(/\s/g, '');
	await page.getByRole('link', { name: 'Binder' }).tap();
	// See as Town, on the Storyteller's own device, has it too (Trevor, 2026-12-31).
	await page.getByTestId('see-as-town').tap();
	const preview = page.getByTestId('town-preview');
	await expect(preview.getByTestId('preview-background')).toHaveAttribute('data-layers', '1');
	await page.getByTestId('see-as-town').tap();
	await expect(preview).toBeHidden();

	// The tablet's own sheet background is parchment, which themes its whole screen.
	// It holds the snow still: which background it has is checked, and moving one over a whole
	// tablet takes a machine with no graphics card most of its time.
	const tabletContext = await browser.newContext({
		...testInfo.project.use,
		reducedMotion: 'reduce'
	});
	await tabletContext.addInitScript(() =>
		localStorage.setItem(
			'grim-games:player-settings:v1',
			JSON.stringify({ sheetBackground: 'parchment' })
		)
	);
	const tablet = await tabletContext.newPage();
	await tablet.goto(`/town/${code}`);
	const town = tablet.getByTestId('player-grim');
	await expect(town.getByTestId('grim-seat')).toHaveCount(8);
	await expect(town.getByTestId('board-background')).toHaveAttribute('data-layers', '1');
	// Behind the whole screen, as on the board, not in a frame (Trevor, 2026-12-31: "make sure it
	// gets the same background").
	const behind = (await town.getByTestId('board-background').boundingBox())!;
	expect(behind).toEqual({ x: 0, y: 0, ...tablet.viewportSize()! });
	await expect(town.getByTestId('vignette')).toBeAttached();
	// The town keeps the board's colours, not the parchment around it.
	const colours = await town.evaluate((el) => ({
		town: getComputedStyle(el).getPropertyValue('--surface').trim(),
		page: getComputedStyle(document.documentElement).getPropertyValue('--surface').trim()
	}));
	expect(colours.page).not.toBe(colours.town);
	expect(colours.town).toBe('#140b0b');

	// A change on the board reaches it.
	settings = await openBoardTheme(page, 'Background');
	// A picture of the Storyteller's own goes up to the room for the table (Trevor, 2026-10-26:
	// "Images should be uploaded and shared for background"). A 2×2 PNG, as if from the library.
	const png = Buffer.from(
		'iVBORw0KGgoAAAANSUhEUgAAAAIAAAACCAIAAAD91JpzAAAAEElEQVR4nGNoUFAAIgYIBQAWjgMBwmTFJwAAAABJRU5ErkJggg==',
		'base64'
	);
	await settings
		.getByLabel('Background image file')
		.setInputFiles({ name: 'table.png', mimeType: 'image/png', buffer: png });
	const picture = town.getByTestId('board-background');
	await expect(picture).toHaveAttribute(
		'style',
		new RegExp(`/api/room/${code}/image/[0-9a-f]{64}`)
	);
	const path = (await picture.getAttribute('style'))!.match(/\/api\/room\/[^")]+/)![0];
	const loaded = await tablet.evaluate(async (url) => {
		const response = await fetch(url);
		return { status: response.status, type: response.headers.get('Content-Type') };
	}, path);
	expect(loaded).toEqual({ status: 200, type: 'image/jpeg' });
	// Only the Storyteller's device can put one there.
	const refused = await tablet.evaluate(
		async (url) =>
			(
				await fetch(url, {
					method: 'PUT',
					headers: { 'Content-Type': 'image/jpeg' },
					body: `${'0'.repeat(64)}\nnot a picture`
				})
			).status,
		path
	);
	expect(refused).toBe(403);
	// One made of layers goes up as a file of the room, which the look names (M201).
	await settings.getByRole('button', { name: 'Night snow' }).tap();
	await expect(town.getByTestId('board-background')).toHaveAttribute('data-layers', '2');
	await tabletContext.close();
});

test("Public Town shows the finished grimoire the Storyteller shares, as players' phones do", async ({
	page,
	browser
}, testInfo) => {
	// Trevor (2026-10-27): the players' grim and Public Town's are the same, except that Public
	// Town can't be edited or have guesses.
	const board = await startGame(page);
	await page.goto(`${board}/room`);
	await expect(page.getByTestId('share-code')).toHaveText(/^\d{3} \d{3}$/);
	const code = (await page.getByTestId('share-code').textContent())!.replace(/\s/g, '');
	await page.getByRole('link', { name: 'Binder' }).tap();
	const tabletContext = await browser.newContext({ ...testInfo.project.use });
	const tablet = await tabletContext.newPage();
	await tablet.goto(`/town/${code}`);
	await expect(tablet.getByTestId('player-grim').getByTestId('grim-seat')).toHaveCount(8);

	await paneButton(page, 'Session', 'End game');
	const end = page.getByRole('alertdialog', { name: 'End game?' });
	await end.getByRole('combobox', { name: 'Winner' }).tap();
	await page.getByRole('option', { name: 'Good', exact: true }).tap();
	await end.getByRole('button', { name: 'Confirm', exact: true }).tap();
	// Share grim is on Game over once the game is over, not on End game (Trevor, 2026-11-15).
	await page.getByTestId('game-over').tap();
	await page.getByRole('menuitem', { name: 'Share grim' }).tap();
	await page
		.getByRole('alertdialog', { name: 'Share the binder?' })
		.getByRole('button', { name: 'Confirm', exact: true })
		.tap();

	// The whole board in place of the town, every seat, as on a phone's Grim tab.
	const final = tablet.getByTestId('final-grimoire');
	await expect(final.getByTestId('seat')).toHaveCount(8);
	await expect(tablet.getByTestId('player-grim')).toHaveCount(0);
	// A tablet opening it later gets it too.
	await tablet.reload();
	await expect(final.getByTestId('seat')).toHaveCount(8);

	// Reopening the game makes the grimoire private again, and the town comes back.
	await paneButton(page, 'Session', 'Reopen game');
	await page
		.getByRole('alertdialog', { name: 'Reopen game?' })
		.getByRole('button', { name: 'Confirm', exact: true })
		.tap();
	await expect(final).toHaveCount(0);
	await expect(tablet.getByTestId('player-grim').getByTestId('grim-seat')).toHaveCount(8);
	await tabletContext.close();
});

// Play on (plan U10, Trevor 2026-10-27: "Soundboard should have options for output (eg device
// speakers, external speakers, town square, multiple)"), never the Storyteller's own device
// (Trevor, 2026-10-30: "Do not play audio from storytellers device").
test('the soundboard plays on the Public Town tablet unless Play on leaves it out', async ({
	page,
	browser
}, testInfo) => {
	const board = await startGame(page);
	await page.goto(`${board}/room`);
	await expect(page.getByTestId('share-code')).toHaveText(/^\d{3} \d{3}$/);
	const code = (await page.getByTestId('share-code').textContent())!.replace(/\s/g, '');
	await page.getByRole('link', { name: 'Binder' }).tap();

	const tabletContext = await browser.newContext({ ...testInfo.project.use });
	const tablet = await tabletContext.newPage();
	await tablet.goto(`/town/${code}`);
	await expect(tablet.getByTestId('player-grim').getByTestId('grim-seat')).toHaveCount(8);
	// The tablet has been tapped, as a table's would be, so it may play sound.
	await tablet.getByTestId('public-town').tap();
	await noteMadeSounds(tablet);

	// Play on is in Settings > Sound (Trevor, 2026-11-19: set once, not in the pane).
	const setPlayOn = async (choice: string) => {
		const settings = await openSoundSettings(page);
		const playOn = settings.getByRole('combobox', { name: 'Play on' });
		await playOn.tap();
		if (choice === 'Players’ devices')
			// The town and phones, the default; there is no choice for this device.
			await expect(page.getByRole('option')).toHaveText([
				'Public Town and players’ devices',
				'Players’ devices',
				'Public Town'
			]);
		await page.getByRole('option', { name: choice, exact: true }).tap();
		await expect(playOn).toContainText(choice);
		await settings.getByRole('button', { name: 'Close' }).tap();
		await expect(settings).toBeHidden();
	};
	await setPlayOn('Players’ devices');
	await playSound(page, 'Chime');
	await page.waitForTimeout(500);
	await expect(tablet.locator('html')).not.toHaveAttribute('data-made');
	await closePane(page);

	await setPlayOn('Public Town');
	await playSound(page, 'Buzzer');
	await expect(tablet.locator('html')).toHaveAttribute('data-made', ' buzzer');
	await tabletContext.close();
});
