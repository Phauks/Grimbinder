import { expect, test, type Page } from '@playwright/test';
import { addGameFiles } from './game-files.ts';
import { addPlayers, createGame } from './new-game.ts';
import { hostRoom, lookAtCards, phoneJoins } from './table-rooms.ts';

/**
 * Crossed Wires (Trevor, 2026-12-17, the second of the secret word family), on one phone passed
 * round the table and on each player's own device: chosen from New game's Game drop-down, each player holds to see a word
 * without being told which one, the clues go round everyone still in, and the table votes one
 * player out each round, a tap on their seat, until a side has won.
 */
const PLAYERS = ['Alex', 'Bea', 'Cal', 'Dee', 'Eli'];

const seat = (page: Page, index: number) => page.getByTestId(`table-seat-${index}`);

interface Saved {
	round: { roles: string[]; word: string; near: string; first: number };
}

async function startCrossedWires(page: Page, deadLine: boolean): Promise<void> {
	await createGame(page, 'Crossed Wires', /\/word-games\/wildheart-crossed-wires$/);
	await addPlayers(page, PLAYERS);
	if (deadLine) await page.getByText('Dead Line', { exact: true }).tap();
	await expect(page.getByTestId('word-game-problem')).toHaveText('');
	await page.getByRole('button', { name: 'Start', exact: true }).tap();
}

async function saved(page: Page): Promise<Saved> {
	return page.evaluate(() =>
		JSON.parse(localStorage.getItem('grim-games:wildheart-crossed-wires-game:v1')!)
	);
}

/** Each player sees their own card: a word, never which word, or the Dead Line. */
async function deal(page: Page): Promise<void> {
	const { round } = await saved(page);
	for (const [seat, name] of PLAYERS.entries()) {
		await expect(page.getByTestId('wildheart-crossed-wires')).toContainText(
			new RegExp(`Pass the device to\\s*${name}`)
		);
		const hold = page.getByTestId('word-game-card');
		await hold.dispatchEvent('pointerdown', { pointerId: 1, isPrimary: true });
		const role = round.roles[seat];
		await expect(page.getByTestId('word-game-secret')).toHaveText(
			role === 'dead-line'
				? /You are\s*the Dead Line/
				: new RegExp(`Your secret word\\s*${role === 'crossed-wire' ? round.near : round.word}`)
		);
		await hold.dispatchEvent('pointerup', { pointerId: 1, isPrimary: true });
		await page
			.getByRole('button', {
				name:
					seat === PLAYERS.length - 1 ? 'I’ve seen it, start the clues' : 'I’ve seen it, pass it on'
			})
			.tap();
	}
}

/** Every player still in gives one clue, then the vote. */
async function clues(page: Page, count: number): Promise<void> {
	await expect(page.getByTestId('wildheart-crossed-wires')).toHaveAttribute('data-phase', 'clues');
	for (let clue = 0; clue < count - 1; clue++)
		await page.getByRole('button', { name: 'Next player' }).tap();
	await page.getByRole('button', { name: 'Last clue, on to the vote' }).tap();
	await expect(page.getByTestId('wildheart-crossed-wires')).toHaveAttribute('data-phase', 'vote');
}

async function voteOut(page: Page, name: string | null): Promise<void> {
	if (name === null) await page.getByText('No one, the vote tied', { exact: true }).tap();
	else await seat(page, PLAYERS.indexOf(name)).tap();
	await page.getByRole('button', { name: 'Vote them out' }).tap();
}

test.beforeEach(({ page }) => addGameFiles(page, 'crossed-wires'));

