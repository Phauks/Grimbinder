import { expect, test, type Browser, type Page, type TestInfo } from '@playwright/test';
import { addPlayers, createGame, pickOption } from './new-game.ts';
import { addGameFiles } from './game-files.ts';
import { hostRoom, lookAtCards, phoneJoins } from './table-rooms.ts';

/**
 * Out of Place (Trevor, 2026-12-17, the third of the secret word family), on one phone passed round
 * the table and then laid in the middle: each player sees the place and their role, or that
 * they are the Stranger; the clock runs, whoever answered asks next, and an accusation, the Stranger's
 * guess or the turns of accusing once time is up end the round. The same on each player's own
 * device, where the room keeps the clock and the votes.
 */
const PLAYERS = ['Alex', 'Bea', 'Cal', 'Dee'];

const seat = (page: Page, index: number) => page.getByTestId(`table-seat-${index}`);

interface Saved {
	round: { odd: number; place: string; roles: (string | null)[]; asking: number };
}

async function saved(page: Page): Promise<Saved> {
	return page.evaluate(() =>
		JSON.parse(localStorage.getItem('grim-games:wildheart-out-of-place-game:v1')!)
	);
}

/** New game, the players, then everyone sees their card. */
async function startAndDeal(page: Page): Promise<Saved['round']> {
	await createGame(page, 'Out of Place', /\/place-games\/wildheart-out-of-place$/);
	await addPlayers(page, PLAYERS);
	await page.getByRole('button', { name: 'Start', exact: true }).tap();
	const { round } = await saved(page);
	for (const [seat, name] of PLAYERS.entries()) {
		await expect(page.getByTestId('wildheart-out-of-place')).toContainText(
			new RegExp(`Pass the device to\\s*${name}`)
		);
		const hold = page.getByTestId('word-game-card');
		await hold.dispatchEvent('pointerdown', { pointerId: 1, isPrimary: true });
		await expect(page.getByTestId('word-game-secret')).toHaveText(
			seat === round.odd
				? /You are the\s*Stranger\s*Find out the place/
				: new RegExp(`The place\\s*${round.place}\\s*You are the ${round.roles[seat]}`)
		);
		await hold.dispatchEvent('pointerup', { pointerId: 1, isPrimary: true });
		await page
			.getByRole('button', {
				name: seat === 3 ? 'I’ve seen it, start the questions' : 'I’ve seen it, pass it on'
			})
			.tap();
	}
	await expect(page.getByTestId('wildheart-out-of-place')).toHaveAttribute('data-phase', 'ask');
	return round;
}

test.beforeEach(({ page }) => addGameFiles(page, 'out-of-place'));

test('the clock runs, whoever answered asks next, and a carried accusation catches the Stranger', async ({
	page
}) => {
	const round = await startAndDeal(page);
	const clock = page.getByTestId('wildheart-out-of-place-clock');
	await expect(clock).toHaveText('8:00');
	await page.getByRole('button', { name: 'Start the clock' }).tap();
	await expect(clock).not.toHaveText('8:00');
	const asker = PLAYERS[round.asking];
	await expect(page.getByTestId('wildheart-out-of-place-asking')).toHaveText(asker);
	const answerer = PLAYERS.find((p) => p !== asker)!;
	await seat(page, PLAYERS.indexOf(answerer)).tap();
	await expect(page.getByTestId('wildheart-out-of-place-asking')).toHaveText(answerer);
	// They may not ask straight back.
	await expect(seat(page, round.asking)).toBeDisabled();
	await expect(seat(page, PLAYERS.indexOf(answerer))).toContainText('Asking');

	await page.getByRole('button', { name: 'Accuse' }).tap();
	const spy = PLAYERS[round.odd];
	const accuser = PLAYERS.find((p) => p !== spy)!;
	await seat(page, PLAYERS.indexOf(accuser)).tap();
	await expect(page.getByText(`Choose who ${accuser} accuses.`)).toBeVisible();
	await expect(page.getByRole('button', { name: 'Yes', exact: true })).toBeDisabled();
	await seat(page, round.odd).tap();
	await page.getByRole('button', { name: 'Yes', exact: true }).tap();
	await expect(page.getByTestId('wildheart-out-of-place-outcome')).toHaveText(
		`${spy} was the Stranger, and was caught.`
	);
	await page.getByRole('tab', { name: 'Points', exact: true }).tap();
	const totals = page.getByTestId('wildheart-out-of-place-points').locator('.total');
	await expect(totals).toHaveText(
		PLAYERS.map((p) => (p === spy ? '0' : p === accuser ? '2' : '1'))
	);
});

test('when time runs out each player may accuse in turn; with none carried the Stranger gets away', async ({
	page
}) => {
	const round = await startAndDeal(page);
	// Nearly out of time, as if the round had run on.
	await page.evaluate(() => {
		const key = 'grim-games:wildheart-out-of-place-game:v1';
		const game = JSON.parse(localStorage.getItem(key)!);
		game.round.clock = { left: 1500 };
		localStorage.setItem(key, JSON.stringify(game));
	});
	await page.reload();
	await page.getByRole('button', { name: 'Start the clock' }).tap();
	await expect(page.getByTestId('wildheart-out-of-place')).toHaveAttribute('data-phase', 'final');
	await expect(page.getByText('Time is up.')).toBeVisible();
	for (let turn = 0; turn < PLAYERS.length; turn++) {
		const who = PLAYERS[(round.asking + turn) % PLAYERS.length];
		await expect(
			page.getByText(`${who}, accuse someone, or no one.`, { exact: false })
		).toBeVisible();
		await page.getByRole('button', { name: 'No one, pass it on' }).tap();
	}
	await expect(page.getByTestId('wildheart-out-of-place-outcome')).toHaveText(
		`Time ran out. ${PLAYERS[round.odd]} was the Stranger and got away.`
	);
});

