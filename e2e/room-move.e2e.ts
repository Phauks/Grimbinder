import { expect, test, type Browser, type Page, type TestInfo } from '@playwright/test';
import { chromiumPath } from '../scripts/lib/chromium-path.ts';
import { joinCall, withCallService } from './call-service.ts';
import { chooseScript, nameStoryteller, toBoard } from './new-game.ts';
import { addNote, expectNotes } from './notes.ts';
import { openProfile, setPlayerName, sitInSeat, takeFirstSeat } from './player-name.ts';
import { openPane, sessionSection } from './players.ts';
import { openNotes, openTab, playerFrame } from './tabs.ts';

/**
 * Moving between a browser and our own app on one computer, in the middle of a game (Trevor,
 * 2026-12-26: "we need support so there is a proper transfer as well if one starts in one and
 * moves to the other"). The app is played by a page of its own, with nothing of the browser's.
 */
test.use({
	channel: 'chromium',
	launchOptions: { executablePath: chromiumPath(), args: ['--use-fake-device-for-media-stream'] }
});

type Role = 'app' | 'browser';

/** A page that is the browser or our app, and keeps the link that opens the other one. */
async function side(browser: Browser, testInfo: TestInfo, role: Role): Promise<Page> {
	const context = await browser.newContext({ ...testInfo.project.use });
	await context.addInitScript((role) => {
		const links = window as unknown as { opened?: string };
		if (role === 'app') {
			Object.assign(window, { saloonApp: { system: 'windows', version: '1.0.0', can: [] } });
			window.open = (url) => ((links.opened = String(url)), null);
			return;
		}
		// It downloaded the app once.
		localStorage.setItem('grim-games:own-app:v1', 'true');
		const click = HTMLAnchorElement.prototype.click;
		HTMLAnchorElement.prototype.click = function () {
			if (!/^https?:/.test(this.protocol) && this.protocol !== 'blob:') links.opened = this.href;
			else click.call(this);
		};
	}, role);
	return context.newPage();
}

/** The link `page` last opened the other side with. */
const opened = (page: Page) =>
	page.evaluate(() => (window as unknown as { opened?: string }).opened ?? '');

const moved = (page: Page) => page.getByTestId('moved');
const playHere = (page: Page) =>
	moved(page).getByRole('button', { name: 'Play here', exact: true });

/** Presses `button`, and gives the end of the link it opens the other side with. */
async function moveHash(from: Page, button: string): Promise<string> {
	await from.getByTestId('switch-place').filter({ hasText: button }).tap();
	await expect.poll(() => opened(from)).toContain('#move=');
	return `#${(await opened(from)).split('#')[1]}`;
}

/** Presses `button`, and says yes to the question on the other side, which says all of `notes`. */
async function follow(from: Page, button: string, to: Page, ...notes: string[]): Promise<void> {
	await to.goto(`/${await moveHash(from, button)}`);
	await expect(moved(to)).toContainText('Continue your game here?');
	for (const note of notes) await expect(moved(to)).toContainText(note);
	await playHere(to).tap();
}

async function host(page: Page): Promise<{ board: string; code: string }> {
	await page.goto('/new-game');
	await chooseScript(page, 'First Round');
	await page.getByRole('button', { name: 'Create game' }).tap();
	await toBoard(page);
	await nameStoryteller(page, 'Trevor');
	const board = new URL(page.url()).pathname;
	await page.goto(`${board}/room`);
	await expect(page.getByTestId('share-code')).toHaveText(/^\d{3} \d{3}$/);
	const code = (await page.getByTestId('share-code').textContent())!.replace(/\s/g, '');
	return { board, code };
}

async function nameSeat(page: Page, seat: number, name: string): Promise<void> {
	await page.getByRole('button', { name: new RegExp(`^Seat ${seat}:`) }).tap();
	const sheet = page.locator('[data-scope="drawer"][data-part="content"]');
	await sheet.getByRole('button', { name: 'Edit player name' }).tap();
	await sheet.getByRole('textbox', { name: 'Player name' }).fill(name);
	await sheet.getByRole('textbox', { name: 'Player name' }).press('Enter');
	await page.keyboard.press('Escape');
}
const seatOf = (page: Page, seat: number, name: string) =>
	page.locator(`[data-testid="seat"][aria-label^="Seat ${seat}: ${name}"]`);

/** In their seat, once the page has loaded twice: with the question, and afresh with their game. */
const expectSeat = (page: Page) =>
	expect(page.getByRole('button', { name: 'Seat 1: Ada, you' })).toBeVisible({ timeout: 25_000 });

