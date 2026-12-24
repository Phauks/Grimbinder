import { expect, test, type Page } from '@playwright/test';
import { addPlayers, createGame } from './new-game.ts';
import { hostRoom, lookAtCards, phoneJoins } from './table-rooms.ts';

/**
 * Insider (Trevor, 2026-12-17, the fourth of the secret word family), on one phone passed round
 * the table and then laid in the middle: each player sees their role, the Master and the
 * Insider the word too; the table questions the Master on a clock, and once someone finds the
 * word the phone records the vote on them, then who the table points at.
 */
const PLAYERS = ['Alex', 'Bea', 'Cal', 'Dee', 'Eli'];

const seat = (page: Page, index: number) => page.getByTestId(`table-seat-${index}`);

interface Saved {
	round: { answerer: number; roles: (string | null)[]; word: string };
}

async function saved(page: Page): Promise<Saved> {
	return page.evaluate(() => JSON.parse(localStorage.getItem('grim-games:insider-game:v1')!));
}

/** Where the Master and the Insider sit, and the word. */
async function startAndDeal(page: Page) {
	await createGame(page, 'Insider (Beta)', /\/insider$/);
	await addPlayers(page, PLAYERS);
	await page.getByRole('button', { name: 'Start', exact: true }).tap();
	const { answerer, roles, word } = (await saved(page)).round;
	const round = { master: answerer, insider: roles.indexOf('insider'), word };
	for (const [seat, name] of PLAYERS.entries()) {
		await expect(page.getByTestId('insider')).toContainText(
			new RegExp(`Pass the device to\\s*${name}`)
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
			.getByRole('button', {
				name: seat === 4 ? 'I’ve seen it, start the questions' : 'I’ve seen it, pass it on'
			})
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
		`${insider} was the Insider, and was caught. The Master and the Commons win.`
	);
	await page.getByRole('button', { name: 'Next round' }).tap();
	expect((await saved(page)).round.answerer).toBe((round.master + 1) % PLAYERS.length);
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

test('on their own devices the Master says who found the word, and both votes come in', async ({
	page,
	browser
}, testInfo) => {
	test.setTimeout(150_000);
	const names = ['Alex', 'Bea', 'Cal', 'Dee'];
	const code = await hostRoom(page, 'Insider (Beta)', 'insider');
	const phones = [page];
	for (const name of names.slice(1))
		phones.push(await phoneJoins(browser, testInfo, 'insider', code, name));
	await page.getByRole('button', { name: 'Start', exact: true }).tap();
	const cards = await lookAtCards(phones);
	const master = cards.findIndex((card) => card.includes('Master'));
	const insider = cards.findIndex((card) => card.includes('Insider'));
	// Only the Master and the Insider have the word.
	expect(cards.filter((card) => card.includes('The word'))).toHaveLength(2);
	const [finder, other] = [0, 1, 2, 3].filter((i) => i !== master && i !== insider);

	// The clock runs by itself once everyone has looked; only the Master says who found it.
	await expect(phones[other].getByTestId('insider-clock')).toHaveText(/^4:\d\d$/);
	await expect(phones[finder].getByRole('button', { name: 'Found it' })).toHaveCount(0);
	await expect(phones[master].getByTestId(`table-seat-${master}`)).toBeDisabled();
	await phones[master].getByTestId(`table-seat-${finder}`).tap();
	await phones[master].getByRole('button', { name: 'Found it' }).tap();

	await expect(phones[finder].getByText(`${names[finder]} found the word.`)).toBeVisible();
	await expect(phones[finder].getByRole('button', { name: 'No', exact: true })).toHaveCount(0);
	for (const seat of [master, insider, other])
		await phones[seat].getByRole('button', { name: 'No', exact: true }).tap();

	for (const [seat, phone] of phones.entries()) {
		await expect(phone.getByTestId('insider')).toHaveAttribute('data-phase', 'name');
		await phone.getByTestId(`table-seat-${seat === insider ? other : insider}`).tap();
	}
	// The seat each has tapped stays picked while the others' votes come in.
	for (const phone of phones) await phone.getByTestId('vote').tap();
	for (const phone of phones)
		await expect(phone.getByTestId('insider-outcome')).toHaveText(
			`${names[insider]} was the Insider, and was caught. The Master and the Commons win.`
		);
});
