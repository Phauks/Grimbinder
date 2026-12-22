import { expect, test, type Page } from '@playwright/test';
import { addPlayers, createGame } from './new-game.ts';
import { hostRoom, lookAtCards, phoneJoins } from './table-rooms.ts';

/**
 * Undercover (Trevor, 2026-12-17, the second of the secret word family), on one phone passed
 * round the table and on each player's own device: chosen from New game's Game drop-down, each player holds to see a word
 * without being told which one, the clues go round everyone still in, and the table votes one
 * player out each round, a tap on their seat, until a side has won.
 */
const PLAYERS = ['Alex', 'Bea', 'Cal', 'Dee', 'Eli'];

const seat = (page: Page, index: number) => page.getByTestId(`table-seat-${index}`);

interface Saved {
	round: { roles: string[]; civilianWord: string; undercoverWord: string; first: number };
}

async function startUndercover(page: Page, mrWhite: boolean): Promise<void> {
	await createGame(page, 'Undercover (Beta)', /\/undercover$/);
	await addPlayers(page, PLAYERS);
	if (mrWhite) await page.getByText('Mr. White', { exact: true }).tap();
	await expect(page.getByTestId('word-game-problem')).toHaveText('');
	await page.getByRole('button', { name: 'Start', exact: true }).tap();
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
	if (name === null) await page.getByText('No one, the vote tied', { exact: true }).tap();
	else await seat(page, PLAYERS.indexOf(name)).tap();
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
	// The player out keeps their seat, marked Out, and gives no clue.
	const out = seat(page, PLAYERS.indexOf(civilian));
	await expect(out).toContainText('Out');
	await clues(page, 4);
	await expect(out).toBeDisabled();
	await voteOut(page, undercover);
	await expect(page.getByTestId('undercover-winner')).toHaveText('The Civilians win.');
	await expect(seat(page, PLAYERS.indexOf(undercover))).toContainText('Undercover');
	await page.reload();
	await expect(page.getByTestId('undercover-winner')).toHaveText('The Civilians win.');
});

test('Mr. White, voted out, types a guess and wins with it', async ({ page }) => {
	await startUndercover(page, true);
	await deal(page);
	const { round } = await saved(page);
	const mrWhite = PLAYERS[round.roles.indexOf('mr-white')];
	await clues(page, 5);
	await voteOut(page, mrWhite);
	await expect(page.getByTestId('undercover-out')).toHaveText(`${mrWhite} was Mr. White.`);
	await page.getByTestId('undercover-my-guess').fill(round.civilianWord.toUpperCase());
	await page.getByRole('button', { name: 'Guess', exact: true }).tap();
	await expect(page.getByTestId('undercover-winner')).toHaveText(
		'Mr. White guessed the word and wins.'
	);
	await page.getByRole('button', { name: 'Next round' }).tap();
	await expect(page.getByTestId('undercover')).toHaveAttribute('data-phase', 'deal');
});

test("Mr. White's wrong guess never shows the word to a table still playing", async ({ page }) => {
	await startUndercover(page, true);
	await deal(page);
	const { round } = await saved(page);
	const mrWhite = PLAYERS[round.roles.indexOf('mr-white')];
	await clues(page, 5);
	await voteOut(page, mrWhite);
	await page.getByTestId('undercover-my-guess').fill('Nonsense');
	await page.getByRole('button', { name: 'Guess', exact: true }).tap();
	await expect(page.getByTestId('undercover-guessed')).toHaveText(
		`${mrWhite} said Nonsense. That isn’t the word.`
	);
	await expect(page.getByTestId('undercover')).not.toContainText(round.civilianWord);
	await page.getByRole('button', { name: 'Next clue round' }).tap();
	await clues(page, 4);
});

test('each player plays on their own device: a word each, clues in turn, votes at once', async ({
	page,
	browser
}, testInfo) => {
	test.setTimeout(120_000);
	const code = await hostRoom(page, 'Undercover (Beta)', 'undercover');
	const phones = [page];
	for (const name of ['Bea', 'Cal'])
		phones.push(await phoneJoins(browser, testInfo, 'undercover', code, name));
	await page.getByRole('button', { name: 'Start', exact: true }).tap();

	// Each sees a word, never which word it is: two share one, the Undercover has a near one.
	const cards = await lookAtCards(phones);
	for (const card of cards) expect(card).toContain('Your secret word');
	const words = cards.map((card) => card.replace('Your secret word', '').trim());
	const odd = words.findIndex((word) => words.filter((w) => w === word).length === 1);
	expect(new Set(words).size).toBe(2);

	let last = -1;
	for (let clue = 0; clue < 3; clue++) {
		const said = phones.map((p) => p.getByRole('button', { name: 'I’ve said it' }));
		const turn = async () => (await Promise.all(said.map((b) => b.isEnabled()))).indexOf(true);
		await expect.poll(async () => ![-1, last].includes(await turn())).toBe(true);
		last = await turn();
		await expect(phones[(last + 1) % 3].getByTestId('undercover-now')).toHaveText(PLAYERS[last]);
		await said[last].tap();
	}

	for (const [i, phone] of phones.entries()) {
		await expect(phone.getByTestId('undercover')).toHaveAttribute('data-phase', 'vote');
		await expect(seat(phone, i)).toBeDisabled();
		await seat(phone, i === odd ? (odd + 1) % 3 : odd).tap();
	}
	// The seat each has tapped stays picked while the others' votes come in.
	for (const phone of phones) await phone.getByTestId('vote').tap();
	for (const phone of phones)
		await expect(phone.getByTestId('undercover-winner')).toHaveText('The Civilians win.');
	await page.getByRole('button', { name: 'Next round' }).tap();
	for (const phone of phones)
		await expect(phone.getByTestId('undercover')).toHaveAttribute('data-phase', 'deal');
});
