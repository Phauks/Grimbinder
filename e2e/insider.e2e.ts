import { expect, test, type Page } from '@playwright/test';
import { addPlayers, createGame } from './new-game.ts';

/**
 * Insider (Trevor, 2026-12-17, the fourth of the secret word family), on one phone passed round
 * the table and then laid in the middle: each player sees their role, the Master and the
 * Insider the word too; the table questions the Master on a clock, and once someone finds the
 * word the phone records the vote on them, then who the table points at.
 */
const PLAYERS = ['Alex', 'Bea', 'Cal', 'Dee', 'Eli'];

const seat = (page: Page, index: number) => page.getByTestId(`table-seat-${index}`);

interface Saved {
	round: { master: number; insider: number; word: string };
}

async function saved(page: Page): Promise<Saved> {
	return page.evaluate(() => JSON.parse(localStorage.getItem('grim-games:insider-game:v1')!));
}

async function startAndDeal(page: Page): Promise<Saved['round']> {
	await createGame(page, 'Insider (Beta)', /\/insider$/);
	await addPlayers(page, PLAYERS);
	await page.getByRole('button', { name: 'Start', exact: true }).tap();
	const { round } = await saved(page);
	for (const [seat, name] of PLAYERS.entries()) {
		await expect(page.getByTestId('insider')).toContainText(
			new RegExp(`Pass the phone to\\s*${name}`)
		);
		const hold = page.getByTestId('word-game-card');
		await hold.dispatchEvent('pointerdown', { pointerId: 1, isPrimary: true });
		await expect(page.getByTestId('word-game-secret')).toHaveText(
			seat === round.master
				? new RegExp(`You are the\\s*Master\\s*The word\\s*${round.word}`)
				: seat === round.insider
					? new RegExp(`You are the\\s*Insider\\s*The word\\s*${round.word}`)
					: /^\s*You are the\s*Common\s*$/
		);
		await hold.dispatchEvent('pointerup', { pointerId: 1, isPrimary: true });
		await page
			.getByRole('button', { name: seat === 4 ? 'Seen, on to the questions' : 'Seen, pass it on' })
			.tap();
	}
	await expect(page.getByTestId('insider')).toHaveAttribute('data-phase', 'ask');
	return round;
}

test('a Common finds the word, is cleared, and the table points at the Insider', async ({
	page
}) => {
	const round = await startAndDeal(page);
	await expect(page.getByTestId('insider-clock')).toHaveText('5:00');
	await page.getByRole('button', { name: 'Start the clock' }).tap();
	const finder = PLAYERS.find((_, seat) => seat !== round.master && seat !== round.insider)!;
	await expect(seat(page, round.master)).toBeDisabled();
	await seat(page, PLAYERS.indexOf(finder)).tap();
	await page.getByRole('button', { name: 'Found it' }).tap();
	await expect(page.getByText(`${finder} found the word.`, { exact: false })).toBeVisible();
	await page.getByRole('button', { name: 'No', exact: true }).tap();
	await expect(page.getByText(`On a tie, ${finder} decides.`)).toBeVisible();
	const insider = PLAYERS[round.insider];
	await expect(seat(page, PLAYERS.indexOf(finder))).toBeDisabled();
	await seat(page, round.insider).tap();
	await page.getByRole('button', { name: 'Reveal' }).tap();
	await expect(page.getByTestId('insider-outcome')).toHaveText(
		`${insider} was the Insider, and was caught.`
	);
	await page.getByRole('button', { name: 'Next round' }).tap();
	expect((await saved(page)).round.master).toBe((round.master + 1) % PLAYERS.length);
});

test('when time runs out before anyone finds the word, everyone loses', async ({ page }) => {
	const round = await startAndDeal(page);
	await page.evaluate(() => {
		const key = 'grim-games:insider-game:v1';
		const game = JSON.parse(localStorage.getItem(key)!);
		game.round.clock = { left: 1500 };
		localStorage.setItem(key, JSON.stringify(game));
	});
	await page.reload();
	await page.getByRole('button', { name: 'Start the clock' }).tap();
	await expect(page.getByTestId('insider-outcome')).toHaveText(
		`Time ran out before anyone found ${round.word}. Everyone loses.`
	);
});