test('the Stranger names the place and scores 4', async ({ page }) => {
	const round = await startAndDeal(page);
	await page.getByRole('button', { name: 'Stranger’s guess' }).tap();
	await pickOption(page, page.getByTestId('wildheart-out-of-place-guess'), round.place);
	await page.getByRole('button', { name: 'Reveal' }).tap();
	await expect(page.getByTestId('wildheart-out-of-place-outcome')).toHaveText(
		`${PLAYERS[round.odd]} was the Stranger and named the place.`
	);
	await page.getByRole('button', { name: 'Next round' }).tap();
	await expect(page.getByTestId('wildheart-out-of-place')).toHaveAttribute('data-phase', 'deal');
});

test('every place is in sight during the questions: under the ring, or a view beside it', async ({
	page
}) => {
	await startAndDeal(page);
	const places = page.getByTestId('wildheart-out-of-place-places');
	const view = page.getByRole('tab', { name: 'Places', exact: true });
	if (await view.isVisible()) await view.tap();
	await expect(places).toBeVisible();
	await expect(places.locator('li')).not.toHaveCount(0);
});

/** Everyone joins the host's room, and each looks at their own card; whose is the Stranger's. */
async function ownDevices(
	page: Page,
	browser: Browser,
	testInfo: TestInfo
): Promise<{ phones: Page[]; spy: number; place: string }> {
	const code = await hostRoom(page, 'Out of Place', 'place-games/wildheart-out-of-place');
	const phones = [page];
	for (const name of ['Bea', 'Cal'])
		phones.push(
			await phoneJoins(browser, testInfo, 'place-games/wildheart-out-of-place', code, name)
		);
	await page.getByRole('button', { name: 'Start', exact: true }).tap();
	const cards = await lookAtCards(phones);
	const spy = cards.findIndex((card) => card.includes('Find out the place'));
	const lines = cards[(spy + 1) % 3].split('\n').map((line) => line.trim());
	const place = lines.filter(Boolean)[1];
	for (const phone of phones)
		await expect(phone.getByTestId('wildheart-out-of-place')).toHaveAttribute('data-phase', 'ask');
	return { phones, spy, place };
}

test('on their own devices the question passes on, and most of the table catches the Stranger', async ({
	page,
	browser
}, testInfo) => {
	test.setTimeout(120_000);
	const { phones, spy } = await ownDevices(page, browser, testInfo);
	// The clock runs by itself once everyone has looked, the same on every device.
	for (const phone of phones)
		await expect(phone.getByTestId('wildheart-out-of-place-clock')).toHaveText(/^7:\d\d$/);
	const answered = phones.map((p) => p.getByRole('button', { name: 'They answered' }));
	const asker = async () => (await Promise.all(answered.map((b) => b.isVisible()))).indexOf(true);
	await expect.poll(asker).toBeGreaterThanOrEqual(0);
	const first = await asker();
	const second = (first + 1) % 3;
	await seat(phones[first], second).tap();
	await answered[first].tap();
	await expect(answered[second]).toBeVisible();
	// Never straight back to whoever asked.
	await seat(phones[second], first).tap();
	await expect(answered[second]).toBeDisabled();

	const [accuser, voter] = [0, 1, 2].filter((i) => i !== spy);
	await seat(phones[accuser], spy).tap();
	await phones[accuser].getByRole('button', { name: 'Accuse', exact: true }).tap();
	await expect(phones[spy].getByTestId('wildheart-out-of-place-accusing')).toHaveText(
		`${PLAYERS[accuser]} says ${PLAYERS[spy]} is the Stranger.`
	);
	await expect(phones[spy].getByRole('button', { name: 'Yes', exact: true })).toHaveCount(0);
	await phones[voter].getByRole('button', { name: 'Yes', exact: true }).tap();
	for (const phone of phones)
		await expect(phone.getByTestId('wildheart-out-of-place-outcome')).toHaveText(
			`${PLAYERS[spy]} was the Stranger, and was caught.`
		);
	await page.getByRole('button', { name: 'Next round' }).tap();
	for (const phone of phones)
		await expect(phone.getByTestId('wildheart-out-of-place')).toHaveAttribute('data-phase', 'deal');
});

test('on their own devices the Stranger names the place from their own card', async ({
	page,
	browser
}, testInfo) => {
	test.setTimeout(120_000);
	const { phones, spy, place } = await ownDevices(page, browser, testInfo);
	const phone = phones[spy];
	const card = phone.getByRole('button', { name: 'Your card' });
	const know = phone.getByRole('button', { name: 'I know the place' });
	await expect(card.or(know)).toBeVisible();
	if (await card.isVisible()) await card.tap();
	await know.tap();
	const other = phones[(spy + 1) % 3];
	await expect(
		other.getByText(`${PLAYERS[spy]} is the Stranger, and is naming the place.`)
	).toBeVisible();
	await pickOption(phone, phone.getByTestId('wildheart-out-of-place-guess'), place);
	await phone.getByRole('button', { name: 'Reveal' }).tap();
	await expect(other.getByTestId('wildheart-out-of-place-outcome')).toHaveText(
		`${PLAYERS[spy]} was the Stranger and named the place.`
	);
});
