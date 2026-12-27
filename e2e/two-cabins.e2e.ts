import { expect, test, type Browser, type Page, type TestInfo } from '@playwright/test';
import { chooseGame } from './new-game.ts';
import { addGameFiles } from './game-files.ts';

/**
 * Two Cabins on each player's own phone (Trevor, 2026-12-18: picked "Each player's
 * phone"). New game only picks the game; its own screen opens the room, takes the rounds and
 * their lengths, gathers the players who join, and plays three rounds: leaders chosen, the
 * clock run out, hostages picked and swapped, and every card shown at the end. What the rules
 * decide is checked in src/lib/core/two-rooms/two-rooms.test.ts; this checks the screens.
 */
const PHONES = ['Bea', 'Cal', 'Dee', 'Eli', 'Fay'];

async function hostGame(page: Page): Promise<string> {
	await page.goto('/new');
	await chooseGame(page, 'Two Cabins');
	// Nothing to set up on New game: the game's own screen does that.
	await expect(page.getByTestId('script-collection')).toHaveCount(0);
	await expect(page.getByTestId('two-rooms-rounds')).toHaveCount(0);
	await page.getByRole('button', { name: 'Create game' }).tap();
	await expect(page).toHaveURL(/\/two-rooms\/wildheart-two-cabins$/);
	await expect(page.getByTestId('room-code')).toHaveText(/^\d{3} \d{3}$/);
	await join(page, 'Alex');
	return (await page.getByTestId('room-code').textContent())!.replace(/\s/g, '');
}

async function join(phone: Page, name: string): Promise<void> {
	await phone.getByRole('textbox', { name: 'Your name' }).fill(name);
	await phone.getByRole('button', { name: 'Join', exact: true }).tap();
	await expect(phone.getByTestId('two-rooms-lobby')).toContainText(name);
}

async function phoneJoins(browser: Browser, testInfo: TestInfo, code: string, name: string) {
	const phone = await (await browser.newContext({ ...testInfo.project.use })).newPage();
	// Join game's code takes the phone to the game's own screen.
	await phone.goto(`/join/${code}`);
	await expect(phone).toHaveURL(new RegExp(`/two-rooms/wildheart-two-cabins#${code}$`));
	await join(phone, name);
	return phone;
}

/** The seat this player has in the ring on this phone: only their own room sits in it. */
const seatOf = (phone: Page, name: string) =>
	phone.locator('[data-testid^="table-seat-"]').filter({ hasText: name });

/** The room this phone's top line says it is in, 1 or 2. */
async function roomOf(phone: Page): Promise<number> {
	const status = await phone.getByTestId('two-rooms-status').textContent();
	return Number(/Room (\d)/.exec(status!)![1]);
}

test.beforeEach(({ page }) => addGameFiles(page, 'two-cabins'));

