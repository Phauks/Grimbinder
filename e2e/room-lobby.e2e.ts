import {
	expect,
	test,
	type Browser,
	type Locator,
	type Page,
	type TestInfo
} from '@playwright/test';
import jsQR from 'jsqr';
import { addGameFiles } from './game-files.ts';
import { closesForEveryone, toCall } from './table-rooms.ts';
import { expectAccessible } from './accessible.ts';
import { startRoomCall, toRoomCall } from './call-service.ts';
import { sayAdult, signedIn } from './friends.ts';
import { chooseScript, toBoard } from './new-game.ts';
import { closePane, openPlayers } from './players.ts';
import { nameSeat } from './seat-name.ts';

/**
 * The Room before any game (Trevor, 2026-12-22: "A room created before a game should still have
 * video and audio conferencing available ... And someone can become. Sstoryteller"; "Room should
 * start as a full game room. Like how storyteller sees it"). CI has no Realtime SFU, so the
 * microphone and camera are there and off; media itself is tested in Cloudflare.
 */
const NAME_KEY = 'grim-games-room-name';

async function named(page: Page, name: string): Promise<Page> {
	await page.addInitScript(
		([key, value]) => localStorage.setItem(key, JSON.stringify(value)),
		[NAME_KEY, name]
	);
	return page;
}

/** Opens this device's Room from Home, and reads its code. */
async function openRoom(page: Page, name: string): Promise<string> {
	await named(page, name);
	await page.goto('/');
	await page.getByRole('main').getByRole('link', { name: 'Create room' }).tap();
	await expect(page).toHaveURL(/\/room$/);
	const code = page.getByTestId('room-code').first();
	await expect(code).toHaveText(/^\s*\d{3} \d{3}\s*$/);
	await expect(page.getByTestId('room-status')).toHaveText('1 person');
	return (await code.textContent())!.replace(/\s/g, '');
}

async function joins(
	browser: Browser,
	testInfo: TestInfo,
	code: string,
	name: string
): Promise<Page> {
	const context = await browser.newContext({ ...testInfo.project.use });
	const phone = await named(await context.newPage(), name);
	await phone.goto(`/join/${code}`);
	await expect(phone).toHaveURL(new RegExp(`/room#${code}$`));
	return phone;
}

const dialog = (page: Page, name: string | RegExp) =>
	page.getByRole('alertdialog', { name }).or(page.getByRole('dialog', { name }));

test.beforeEach(({ page }) => addGameFiles(page, 'two-cabins', 'imposter', 'leading-question'));