test('a tied vote puts no one out; voting out an Operator, then the Crossed Wire, wins it for the Operators', async ({
	page
}) => {
	await startCrossedWires(page, false);
	await deal(page);
	const { round } = await saved(page);
	const crossed = PLAYERS[round.roles.indexOf('crossed-wire')];
	const operator = PLAYERS[round.roles.indexOf('operator')];
	await clues(page, 5);
	await voteOut(page, null);
	await expect(page.getByTestId('wildheart-crossed-wires-out')).toHaveText(
		'The vote tied. No one is out.'
	);
	await page.getByRole('button', { name: 'Next clue round' }).tap();
	await clues(page, 5);
	await voteOut(page, operator);
	await expect(page.getByTestId('wildheart-crossed-wires-out')).toHaveText(
		`${operator} was an Operator.`
	);
	await page.getByRole('button', { name: 'Next clue round' }).tap();
	// The player out keeps their seat, marked Out, and gives no clue.
	const out = seat(page, PLAYERS.indexOf(operator));
	await expect(out).toContainText('Out');
	await clues(page, 4);
	await expect(out).toBeDisabled();
	await voteOut(page, crossed);
	await expect(page.getByTestId('wildheart-crossed-wires-outcome')).toHaveText(
		'The Operators win.'
	);
	await expect(seat(page, PLAYERS.indexOf(crossed))).toContainText('Crossed Wire');
	await page.reload();
	await expect(page.getByTestId('wildheart-crossed-wires-outcome')).toHaveText(
		'The Operators win.'
	);
});

test('the Dead Line, voted out, types a guess and wins with it', async ({ page }) => {
	await startCrossedWires(page, true);
	await deal(page);
	const { round } = await saved(page);
	const deadLine = PLAYERS[round.roles.indexOf('dead-line')];
	await clues(page, 5);
	await voteOut(page, deadLine);
	await expect(page.getByTestId('wildheart-crossed-wires-out')).toHaveText(
		`${deadLine} was the Dead Line.`
	);
	await page.getByTestId('wildheart-crossed-wires-my-guess').fill(round.word.toUpperCase());
	await page.getByRole('button', { name: 'Guess', exact: true }).tap();
	await expect(page.getByTestId('wildheart-crossed-wires-outcome')).toHaveText(
		'The Dead Line guessed the word and wins.'
	);
	await page.getByRole('button', { name: 'Next round' }).tap();
	await expect(page.getByTestId('wildheart-crossed-wires')).toHaveAttribute('data-phase', 'deal');
});

test("The Dead Line's wrong guess never shows the word to a table still playing", async ({
	page
}) => {
	await startCrossedWires(page, true);
	await deal(page);
	const { round } = await saved(page);
	const deadLine = PLAYERS[round.roles.indexOf('dead-line')];
	await clues(page, 5);
	await voteOut(page, deadLine);
	await page.getByTestId('wildheart-crossed-wires-my-guess').fill('Nonsense');
	await page.getByRole('button', { name: 'Guess', exact: true }).tap();
	await expect(page.getByTestId('wildheart-crossed-wires-guessed')).toHaveText(
		`${deadLine} said Nonsense. That isn’t the word.`
	);
	await expect(page.getByTestId('wildheart-crossed-wires')).not.toContainText(round.word);
	await page.getByRole('button', { name: 'Next clue round' }).tap();
	await clues(page, 4);
});

test('each player plays on their own device: a word each, clues in turn, votes at once', async ({
	page,
	browser
}, testInfo) => {
	test.setTimeout(120_000);
	const code = await hostRoom(page, 'Crossed Wires', 'word-games/wildheart-crossed-wires');
	const phones = [page];
	for (const name of ['Bea', 'Cal'])
		phones.push(
			await phoneJoins(browser, testInfo, 'word-games/wildheart-crossed-wires', code, name)
		);
	await page.getByRole('button', { name: 'Start', exact: true }).tap();

	// Each sees a word, never which word it is: two share one, the Crossed Wire has a near one.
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
		await expect(phones[(last + 1) % 3].getByTestId('wildheart-crossed-wires-now')).toHaveText(
			PLAYERS[last]
		);
		await said[last].tap();
	}

	for (const [i, phone] of phones.entries()) {
		await expect(phone.getByTestId('wildheart-crossed-wires')).toHaveAttribute(
			'data-phase',
			'vote'
		);
		await expect(seat(phone, i)).toBeDisabled();
		await seat(phone, i === odd ? (odd + 1) % 3 : odd).tap();
	}
	// The seat each has tapped stays picked while the others' votes come in.
	for (const phone of phones) await phone.getByTestId('vote').tap();
	for (const phone of phones)
		await expect(phone.getByTestId('wildheart-crossed-wires-outcome')).toHaveText(
			'The Operators win.'
		);
	await page.getByRole('button', { name: 'Next round' }).tap();
	for (const phone of phones)
		await expect(phone.getByTestId('wildheart-crossed-wires')).toHaveAttribute(
			'data-phase',
			'deal'
		);
});
