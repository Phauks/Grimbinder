import {
	expect,
	test,
	type Browser,
	type Locator,
	type Page,
	type TestInfo
} from '@playwright/test';
import jsQR from 'jsqr';
import { closesForEveryone } from './table-rooms.ts';
import { expectAccessible } from './accessible.ts';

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
	await page.getByRole('main').getByRole('link', { name: 'New game' }).tap();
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

test('people gather in the Room, and one of them becomes the Storyteller and starts the game', async ({
	page,
	browser
}, testInfo) => {
	test.setTimeout(120_000);
	const code = await openRoom(page, 'Ann');
	// Online to start with, so the call is on: this device's microphone and camera are here.
	await expect(page.getByTestId('call-controls')).toBeVisible();
	await expect(page.getByTestId('room-place')).toContainText('Online');
	// Share works once the room has its code, and has a name where only its icon shows.
	await expect(page.getByRole('button', { name: 'Share', exact: true }).first()).toBeEnabled();
	await expectAccessible(page);

	const bob = await joins(browser, testInfo, code, 'Bob');
	const cat = await joins(browser, testInfo, code, 'Cat');
	for (const device of [page, bob, cat]) {
		await expect(device.getByTestId('room-status')).toHaveText('3 people');
		for (const [i, name] of ['Ann', 'Bob', 'Cat'].entries())
			await expect(device.getByTestId(`table-seat-${i}`)).toContainText(name);
	}
	// Whoever opened the room chooses the game until there is a Storyteller.
	await expect(page.getByTestId('room-choose-game')).toBeEnabled();
	await expect(bob.getByTestId('room-choose-game')).toBeDisabled();

	await bob.getByTestId('room-become').tap();
	await dialog(bob, 'Become the Storyteller?').getByRole('button', { name: 'Confirm' }).tap();
	for (const device of [page, bob, cat])
		await expect(device.getByTestId('room-storyteller')).toContainText('Bob');
	await expect(bob.getByTestId('room-choose-game')).toBeEnabled();
	// Ann's device stays, as one of the people here.
	await expect(page).toHaveURL(new RegExp(`/room#${code}$`));
	await expect(page.getByTestId('room-choose-game')).toBeDisabled();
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
	await expect(bob.getByTestId('room-game')).toHaveText('Trouble Brewing');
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
test('the Room talks on Discord, in the game too, and comes back to the app', async ({
	page,
	browser
}, testInfo) => {
	test.setTimeout(90_000);
	const code = await openRoom(page, 'Ann');
	const bob = await joins(browser, testInfo, code, 'Bob');
	for (const device of [page, bob]) await expect(device.getByTestId('call-mic')).toBeVisible();
	await expect(bob.getByTestId('room-call')).toHaveText('In app');
	await expect(bob.getByTestId('room-call-change')).toBeDisabled();

	const link = 'https://discord.gg/aB3xyz';
	const change = page.getByTestId('room-call-change');
	const call = dialog(page, 'Call');
	const field = call.getByTestId('call-link');
	const save = call.getByRole('button', { name: 'Save' });
	await change.tap();
	await expect(field).toBeDisabled();
	await call.getByTestId('call-where').tap();
	await page.getByRole('option', { name: 'Discord', exact: true }).tap();
	await field.fill('https://example.com/aB3xyz');
	await expect(save).toBeDisabled();
	await field.fill('discord.gg/aB3xyz');
	await save.tap();
	for (const device of [page, bob]) {
		await expect(device.getByTestId('room-call')).toHaveText('Discord');
		await expect(device.getByTestId('call-discord')).toHaveAttribute('href', link);
		await expect(device.getByTestId('call-mic')).toHaveCount(0);
	}

	// A game keeps it.
	await page.getByTestId('room-choose-game').tap();
	const choose = dialog(page, 'Choose game');
	await choose.getByTestId('new-game-category').tap();
	await page.getByRole('option', { name: 'Party games' }).tap();
	await choose.getByTestId('table-game-create').tap();
	await expect(bob).toHaveURL(new RegExp(`/two-rooms#${code}$`));
	for (const device of [page, bob])
		await expect(device.getByTestId('call-discord')).toHaveAttribute('href', link);

	// Back in the app from the game's own call switches.
	await page.getByTestId('call-place-open').first().tap();
	await call.getByTestId('call-where').tap();
	await page.getByRole('option', { name: 'In app' }).tap();
	await save.tap();
	for (const device of [page, bob]) {
		await expect(device.getByTestId('call-discord')).toHaveCount(0);
		await expect(device.getByTestId('call-mic').first()).toBeVisible();
	}
});

// Trevor, 2026-12-22, picked "Raise a hand": a third button beside the microphone and camera, a
// place in line on the seat and in Players, and whoever runs the room lowers anyone's.
test('people raise a hand to speak, in line, and whoever runs the room lowers one', async ({
	page,
	browser
}, testInfo) => {
	test.setTimeout(90_000);
	const code = await openRoom(page, 'Ann');
	const bob = await joins(browser, testInfo, code, 'Bob');
	const seat = (device: Page, at: number) =>
		device.getByTestId(`table-seat-${at}`).getByTestId('hand-mark');
	const hand = (device: Page) => device.getByTestId('call-hand');
	await expect(hand(page)).toHaveAccessibleName('Ask to speak');
	const box = (await hand(bob).boundingBox())!;
	expect(box.width).toBeGreaterThanOrEqual(44);
	expect(box.height).toBeGreaterThanOrEqual(44);

	await hand(bob).tap();
	await expect(hand(bob)).toHaveAccessibleName('Stop asking to speak');
	for (const device of [page, bob]) await expect(seat(device, 1)).toHaveText('1');
	await hand(page).tap();
	for (const device of [page, bob]) await expect(seat(device, 0)).toHaveText('2');

	// Bob's goes down from Ann's Players, and Ann is next.
	await page.getByRole('tab', { name: 'Players' }).first().tap();
	const people = page.getByTestId('room-person');
	await expect(people.filter({ hasText: 'Bob' }).getByTestId('hand-mark')).toHaveText('1');
	await page.getByRole('button', { name: 'More for Bob' }).tap();
	await page.getByRole('menuitem', { name: 'Lower hand' }).tap();
	await expect(hand(bob)).toHaveAccessibleName('Ask to speak');
	await expect(people.filter({ hasText: 'Ann' }).getByTestId('hand-mark')).toHaveText('1');
	await expect(seat(bob, 1)).toHaveCount(0);
	await expect(seat(bob, 0)).toHaveText('1');
	// And your own, with the same button.
	await hand(page).tap();
	await expect(seat(bob, 0)).toHaveCount(0);
});

test('in person the Room has no call, and a party game starts from it', async ({
	page,
	browser
}, testInfo) => {
	test.setTimeout(90_000);
	const code = await openRoom(page, 'Ann');
	const bob = await joins(browser, testInfo, code, 'Bob');
	const place = page.getByTestId('room-place');
	await place.tap();
	await page.getByRole('option', { name: 'In person with devices' }).tap();
	// Off for everyone, and Random seats with it: people sit where they sit.
	await expect(page.getByRole('checkbox', { name: 'Random seats' })).toBeDisabled();
	// A phone's Call is under Players; beside the table the rail holds every view.
	const call = page.getByRole('tab', { name: /^Call/ });
	if (!(await call.count()))
		await page
			.getByRole('tab', { name: /^Players/ })
			.first()
			.tap();
	await call.tap();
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
	await choose.getByTestId('table-game-create').tap();
	await expect(page).toHaveURL(/\/two-rooms$/);
	await expect(bob).toHaveURL(new RegExp(`/two-rooms#${code}$`));
	for (const name of ['Ann', 'Bob'])
		await expect(page.getByTestId('two-rooms-lobby')).toContainText(name);
});

test('a game on its own screen goes back to the Room, with it still picked', async ({ page }) => {
	await openRoom(page, 'Ann');
	await page.getByTestId('room-choose-game').tap();
	const choose = dialog(page, 'Choose game');
	await choose.getByTestId('new-game-category').tap();
	await page.getByRole('option', { name: 'Party games' }).tap();
	await choose.getByTestId('table-game-create').tap();
	await expect(page).toHaveURL(/\/two-rooms$/);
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