test('a guest goes on in the app with their seat, name and notes, and comes back', async ({
	page,
	browser
}, testInfo) => {
	test.slow();
	const { code } = await host(page);
	const web = await side(browser, testInfo, 'browser');
	const app = await side(browser, testInfo, 'app');
	// A page left often goes before the room has answered that it has what was sent.
	for (const left of [web, app])
		await left.route(/\/move\/[^/]+$/, async (route) => void (await route.fetch()));

	await web.goto(`/join/${code}`);
	await expect(playerFrame(web).first()).toBeVisible();
	await openProfile(web);
	await setPlayerName(web, 'Ada');
	await web.keyboard.press('Escape');
	await openTab(web, 'Grim');
	await sitInSeat(web, 1);
	await openNotes(web);
	await addNote(web, web, { title: 'Quiet all day' });

	await openTab(web, 'Session');
	const which = ['First Round', 'Trevor', '8 seats', 'You’re Ada'];
	await follow(web, 'Open in app', app, ...which);
	// No name asked: into the game, in the same seat.
	await expectSeat(app);
	await expect(app).toHaveURL(new RegExp(`/join/${code}|/play`));
	await expect(app.getByTestId('first-open')).toHaveCount(0);
	await openNotes(app);
	await expectNotes(app, ['Quiet all day']);
	await addNote(app, app, { title: 'Written in the app' });
	await expect(moved(web)).toContainText('You’re playing in the app now');
	await expect(page.getByTestId('status-players')).toHaveText('1 player');

	// Back, with what was written there.
	await moved(web).getByRole('button', { name: 'Play here instead' }).tap();
	await expectSeat(web);
	await openNotes(web);
	await expect(web.locator('[data-note]')).toHaveCount(2);
	await expect(moved(app)).toContainText('You’re playing in your browser now');
	await expect(page.getByTestId('status-players')).toHaveText('1 player');

	// The app's own button works the same way.
	await moved(app).getByRole('button', { name: 'Play here instead' }).tap();
	await expect(moved(web)).toBeVisible();
	await openTab(app, 'Session');
	await follow(app, 'Open in browser', web);
	await expectSeat(web);
	await expect(moved(app)).toBeVisible();
	await web.context().close();
	await app.context().close();
});

test('a Storyteller’s whole game moves, both ways', async ({ browser }, testInfo) => {
	test.slow();
	const web = await side(browser, testInfo, 'browser');
	const app = await side(browser, testInfo, 'app');
	const { board, code } = await host(web);
	await web.goto(board);
	await nameSeat(web, 1, 'Ada');

	await sessionSection(web, 'Online room');
	await follow(web, 'Open in app', app, 'First Round', 'Storyteller: Trevor · You run it', 'Setup');
	await expect(app).toHaveURL(new RegExp(`${board}$`));
	await expect(seatOf(app, 1, 'Ada')).toBeVisible();
	await expect(moved(web)).toContainText('You’re playing in the app now');
	await nameSeat(app, 2, 'Bea');
	// The same room, with its Storyteller in it.
	await app.goto(`${board}/room`);
	await expect(app.getByRole('status').filter({ hasText: 'Connected' })).toBeVisible();
	await expect(app.getByTestId('share-code')).toHaveText(`${code.slice(0, 3)} ${code.slice(3)}`);
	await app.goto(board);
	await expect(seatOf(app, 2, 'Bea')).toBeVisible();

	await moved(web).getByRole('button', { name: 'Play here instead' }).tap();
	await expect(seatOf(web, 2, 'Bea')).toBeVisible();
	await expect(moved(app)).toBeVisible();

	// With the browser closed, its newest game can't come: the app says so before it goes back.
	await nameSeat(web, 3, 'Cy');
	await web.context().close();
	await moved(app).getByRole('button', { name: 'Play here instead' }).tap();
	await expect(moved(app)).toContainText('Your browser isn’t open.');
	await moved(app).getByRole('button', { name: 'Continue here' }).tap();
	await expect(app).toHaveURL(new RegExp(`${board}$`));
	await expect(seatOf(app, 2, 'Bea')).toBeVisible();
	await expect(seatOf(app, 3, 'Cy')).toHaveCount(0);
	await app.context().close();
});

/** Everything a page's device keeps. */
const kept = (page: Page) =>
	page.evaluate(() => Object.entries(localStorage).sort(([a], [b]) => a.localeCompare(b)));