test('people gather in the Room, and one of them becomes the Storyteller and starts the game', async ({
	page,
	browser
}, testInfo) => {
	test.setTimeout(120_000);
	const code = await openRoom(page, 'Ann');
	await expect(page.getByTestId('room-place').getByRole('radio', { name: 'Online' })).toBeChecked();
	// Share works once the room has its code, and has a name where only its icon shows.
	await expect(page.getByRole('button', { name: 'Share', exact: true }).first()).toBeEnabled();
	await expectAccessible(page);
	// Voice and video on: this device's microphone and camera are here.
	await startRoomCall(page);
	await expect(page.getByTestId('call-controls')).toBeVisible();

	const bob = await joins(browser, testInfo, code, 'Bob');
	const cat = await joins(browser, testInfo, code, 'Cat');
	for (const device of [page, bob, cat]) {
		await expect(device.getByTestId('room-status')).toHaveText('3 people');
		for (const [i, name] of ['Ann', 'Bob', 'Cat'].entries())
			await expect(device.getByTestId(`table-seat-${i}`)).toContainText(name);
	}
	// Whoever opened the room chooses the game until there is a Storyteller.
	await expect(page.getByTestId('room-choose-game')).toBeEnabled();
	// The others are told who, and have nothing to press (Trevor, 2026-12-23).
	for (const device of [bob, cat]) {
		await expect(device.getByTestId('room-game')).toHaveText(/^Ann\s+is choosing$/);
		await expect(device.getByTestId('room-choose-game')).toHaveCount(0);
	}

	await bob.getByTestId('room-become').tap();
	await dialog(bob, 'Become the Storyteller?').getByRole('button', { name: 'Confirm' }).tap();
	for (const device of [page, bob, cat])
		await expect(device.getByTestId('room-storyteller')).toContainText('Bob');
	await expect(bob.getByTestId('room-choose-game')).toBeEnabled();
	// Ann's device stays, as one of the people here.
	await expect(page).toHaveURL(new RegExp(`/room#${code}$`));
	await expect(page.getByTestId('room-game')).toHaveText(/^Bob\s+is choosing$/);
	await expect(page.getByTestId('room-become')).toBeDisabled();

	// The game is chosen over the Room, and everyone goes to it, each in a seat of their own.
	await bob.getByTestId('room-choose-game').tap();
	await dialog(bob, 'Choose game').getByRole('button', { name: 'Create game' }).tap();
	await expect(bob).toHaveURL(/\/game\/[\w-]+\/setup$/);
	// The call is still on while the Storyteller sets the game up.
	await expect(bob.getByTestId('call-controls')).toBeVisible();
	for (const device of [page, cat]) await expect(device).toHaveURL(new RegExp(`/join/${code}$`));

	// The left button goes back to the Room (Trevor, 2026-12-23: "One step back, everywhere"),
	// with everyone in it and New game open over it as it was.
	const setup = bob.getByRole('navigation', { name: 'Setup', exact: true });
	await setup.getByRole('button', { name: 'Room' }).tap();
	await expect(bob).toHaveURL(/\/room$/);
	for (const device of [page, cat]) await expect(device).toHaveURL(new RegExp(`/room#${code}$`));
	const again = dialog(bob, 'Choose game').getByRole('button', { name: 'Create game' });
	await expect(again).toBeVisible();
	await expect(bob.getByTestId('room-storyteller')).toContainText('Bob');
	await again.tap();
	await expect(bob).toHaveURL(/\/game\/[\w-]+\/setup$/);
	for (const device of [page, cat]) await expect(device).toHaveURL(new RegExp(`/join/${code}$`));

	// Back in the Room, the game on is named; changing it brings everyone back.
	await bob.goto('/room');
	await expect(bob.getByTestId('room-game')).toHaveText('First Round');
	await bob.getByRole('button', { name: 'Change game' }).tap();
	await dialog(bob, /Stop the game/)
		.getByRole('button', { name: 'Confirm' })
		.tap();
	for (const device of [page, cat]) {
		await expect(device).toHaveURL(new RegExp(`/room#${code}$`));
		await expect(device.getByTestId('room-storyteller')).toContainText('Bob');
	}
});

// Trevor, 2026-12-23: "Joincode in room should generate QR code".
test('the join code has its QR code, clear of the people round it, and Share has it large', async ({
	page,
	browser
}, testInfo) => {
	test.setTimeout(120_000);
	const code = await openRoom(page, 'Ann');
	const qr = page.getByTestId('room-qr');
	const clearOf = async (what: Locator) => {
		const middle = (await what.boundingBox())!;
		for (const seat of await page.getByTestId(/^table-seat-\d+$/).all()) {
			const box = (await seat.boundingBox())!;
			const apart =
				box.x >= middle.x + middle.width ||
				box.x + box.width <= middle.x ||
				box.y >= middle.y + middle.height ||
				box.y + box.height <= middle.y;
			expect(apart).toBe(true);
		}
	};
	const clear = async () => {
		// Big enough to scan off the screen.
		expect((await qr.boundingBox())!.width).toBeGreaterThan(90);
		await clearOf(qr);
	};
	await expect(qr).toBeVisible();
	await clear();
	// A phone's camera reads the room's own link from the screen.
	const picture = (await qr.screenshot()).toString('base64');
	const { data, width, height } = await page.evaluate(async (base64) => {
		const image = new Image();
		image.src = `data:image/png;base64,${base64}`;
		await image.decode();
		const canvas = new OffscreenCanvas(image.width, image.height);
		const context = canvas.getContext('2d')!;
		context.drawImage(image, 0, 0);
		const pixels = context.getImageData(0, 0, image.width, image.height);
		return { data: [...pixels.data], width: pixels.width, height: pixels.height };
	}, picture);
	const read = jsQR(new Uint8ClampedArray(data), width, height);
	expect(read?.data).toBe(new URL(`/join/${code}#pick`, page.url()).href);

	for (const name of ['Bob', 'Cat', 'Dee', 'Eli']) await joins(browser, testInfo, code, name);
	await expect(page.getByTestId('room-status')).toHaveText('5 people');
	await clear();

	// The QR code is the one way to Share, which has the link too (Trevor, 2026-12-23).
	const share = page.getByRole('button', { name: 'Share', exact: true });
	const opened = dialog(page, 'Share');
	await expect(share).toHaveCount(1);
	await qr.tap();
	await expect(opened.getByTestId('share-code')).toHaveText(`${code.slice(0, 3)} ${code.slice(3)}`);
	await expect(opened.getByTestId('share-url')).toHaveValue(new RegExp(`/join/${code}#pick$`));
	await opened.getByRole('button', { name: 'Close' }).tap();

	// A phone's table too full for the QR code has a Share icon by the code instead.
	await Promise.all(['Fay', 'Gus', 'Hal'].map((name) => joins(browser, testInfo, code, name)));
	await expect(page.getByTestId('room-status')).toHaveText('8 people');
	if (testInfo.project.name === 'phone') await expect(qr).toHaveCount(0);
	await expect(share).toHaveCount(1);
	const box = (await share.boundingBox())!;
	expect(Math.min(box.width, box.height)).toBeGreaterThanOrEqual(44);
	await clearOf(share);
	await clearOf(page.getByTestId('room-code'));
	await share.tap();
	await expect(opened.getByTestId('share-url')).toHaveValue(new RegExp(`/join/${code}#pick$`));
});

