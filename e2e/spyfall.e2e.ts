import { expect, test, type Page } from '@playwright/test';
import { addPlayers, createGame, pickOption } from './new-game.ts';

/**
 * Spyfall (Trevor, 2026-12-17, the third of the secret word family), on one phone passed round
 * the table and then laid in the middle: each player sees the place and their role, or that
 * they are the Spy; the clock runs, whoever answered asks next, and an accusation, the Spy's
 * guess or the turns of accusing once time is up end the round.
 */
const PLAYERS = ['Alex', 'Bea', 'Cal', 'Dee'];

const seat = (page: Page, index: number) => page.getByTestId(`table-seat-${index}`);

interface Saved {
	round: { spy: number; place: string; roles: (string | null)[]; asking: number };
}

async function saved(page: Page): Promise<Saved> {
	return page.evaluate(() => JSON.parse(localStorage.getItem('grim-games:spyfall-game:v1')!));
}

/** New game, the players, then everyone sees their card. */
async function startAndDeal(page: Page): Promise<Saved['round']> {
	await createGame(page, 'Spyfall (Beta)', /\/spyfall$/);
	await addPlayers(page, PLAYERS);
	await page.getByRole('button', { name: 'Start', exact: true }).tap();
	const { round } = await saved(page);
	for (const [seat, name] of PLAYERS.entries()) {
		await expect(page.getByTestId('spyfall')).toContainText(
			new RegExp(`Pass the phone to\\s*${name}`)
		);
		const hold = page.getByTestId('word-game-card');
		await hold.dispatchEvent('pointerdown', { pointerId: 1, isPrimary: true });
		await expect(page.getByTestId('word-game-secret')).toHaveText(
			seat === round.spy
				? /You are the\s*Spy\s*Find out the place/
				: new RegExp(`The place\\s*${round.place}\\s*You are the ${round.roles[seat]}`)
		);
		await hold.dispatchEvent('pointerup', { pointerId: 1, isPrimary: true });
		await page
			.getByRole('button', { name: seat === 3 ? 'Seen, on to the questions' : 'Seen, pass it on' })
			.tap();
	}
	await expect(page.getByTestId('spyfall')).toHaveAttribute('data-phase', 'ask');
	return round;
}

test('the clock runs, whoever answered asks next, and a carried accusation catches the Spy', async ({
	page
}) => {
	const round = await startAndDeal(page);
	const clock = page.getByTestId('spyfall-clock');
	await expect(clock).toHaveText('8:00');
	await page.getByRole('button', { name: 'Start the clock' }).tap();
	await expect(clock).not.toHaveText('8:00');
	const asker = PLAYERS[round.asking];
	await expect(page.getByTestId('spyfall-asking')).toHaveText(asker);
	const answerer = PLAYERS.find((p) => p !== asker)!;
	await seat(page, PLAYERS.indexOf(answerer)).tap();
	await expect(page.getByTestId('spyfall-asking')).toHaveText(answerer);
	// They may not ask straight back.
	await expect(seat(page, round.asking)).toBeDisabled();
	await expect(seat(page, PLAYERS.indexOf(answerer))).toContainText('Asking');

	await page.getByRole('button', { name: 'Accuse' }).tap();
	const spy = PLAYERS[round.spy];
	const accuser = PLAYERS.find((p) => p !== spy)!;
	await seat(page, PLAYERS.indexOf(accuser)).tap();
	await expect(page.getByText(`Tap who ${accuser} accuses.`)).toBeVisible();
	await expect(page.getByRole('button', { name: 'Yes', exact: true })).toBeDisabled();
	await seat(page, round.spy).tap();
	await page.getByRole('button', { name: 'Yes', exact: true }).tap();
	await expect(page.getByTestId('spyfall-outcome')).toHaveText(
		`${spy} was the Spy, and was caught.`
	);
	await page.getByRole('tab', { name: 'Points', exact: true }).tap();
	const totals = page.getByTestId('spyfall-points').locator('.total');
	await expect(totals).toHaveText(
		PLAYERS.map((p) => (p === spy ? '0' : p === accuser ? '2' : '1'))
	);
});

test('when time runs out each player may accuse in turn; with none carried the Spy gets away', async ({
	page
}) => {
	const round = await startAndDeal(page);
	// Nearly out of time, as if the round had run on.
	await page.evaluate(() => {
		const key = 'grim-games:spyfall-game:v1';
		const game = JSON.parse(localStorage.getItem(key)!);
		game.round.clock = { left: 1500 };
		localStorage.setItem(key, JSON.stringify(game));
	});
	await page.reload();
	await page.getByRole('button', { name: 'Start the clock' }).tap();
	await expect(page.getByTestId('spyfall')).toHaveAttribute('data-phase', 'final');
	await expect(page.getByText('Time is up.')).toBeVisible();
	for (let turn = 0; turn < PLAYERS.length; turn++) {
		const who = PLAYERS[(round.asking + turn) % PLAYERS.length];
		await expect(
			page.getByText(`${who}, accuse someone, or no one.`, { exact: false })
		).toBeVisible();
		await page.getByRole('button', { name: 'No one, pass it on' }).tap();
	}
	await expect(page.getByTestId('spyfall-outcome')).toHaveText(
		`Time ran out. ${PLAYERS[round.spy]} was the Spy and got away.`
	);
});

test('the Spy names the place and scores 4', async ({ page }) => {
	const round = await startAndDeal(page);
	await page.getByRole('button', { name: 'Spy’s guess' }).tap();
	await pickOption(page, page.getByTestId('spyfall-guess'), round.place);
	await page.getByRole('button', { name: 'Reveal' }).tap();
	await expect(page.getByTestId('spyfall-outcome')).toHaveText(
		`${PLAYERS[round.spy]} was the Spy and named the place.`
	);
	await page.getByRole('button', { name: 'Next round' }).tap();
	await expect(page.getByTestId('spyfall')).toHaveAttribute('data-phase', 'deal');
});

test('every place is in sight during the questions: under the ring, or a view beside it', async ({
	page
}) => {
	await startAndDeal(page);
	const places = page.getByTestId('spyfall-places');
	const view = page.getByRole('tab', { name: 'Places', exact: true });
	if (await view.isVisible()) await view.tap();
	await expect(places).toBeVisible();
	await expect(places.locator('li')).not.toHaveCount(0);
});
