import { expect, test, type Page } from '@playwright/test';
import { chooseGame } from './new-game.ts';

/**
 * Werewords (Trevor, 2026-12-17, the fifth of the secret word family), on one phone passed round
 * the table and then kept by the Mayor as the answer board: each player sees their secret role,
 * the Mayor, the Seer and the werewolf the word too; the Mayor answers from a limited stock on
 * the day clock; then the werewolves hunt the Seer, or the table hunts a werewolf.
 */
const PLAYERS = ['Alex', 'Bea', 'Cal', 'Dee', 'Eli'];
const KEY = 'grim-games:werewords-game:v1';

interface Saved {
	round: { mayor: number; seer: number; werewolves: number[]; word: string };
}

async function saved(page: Page): Promise<Saved> {
	return page.evaluate((key) => JSON.parse(localStorage.getItem(key)!), KEY);
}

async function startAndDeal(page: Page): Promise<Saved['round']> {
	await page.goto('/new');
	await chooseGame(page, 'Werewords (Beta)');
	await page.getByRole('button', { name: 'Add player' }).tap();
	const names = page.getByTestId('word-game-players').getByRole('textbox');
	for (const [i, name] of PLAYERS.entries()) await names.nth(i).fill(name);
	await page.getByRole('button', { name: 'Create game' }).tap();
	await expect(page).toHaveURL(/\/werewords$/);
	const { round } = await saved(page);
	for (const [seat, name] of PLAYERS.entries()) {
		await expect(page.getByTestId('werewords')).toContainText(
			new RegExp(`Pass the phone to\\s*${name}`)
		);
		const hold = page.getByTestId('word-game-card');
		await hold.dispatchEvent('pointerdown', { pointerId: 1, isPrimary: true });
		const secret = page.getByTestId('word-game-secret');
		const role =
			seat === round.seer ? 'Seer' : round.werewolves.includes(seat) ? 'Werewolf' : 'Villager';
		const knows = seat === round.mayor || role !== 'Villager';
		await expect(secret).toContainText(seat === round.mayor ? `Mayor` : role);
		await expect(secret).toContainText(role);
		if (knows) await expect(secret).toContainText(round.word);
		else await expect(secret).not.toContainText('The word');
		await hold.dispatchEvent('pointerup', { pointerId: 1, isPrimary: true });
		await page
			.getByRole('button', { name: seat === 4 ? 'Seen, on to the questions' : 'Seen, pass it on' })
			.tap();
	}
	await expect(page.getByTestId('werewords')).toHaveAttribute('data-phase', 'ask');
	return round;
}

test('the Mayor answers from the board, the word is found and the werewolves miss the Seer', async ({
	page
}) => {
	const round = await startAndDeal(page);
	await expect(page.getByTestId('werewords-clock')).toHaveText('4:00');
	await page.getByRole('button', { name: 'Start the clock' }).tap();
	const board = page.getByTestId('werewords-board');
	await board.getByRole('button', { name: 'Yes', exact: true }).tap();
	await board.getByRole('button', { name: 'No', exact: true }).tap();
	await expect(page.getByTestId('werewords-yes-no')).toHaveText('34');
	await board.getByRole('button', { name: /^So close/ }).tap();
	await expect(board.getByRole('button', { name: /^So close/ })).toBeDisabled();
	await page.getByRole('button', { name: 'Correct' }).tap();
	await expect(page.getByText(`${round.word} was found.`, { exact: false })).toBeVisible();
	const wrong = PLAYERS.find((_, seat) => seat !== round.mayor && seat !== round.seer)!;
	await page.getByRole('radiogroup').getByText(wrong, { exact: true }).tap();
	await page.getByRole('button', { name: 'Reveal' }).tap();
	await expect(page.getByTestId('werewords-outcome')).toHaveText(
		`The werewolves named ${wrong}, not the Seer. The village wins.`
	);
	await page.getByRole('button', { name: 'Next round' }).tap();
	expect((await saved(page)).round.mayor).toBe((round.mayor + 1) % PLAYERS.length);
});

test('when time runs out, the table points at the werewolf and catches them', async ({ page }) => {
	const round = await startAndDeal(page);
	await page.evaluate((key) => {
		const game = JSON.parse(localStorage.getItem(key)!);
		game.round.clock = { left: 1500 };
		localStorage.setItem(key, JSON.stringify(game));
	}, KEY);
	await page.reload();
	await page.getByRole('button', { name: 'Start the clock' }).tap();
	await expect(page.getByText('Time is up.')).toBeVisible();
	const werewolf = PLAYERS[round.werewolves[0]];
	await page.getByRole('radiogroup').getByText(werewolf, { exact: true }).tap();
	await page.getByRole('button', { name: 'Reveal' }).tap();
	await expect(page.getByTestId('werewords-outcome')).toHaveText(
		`${werewolf} was a werewolf. The village wins.`
	);
});