// Trevor, 2027-01-02, picked "A: Switch in the list": the Room is private or public, and the
// people to invite are in Share.
test('the Room turns public before it has a game, and private again', async ({ browser }) => {
	test.slow();
	const ann = await signedIn(browser, 'roomlister');
	const code = await openRoom(ann.page, 'Ann');
	const row = ann.page.getByTestId('room-visibility');
	const name = `Room ${code}`;
	await expect(row.getByRole('radio', { name: 'Private' })).toBeChecked();
	await expect(row.getByRole('button', { name: 'Edit public listing' })).toBeDisabled();

	// Public asks the age once, then for the listing; without one the Room stays private.
	await row.getByText('Public', { exact: true }).tap();
	await sayAdult(ann.page);
	const listing = dialog(ann.page, 'Public listing');
	await listing.getByRole('button', { name: 'Cancel' }).tap();
	await expect(listing).toBeHidden();
	await expect(row.getByRole('radio', { name: 'Private' })).toBeChecked();
	await row.getByText('Public', { exact: true }).tap();
	await listing.getByLabel('Name').fill(name);
	await listing.getByRole('button', { name: 'Save' }).tap();
	await expect(listing).toBeHidden();
	await expect(row.getByRole('radio', { name: 'Public' })).toBeChecked();
	await expect(row.getByTestId('room-listing')).toHaveText(name);
	await expectAccessible(ann.page);

	// Anyone finds it in Public games, which says no game is chosen and names nobody there.
	const bob = await signedIn(browser, 'roomfinder');
	await bob.page.goto('/join-game');
	await bob.page.getByRole('tab', { name: 'Public' }).tap();
	const listed = bob.page.getByTestId('public-games').getByRole('row').filter({ hasText: name });
	await expect(listed).toContainText('No game yet');
	await bob.page.goto(`/public-games/${code}`);
	await expect(bob.page.getByText('No game yet')).toBeVisible();
	await expect(bob.page.getByTestId('public-game-join')).toBeEnabled();

	// Share has the friends and groups to ask, as a game's does.
	await ann.page.getByRole('button', { name: 'Share', exact: true }).first().tap();
	const share = dialog(ann.page, 'Share');
	await expect(share.getByText('Friends can join without an invite')).toBeVisible();
	await expect(share.getByRole('button', { name: 'Invite friends' })).toBeEnabled();
	await share.getByRole('button', { name: 'Close' }).tap();

	await row.getByText('Private', { exact: true }).tap();
	await expect(row.getByRole('radio', { name: 'Private' })).toBeChecked();
	await expect(row.getByTestId('room-listing')).toHaveText('None');
	await bob.page.goto('/join-game');
	await expect(bob.page.getByRole('tab', { name: 'Public' })).toBeVisible();
	await bob.page.getByRole('tab', { name: 'Public' }).tap();
	await expect(listed).toHaveCount(0);

	// Public once more is one press: the listing is kept.
	await row.getByText('Public', { exact: true }).tap();
	await expect(row.getByTestId('room-listing')).toHaveText(name);
});

