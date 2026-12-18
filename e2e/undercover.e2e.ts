import { expect, test, type Page } from '@playwright/test';
import { chooseGame } from './new-game.ts';

/**
 * Undercover (Trevor, 2026-12-17, the second of the secret word family), on one phone passed
 * round the table: chosen from New game's Game drop-down, each player holds to see a word
 * without being told which one, the clues go round everyone still in, and the table votes one
 * player out each round until a side has won.
 */
const PLAYERS = ['Alex', 'Bea', 'Cal', 'Dee', 'Eli'];

interface Saved {
	round: { roles: string[]; civilianWord: string; undercoverWord: string; first: number };
}

async function startUndercover(page: Page, mrWhite: boolean): Promise<void> {
	await page.goto('/new');
	await chooseGame(page, 'Undercover (Beta)');
	await expect(page.getByTestId('script-collection')).toHaveCount(0);
	const create = page.getByRole('button', { name: 'Create game' });
	const names = page.getByTestId('word-game-players').getByRole('textbox');
	for (let i = 4; i < PLAYERS.length; i++)
		await page.getByRole('button', { name: 'Add player' }).tap();
	for (const [i, name] of PLAYERS.entries()) await names.nth(i).fill(name);
	if (mrWhite) await page.getByText('Mr. White', { exact: true }).tap();
	await expect(page.getByTestId('word-game-problem')).toHaveText('');
	await create.tap();
	await expect(page).toHaveURL(/\/undercover$/);
}

async function saved(page: Page): Promise<Saved> {
	return page.evaluate(() => JSON.parse(localStorage.getItem('grim-games:undercover-game:v1')!));
}

/** Each player sees their own card: a word, never which word, or Mr. White. */
async function deal(page: Page): Promise<void> {
	const { round } = await saved(page);
	for (const [seat, name] of PLAYERS.entries()) {
		await expect(page.getByTestId('undercover')).toContainText(
			new RegExp(`Pass the phone to\\s*${name}`)
		);
		const hold = page.getByTestId('word-game-card');
		await hold.dispatchEvent('pointerdown', { pointerId: 1, isPrimary: true });
		const role = round.roles[seat];
		await expect(page.getByTestId('word-game-secret')).toHaveText(
			role === 'mr-white'
				? /You are the\s*Mr\. White/
				: new RegExp(
						`Your secret word\\s*${role === 'undercover' ? round.undercoverWord : round.civilianWord}`
					)
		);
		await hold.dispatchEvent('pointerup', { pointerId: 1, isPrimary: true });
		await page
			.getByRole('button', {
				name: seat === PLAYERS.length - 1 ? 'Seen, start the clues' : 'Seen, pass it on'
			})
			.tap();
	}
}

/** Every player still in gives one clue, then the vote. */
async function clues(page: Page, count: number): Promise<void> {
	await expect(page.getByTestId('undercover')).toHaveAttribute('data-phase', 'clues');
	for (let clue = 0; clue < count - 1; clue++)
		await page.getByRole('button', { name: 'Next player' }).tap();
	await page.getByRole('button', { name: 'Last clue, on to the vote' }).tap();
	await expect(page.getByTestId('undercover')).toHaveAttribute('data-phase', 'vote');
}

async function voteOut(page: Page, name: string | null): Promise<void> {
	await page
		.getByRole('radiogroup')
		.getByText(name ?? 'No one, the vote tied', { exact: true })
		.tap();
	await page.getByRole('button', { name: 'Vote them out' }).tap();
}

test('a tied vote puts no one out; voting out a Civilian, then the Undercover, wins it for the Civilians', async ({
	page
}) => {
	await startUndercover(page, false);
	await deal(page);
	const { round } = await saved(page);
	const undercover = PLAYERS[round.roles.indexOf('undercover')];
	const civilian = PLAYERS[round.roles.indexOf('civilian')];
	await clues(page, 5);
	await voteOut(page, null);
	await expect(page.getByTestId('undercover-out')).toHaveText('The vote tied. No one is out.');
	await page.getByRole('button', { name: 'Next clue round' }).tap();
	await clues(page, 5);
	await voteOut(page, civilian);
	await expect(page.getByTestId('undercover-out')).toHaveText(`${civilian} was a Civilian.`);
	await page.getByRole('button', { name: 'Next clue round' }).tap();
	// The player out stays in the list, marked Out, and gives no clue.
	await expect(page.getByTestId('word-game-turns')).toContainText('Out');
	await clues(page, 4);
	await voteOut(page, undercover);
	await expect(page.getByTestId('undercover-winner')).toHaveText('The Civilians win.');
	await expect(page.getByTestId('undercover-roles')).toContainText(
		`${undercover} was the Undercover.`
	);
	await page.reload();
	await expect(page.getByTestId('undercover-winner')).toHaveText('The Civilians win.');
});

test('Mr. White, voted out, guesses the word aloud and wins with it', async ({ page }) => {
	await startUndercover(page, true);
	await deal(page);
	const { round } = await saved(page);
	const mrWhite = PLAYERS[round.roles.indexOf('mr-white')];
	await clues(page, 5);
	await voteOut(page, mrWhite);
	await expect(page.getByText(`${mrWhite} was Mr. White.`)).toBeVisible();
	await expect(page.getByTestId('undercover-word')).toHaveText('');
	await page.getByRole('button', { name: 'Show the word' }).tap();
	await expect(page.getByTestId('undercover-word')).toHaveText(
		`The word was ${round.civilianWord}.`
	);
	await page.getByRole('button', { name: 'Guessed it' }).tap();
	await expect(page.getByTestId('undercover-winner')).toHaveText(
		'Mr. White guessed the word and wins.'
	);
	await page.getByRole('button', { name: 'Next round' }).tap();
	await expect(page.getByTestId('undercover')).toHaveAttribute('data-phase', 'deal');
});