test('a link from someone else’s room changes nothing until the answer', async ({
	page,
	browser
}, testInfo) => {
	test.slow();
	const theirs = await side(browser, testInfo, 'browser');
	const { board } = await host(theirs);
	const mine = await host(page);
	await theirs.goto(board);
	await sessionSection(theirs, 'Online room');
	const hash = await moveHash(theirs, 'Open in app');

	// Home, where the link opens, notes for itself that this device has played; so before the link.
	await page.goto('/');
	await expect
		.poll(async () => (await kept(page)).map(([key]) => key))
		.toContain('grim-games:not-new:v1');
	await page.goto('/faq');
	const before = await kept(page);
	const asked: string[] = [];
	page.on('request', (request) => {
		const looks = !!request.postData()?.includes('"look":true');
		if (/\/move$/.test(new URL(request.url()).pathname) && !looks) asked.push(request.url());
	});
	await page.goto(`/${hash}`);
	await expect(moved(page)).toContainText('Continue your game here?');
	const shown = `${mine.code.slice(0, 3)} ${mine.code.slice(3)}`;
	await expect(moved(page)).toContainText(`It takes the place of room ${shown}`);
	// Whose room it really is.
	await expect(moved(page)).toContainText('Storyteller: Trevor');
	await moved(page).getByRole('button', { name: 'Not now' }).tap();
	await expect(moved(page)).toHaveCount(0);
	expect(asked).toEqual([]);
	expect(await kept(page)).toEqual(before);
	await expect(moved(theirs)).toHaveCount(0);
	await page.goto(`${mine.board}/room`);
	await expect(page.getByTestId('share-code')).toHaveText(shown);
	await theirs.context().close();
});

test('a game that can’t be looked up says so', async ({ page }) => {
	await page.route('**/api/room/123456/move', (route) => route.abort());
	await page.goto(`/#move=123456.${'ab'.repeat(32)}`);
	await expect(moved(page)).toContainText('Couldn’t look up the game');
	await expect(moved(page)).toContainText('Room 123 456');
});

test('a link that was used says so, with a way home', async ({ page }) => {
	await page.goto(`/#move=123456.${'ab'.repeat(32)}`);
	await expect(moved(page)).toContainText('That link has run out.');
	await expect(moved(page).getByRole('button', { name: 'Play here instead' })).toBeDisabled();
	await moved(page).getByRole('button', { name: 'Home' }).tap();
	await expect(page.getByRole('main').getByRole('link', { name: 'Create room' })).toBeVisible();
});

test('someone in the call is in it on the other side, as they were', async ({
	page,
	browser
}, testInfo) => {
	test.slow();
	const { board, code } = await host(page);
	await page.goto(board);
	const session = await openPane(page, 'Call');
	await session.getByText('Voice', { exact: true }).tap();
	await expect(session.getByRole('checkbox', { name: 'Voice', exact: true })).toBeChecked();

	const web = await side(browser, testInfo, 'browser');
	const app = await side(browser, testInfo, 'app');
	for (const one of [web, app]) await one.context().grantPermissions(['microphone', 'camera']);
	await withCallService(web);
	const said = await withCallService(app);
	await web.goto(`/join/${code}`);
	await takeFirstSeat(web, 'Ada');
	await joinCall(web);
	const mic = (one: Page) => one.getByTestId('call-mic');
	// Pressed is muted.
	await expect(mic(web)).toHaveAttribute('aria-pressed', 'false');

	await openTab(web, 'Session');
	await follow(web, 'Open in app', app, 'In the call, your microphone will be on.');
	await expect.poll(() => said).toContain('room voice-join');
	await expect(app.getByRole('dialog')).toHaveCount(0);
	await expect(mic(app)).toBeEnabled();
	await expect(mic(app)).toHaveAttribute('aria-pressed', 'false');
	await expect(moved(web)).toBeVisible();
	// No game goes on behind the screen that says so, listening or filming.
	await expect(mic(web)).toHaveCount(0);
	await expect(web).toHaveURL(/\/#moved=/);

	// Muted there, so muted on the way back.
	await mic(app).tap();
	await expect(mic(app)).toHaveAttribute('aria-pressed', 'true');
	await moved(web).getByRole('button', { name: 'Play here instead' }).tap();
	await expect(mic(web)).toBeEnabled();
	await expect(mic(web)).toHaveAttribute('aria-pressed', 'true');
	await web.context().close();
	await app.context().close();
});

test('before joining, the other one opens at the room’s own page', async ({
	page,
	browser
}, testInfo) => {
	const { code } = await host(page);
	const web = await side(browser, testInfo, 'browser');
	await web.goto('/join-game');
	const there = web.getByTestId('switch-place');
	await expect(there).toBeDisabled();
	const field = web.getByRole('textbox', { name: 'Room Code' });
	await field.tap();
	await field.pressSequentially(code);
	await expect(there).toBeEnabled();
	expect((await there.boundingBox())!.height).toBeGreaterThanOrEqual(43.9);
	await there.tap();
	await expect.poll(() => opened(web)).toMatch(new RegExp(`://open/join.*${code}$`));
	await web.context().close();
});