// Trevor, 2026-12-25: "Allow creating a room with no game set".
test('a room with no game says so on Home, where its code joins it', async ({
	page,
	browser
}, testInfo) => {
	const code = await openRoom(page, 'Ann');
	await expect(page.getByTestId('room-game')).toHaveText('None');
	await page.goto('/');
	const last = page.getByRole('main').getByTestId('last-game');
	await expect(last).toContainText('No game yet');
	// Its row goes back to the same room, still with no game.
	await last.tap();
	await expect(page.getByTestId('room-code').first()).toContainText(code.slice(3));
	await expect(page.getByTestId('room-game')).toHaveText('None');

	const context = await browser.newContext({ ...testInfo.project.use });
	const bob = await named(await context.newPage(), 'Bob');
	await bob.goto('/');
	await bob.getByLabel('Room Code').fill(code);
	await expect(bob.getByTestId('room-preview')).toContainText('No game yet');
	await bob.getByRole('button', { name: 'Join as player' }).tap();
	await expect(bob).toHaveURL(new RegExp(`/room#${code}$`));
	await expect(bob.getByTestId('room-game')).toContainText('Ann is choosing');
});

// Trevor, 2026-12-28: "I was hosting a game but it said wildheart also had a seat. The moon was
// very large on the icon".
test('whoever starts a game from New game’s own screen is not one of its players', async ({
	page,
	browser
}, testInfo) => {
	test.setTimeout(90_000);
	const code = await openRoom(page, 'Wildheart');
	const bob = await joins(browser, testInfo, code, 'Bob');
	await expect(page.getByTestId('room-status')).toHaveText('2 people');
	// Nobody became the Storyteller in the Room.
	await page.goto('/new-game');
	await chooseScript(page, 'First Round');
	await page.getByRole('button', { name: 'Create game' }).tap();
	await toBoard(page);
	await expect(bob).toHaveURL(new RegExp(`/join/${code}$`));
	const players = await openPlayers(page);
	await expect(players).toContainText('Bob');
	// Listed once, as the Storyteller.
	await expect(players.getByTestId('room-storyteller')).toContainText('Wildheart');
	await expect(players.getByText('Wildheart')).toHaveCount(1);

	// A name on a seat seats its device; the Storyteller's own never sits.
	await closePane(page);
	await nameSeat(page, 1, 'Bob');
	await nameSeat(page, 2, 'Wildheart');
	const rows = (await openPlayers(page)).getByTestId('room-player');
	const phone = (name: string) => rows.filter({ hasText: name }).getByTestId('room-player-phone');
	await expect(phone('Bob')).toHaveAttribute('data-phone', 'here');
	await expect(phone('Wildheart')).toHaveAttribute('data-phone', 'none');

	// Away, the moon stays inside its own small disc.
	await bob.context().close();
	await expect(phone('Bob')).toHaveAttribute('data-phone', 'away');
	const moon = phone('Bob').locator('.away');
	const [disc, icon] = await Promise.all([moon.boundingBox(), moon.locator('svg').boundingBox()]);
	expect(icon!.width).toBeLessThan(disc!.width);
});

test('the Storyteller hands over to someone who says yes, and steps down', async ({
	page,
	browser
}, testInfo) => {
	test.setTimeout(90_000);
	const code = await openRoom(page, 'Ann');
	const bob = await joins(browser, testInfo, code, 'Bob');
	// Two people sit over and under the code, which stays in the middle of the table.
	await expect(page.getByTestId('table-seat-1')).toBeVisible();
	const middle = async (testid: string) => {
		const box = await page.getByTestId(testid).boundingBox();
		return box ? box.x + box.width / 2 : NaN;
	};
	await expect
		.poll(async () => Math.abs((await middle('room-code')) - (await middle('table-seat-0'))))
		.toBeLessThan(40); // The copy button sits beside the code.
	await page.getByTestId('room-become').tap();
	await dialog(page, 'Become the Storyteller?').getByRole('button', { name: 'Confirm' }).tap();
	await expect(bob.getByTestId('room-storyteller')).toContainText('Ann');

	const ask = async () => {
		await page.getByRole('tab', { name: 'Players' }).first().tap();
		await page.getByRole('button', { name: 'More for Bob' }).tap();
		await page.getByRole('menuitem', { name: 'Make Storyteller' }).tap();
		await dialog(page, 'Make Bob the Storyteller?').getByRole('button', { name: 'Confirm' }).tap();
	};
	// No is no: Ann keeps the role.
	await ask();
	const asked = dialog(bob, 'Will you be the Storyteller?');
	await asked.getByRole('button', { name: 'Cancel' }).tap();
	await expect(page.getByTestId('room-people')).not.toContainText('Asked');
	await expect(bob.getByTestId('room-storyteller')).toContainText('Ann');
	// Yes hands it over, and Bob may step down again.
	await ask();
	await asked.getByRole('button', { name: 'Confirm' }).tap();
	await expect(bob.getByTestId('room-storyteller')).toContainText('Bob');
	await bob.getByRole('button', { name: 'Step down' }).tap();
	await expect(bob.getByTestId('room-storyteller')).toHaveText('None');
	await expect(bob.getByTestId('room-choose-game')).toBeEnabled();
});