test('the host sets up on the game’s own screen and the phones play three rounds', async ({
	page,
	browser
}, testInfo) => {
	// Six phones and three timed rounds: slower than most tests on a busy runner.
	test.setTimeout(180_000);
	const code = await hostGame(page);
	const phones = [page];
	for (const name of PHONES) phones.push(await phoneJoins(browser, testInfo, code, name));
	const names = ['Alex', ...PHONES];
	for (const name of names) await expect(page.getByTestId('two-rooms-lobby')).toContainText(name);

	// Any round length the host likes (Trevor, 2026-12-18); the rulebook's are the defaults.
	const lengths = page.getByRole('textbox', { name: /^Round \d/ });
	await expect(lengths).toHaveCount(3);
	await expect(lengths.nth(0)).toHaveValue('3:00');
	await lengths.nth(0).fill('0:05');
	await expect(page.getByTestId('word-game-problem')).toHaveText(
		'Each round needs between 10 seconds and 60 minutes.'
	);
	for (const i of [0, 1, 2]) await lengths.nth(i).fill('0:10');
	await expect(page.getByTestId('word-game-problem')).toHaveText('');
	await page.getByRole('button', { name: 'Start', exact: true }).tap();

	// Every phone has a card to hold and a room; nobody else's card is on it.
	for (const phone of phones) {
		await expect(phone.getByTestId('two-rooms')).toHaveAttribute('data-phase', 'ready');
		await expect(phone.locator('[data-testid^="table-seat-"]')).toHaveCount(3);
	}
	const rooms = await Promise.all(phones.map(roomOf));
	const byRoom = [1, 2].map((r) => phones.flatMap((p, i) => (rooms[i] === r ? [i] : [])));

	// In each room another player names the first leader; leaders are never hostages, so they stay.
	const leaders = byRoom.map((seats) => seats[1]);
	for (const [r, seats] of byRoom.entries()) {
		const phone = phones[seats[0]];
		await expect(phone.getByTestId('two-rooms-line')).toHaveText('Choose who leads this room.');
		await expect(seatOf(phone, names[seats[0]])).toBeDisabled();
		await seatOf(phone, names[leaders[r]]).tap();
		await expect(seatOf(phone, names[leaders[r]])).toContainText('Leader');
	}

	for (const round of [1, 2, 3]) {
		if (round === 1) {
			await page.getByRole('button', { name: 'Start round 1' }).tap();
			// A player holds their card up to someone: the whole screen is the card, till Hide.
			await phones[1].getByRole('button', { name: 'Show card' }).tap();
			await expect(phones[1].getByTestId('two-rooms')).toHaveAttribute('data-phase', 'showing');
			await phones[1].getByRole('button', { name: 'Hide' }).tap();
			// Pointing at a new leader is a tap on their seat, and everyone in the room sees it.
			const [pointer, , aim] = byRoom[0];
			await seatOf(phones[pointer], names[aim]).tap();
			await expect(seatOf(phones[aim], names[aim])).toContainText('Pointing: 1');
			await seatOf(phones[pointer], names[aim]).tap();
			await expect(seatOf(phones[aim], names[aim])).not.toContainText('Pointing');
		}
		for (const phone of phones)
			await expect(phone.getByTestId('two-rooms-status')).toContainText(`Round ${round} of 3`);
		// The clock runs out on its own; each leader picks one hostage.
		for (const leader of leaders) {
			const phone = phones[leader];
			await expect(phone.getByTestId('two-rooms')).toHaveAttribute('data-phase', 'pick', {
				timeout: 20_000
			});
			await expect(phone.getByText('Pick hostages: 1', { exact: true })).toBeVisible();
			await phone.locator('[data-testid^="table-seat-"]:enabled').first().tap();
		}
		// The other room sending first leaves this leader's pick alone.
		for (const leader of leaders)
			await phones[leader].getByRole('button', { name: 'Send hostages' }).tap();
		// Both leaders meet in the hallway: each sees both rooms' hostages, and swaps.
		for (const leader of leaders) {
			const phone = phones[leader];
			await expect(phone.getByTestId('two-rooms')).toHaveAttribute('data-phase', 'swap');
			await expect(phone.getByTestId('two-rooms-sends-1').getByTestId('player-badge')).toHaveCount(
				1
			);
			await expect(phone.getByTestId('two-rooms-sends-2').getByTestId('player-badge')).toHaveCount(
				1
			);
			await phone.getByRole('button', { name: 'Hostages swapped' }).tap();
		}
	}

	// Every card is shown at the end, with who won.
	for (const phone of phones) {
		await expect(phone.getByTestId('two-rooms')).toHaveAttribute('data-phase', 'done');
		await expect(phone.getByTestId('two-rooms-winner')).toHaveText(/^(Blue|Red) team wins$/);
		await expect(phone.getByTestId('two-rooms-results').getByRole('row')).toHaveCount(6);
	}
	await expect(page.getByTestId('two-rooms-results')).toContainText('Saloon Owner');
	await expect(page.getByTestId('two-rooms-results')).toContainText('Dynamiter');
	// The host starts again from the lobby.
	await page.getByRole('button', { name: 'New game' }).tap();
	await expect(page.getByTestId('two-rooms-lobby')).toContainText('Bea');
});