// Trevor, 2026-12-22, picked "Call on Discord": the room's link on every device, and no call here.
// 2026-12-31: it is External, and moving there warns that voice and video in the app close.
// 2027-01-02: a link is optional.
test('the Room talks outside the app, with a link or none, in the game too, and comes back to the app', async ({
	page,
	browser
}, testInfo) => {
	test.setTimeout(90_000);
	const code = await openRoom(page, 'Ann');
	const bob = await joins(browser, testInfo, code, 'Bob');
	// Nobody is asked about a call until whoever runs the room turns one on (2026-12-24).
	await expect(bob.getByTestId('room-call')).toHaveText('None');
	for (const device of [page, bob]) {
		await expect(device.getByTestId('call-mic')).toHaveCount(0);
		await expect(dialog(device, 'Voice and video')).toHaveCount(0);
	}
	await startRoomCall(page);
	for (const device of [page, bob]) await expect(device.getByTestId('call-mic')).toBeVisible();
	await expect(bob.getByTestId('room-call')).toHaveText('In the app');

	const link = 'https://discord.gg/aB3xyz';
	const where = dialog(page, 'Where You Talk');
	const external = where.getByRole('radio', { name: 'External' });
	const form = dialog(page, 'External call');
	const field = form.getByTestId('call-link');
	const closes = form.getByText('This closes everyone’s voice and video in the app.');
	const confirm = form.getByRole('button', { name: 'Confirm' });
	const save = form.getByRole('button', { name: 'Save' });
	// Everyone sees where the call runs; only whoever runs the room picks.
	await bob.getByTestId('room-call-change').tap();
	const theirs = dialog(bob, 'Where You Talk').getByRole('radio', { name: 'External' });
	await expect(theirs).toBeDisabled();
	await bob.keyboard.press('Escape');
	await page.getByTestId('room-call-change').tap();
	const under = where.getByTestId('call-downloads');
	const place = await under.boundingBox();
	await where.getByText('External', { exact: true }).tap();
	await expect(closes).toBeVisible();
	// Backed out of, the call stays as it was.
	await form.getByRole('button', { name: 'Cancel' }).tap();
	await expect(external).not.toBeChecked();
	for (const device of [page, bob]) await expect(device.getByTestId('call-mic')).toBeAttached();
	await where.getByText('External', { exact: true }).tap();
	// A link is never needed (Trevor, 2027-01-02): everyone is told the call is external.
	await confirm.tap();
	await expect(external).toBeChecked();
	await expect(where.getByTestId('call-external')).toContainText('No link');
	expect(await under.boundingBox()).toEqual(place);
	for (const device of [page, bob]) {
		await expect(device.getByTestId('room-call')).toHaveText('External');
		await expect(device.getByTestId('call-outside')).toBeVisible();
		await expect(device.getByTestId('call-discord')).toHaveCount(0);
		await expect(device.getByTestId('call-mic')).toHaveCount(0);
	}
	await where.getByRole('button', { name: 'Add link' }).tap();
	await field.fill('https://example.com/aB3xyz');
	await expect(save).toBeDisabled();
	await field.fill('discord.gg/aB3xyz');
	await save.tap();
	await expect(where.getByTestId('call-external')).toContainText('discord.gg/aB3xyz');
	expect(await under.boundingBox()).toEqual(place);
	// Another link for it closes nothing, so it doesn't warn.
	await where.getByRole('button', { name: 'Change link' }).tap();
	await expect(field).toHaveValue(link);
	await expect(closes).toHaveCount(0);
	await form.getByRole('button', { name: 'Cancel' }).tap();
	await page.keyboard.press('Escape');
	for (const device of [page, bob]) {
		await expect(device.getByTestId('room-call')).toHaveText('External');
		await expect(device.getByTestId('call-discord')).toHaveAttribute('href', link);
		await expect(device.getByTestId('call-outside')).toHaveCount(0);
		await expect(device.getByTestId('call-mic')).toHaveCount(0);
	}

	// A game keeps it.
	await page.getByTestId('room-choose-game').tap();
	const choose = dialog(page, 'Choose game');
	await choose.getByTestId('new-game-category').tap();
	await page.getByRole('option', { name: 'Party games' }).tap();
	await choose.getByTestId('create-game').tap();
	await expect(bob).toHaveURL(new RegExp(`/two-rooms/wildheart-two-cabins#${code}$`));
	for (const device of [page, bob])
		await expect(device.getByTestId('call-discord')).toHaveAttribute('href', link);

	// Back in the app from the game's own call switches.
	await (await toCall(page)).getByText('In the app', { exact: true }).tap();
	for (const device of [page, bob]) {
		await expect(device.getByTestId('call-discord')).toHaveCount(0);
		await expect(device.getByTestId('call-mic').first()).toBeVisible();
	}
});

// Trevor, 2026-12-23: "we could add emoji reactions", in the place of the raised hand.
test('a quick emoji shows on its sender for everyone, then goes', async ({
	page,
	browser
}, testInfo) => {
	test.setTimeout(90_000);
	const code = await openRoom(page, 'Ann');
	const bob = await joins(browser, testInfo, code, 'Bob');
	await startRoomCall(page);
	const button = bob.getByTestId('call-react');
	await expect(button).toBeEnabled();
	const box = (await button.boundingBox())!;
	expect(box.width).toBeGreaterThanOrEqual(44);
	expect(box.height).toBeGreaterThanOrEqual(44);

	await button.tap();
	const picker = dialog(bob, 'React');
	// All in one line, each big enough to press.
	const emoji = picker.getByTestId('chat-reactions').getByRole('button');
	await expect(emoji).toHaveCount(7);
	const tops = await emoji.evaluateAll((all) => all.map((one) => one.getBoundingClientRect().top));
	expect(new Set(tops).size).toBe(1);
	await picker.getByRole('button', { name: 'React with 😂' }).tap();
	await expect(picker).toHaveCount(0);
	const marks = [page, bob].map((device) =>
		device.getByTestId('table-seat-1').getByTestId('reaction-mark')
	);
	for (const mark of marks) await expect(mark).toHaveText('😂');
	for (const mark of marks) await expect(mark).toHaveCount(0, { timeout: 8_000 });
});

test('in person the Room has no call, and a party game starts from it', async ({
	page,
	browser
}, testInfo) => {
	test.setTimeout(90_000);
	const code = await openRoom(page, 'Ann');
	const bob = await joins(browser, testInfo, code, 'Bob');
	await startRoomCall(page);
	const place = page.getByTestId('room-place');
	const ownDevices = page.getByRole('checkbox', { name: 'Players use their own devices' });
	await expect(ownDevices).toBeChecked();
	await expect(ownDevices).toBeDisabled();
	await place.getByText('In person', { exact: true }).tap();
	await expect(ownDevices).toBeEnabled();
	await expect(ownDevices).toBeChecked();
	// Off for everyone, and Random seats with it: people sit where they sit.
	await expect(page.getByRole('checkbox', { name: 'Random seats' })).toBeDisabled();
	await toRoomCall(page);
	await expect(page.getByRole('checkbox', { name: 'Voice', exact: true })).not.toBeChecked();
	await page
		.getByRole('tab', { name: /^(Table|Room)$/ })
		.first()
		.tap();

	// No Storyteller asked for: the app runs it.
	await page.getByTestId('room-choose-game').tap();
	const choose = dialog(page, 'Choose game');
	await choose.getByTestId('new-game-category').tap();
	await page.getByRole('option', { name: 'Party games' }).tap();
	await choose.getByTestId('create-game').tap();
	await expect(page).toHaveURL(/\/two-rooms\/wildheart-two-cabins$/);
	await expect(bob).toHaveURL(new RegExp(`/two-rooms/wildheart-two-cabins#${code}$`));
	for (const name of ['Ann', 'Bob'])
		await expect(page.getByTestId('two-rooms-lobby')).toContainText(name);
});

test('Location comes first, and remembers whether players bring their own devices', async ({
	page
}) => {
	await openRoom(page, 'Ann');
	const place = page.getByTestId('room-place');
	const online = place.getByRole('radio', { name: 'Online' });
	const ownDevices = page.getByRole('checkbox', { name: 'Players use their own devices' });
	const above = await place.boundingBox();
	const game = await page.getByTestId('room-choose-game').boundingBox();
	expect(above!.y + above!.height).toBeLessThanOrEqual(game!.y);

	// One device passed round needs no room, so there is no code to join with.
	await place.getByText('In person', { exact: true }).tap();
	await expect(ownDevices).toBeEnabled();
	await place.getByText('Players use their own devices').tap();
	await expect(ownDevices).not.toBeChecked();
	await expect(page.getByTestId('room-code')).toHaveCount(0);

	// Online, everyone is on their own device; back in person, it is as it was.
	await place.getByText('Online', { exact: true }).tap();
	await expect(online).toBeChecked();
	await expect(ownDevices).toBeChecked();
	await expect(ownDevices).toBeDisabled();
	await expect(page.getByTestId('room-code').first()).toHaveText(/^\s*\d{3} \d{3}\s*$/);
	await place.getByText('In person', { exact: true }).tap();
	await expect(ownDevices).toBeEnabled();
	await expect(ownDevices).not.toBeChecked();
});

test('a game on its own screen goes back to the Room, with it still picked', async ({ page }) => {
	await openRoom(page, 'Ann');
	await page.getByTestId('room-choose-game').tap();
	const choose = dialog(page, 'Choose game');
	await choose.getByTestId('new-game-category').tap();
	await page.getByRole('option', { name: 'Party games' }).tap();
	await choose.getByTestId('create-game').tap();
	await expect(page).toHaveURL(/\/two-rooms\/wildheart-two-cabins$/);
	await page
		.getByRole('navigation', { name: 'Setup', exact: true })
		.getByRole('button', { name: 'Room' })
		.tap();
	await expect(page).toHaveURL(/\/room$/);
	await expect(choose.getByTestId('new-game-category')).toContainText('Party games');
	await choose.getByRole('button', { name: 'Close' }).tap();
	await expect(page.getByTestId('room-status')).toHaveText('1 person');
});

test('closing the Room moves everyone to Join game, which says why and stays', async ({
	page,
	browser
}, testInfo) => {
	const code = await openRoom(page, 'Ann');
	const bob = await joins(browser, testInfo, code, 'Bob');
	await expect(page.getByTestId('room-status')).toHaveText('2 people');
	await closesForEveryone(page, [bob]);
});

// First-time walkthrough (Trevor, 2026-12-23): Create game was two screens down, and nothing
// said how many a game takes.
test('Create game stays in reach in Choose game, which says how many play each game', async ({
	page,
	browser
}, testInfo) => {
	test.setTimeout(90_000);
	const code = await openRoom(page, 'Ann');
	for (const name of ['Bob', 'Cat']) await joins(browser, testInfo, code, name);
	await expect(page.getByTestId('room-status')).toHaveText('3 people');
	await page.getByTestId('room-choose-game').tap();
	const choose = dialog(page, 'Choose game');
	await expect(choose.getByTestId('create-game')).toBeInViewport({ ratio: 1 });
	await choose.getByTestId('new-game-category').tap();
	await page.getByRole('option', { name: 'All games' }).tap();
	const line = (name: string) =>
		choose.getByTestId('new-game-games').locator('.game-line').filter({ hasText: name });
	await expect(line('Imposter')).toContainText('3 to 20');
	// Three people are enough for one and too few for the other.
	await expect(line('Imposter')).not.toHaveClass(/too-few/);
	await expect(line('Leading Question')).toHaveClass(/too-few/);
	await choose.getByRole('heading', { name: 'Script' }).first().scrollIntoViewIfNeeded();
	await expect(choose.getByTestId('create-game')).toBeInViewport({ ratio: 1 });
});
