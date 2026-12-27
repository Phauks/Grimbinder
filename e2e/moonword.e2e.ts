import { expect, test, type Page } from '@playwright/test';
import { addPlayers, createGame } from './new-game.ts';
import { addGameFiles } from './game-files.ts';
import { hostRoom, lookAtCards, phoneJoins } from './table-rooms.ts';

/**
 * Moonword (Trevor, 2026-12-17, the fifth of the secret word family), on one phone passed round
 * the table and then kept by the Saloon Owner as the answer board: each player sees their secret role,
 * the Saloon Owner, the Seer and the werewolf the word too; the Saloon Owner answers from a limited stock on
 * the day clock; then the werewolves hunt the Seer, or the table hunts a werewolf.
 */
const PLAYERS = ['Alex', 'Bea', 'Cal', 'Dee', 'Eli'];
const KEY = 'grim-games:wildheart-moonword-game:v1';

const seat = (page: Page, index: number) => page.getByTestId(`table-seat-${index}`);

interface Saved {
	round: { answerer: number; roles: string[]; word: string };
}

async function saved(page: Page): Promise<Saved> {
	return page.evaluate((key) => JSON.parse(localStorage.getItem(key)!), KEY);
}

/** Where the Saloon Owner, the Seer and the Werewolf sit, and the word. */
async function startAndDeal(page: Page) {
	await createGame(page, 'Moonword', /\/question-games\/wildheart-moonword$/);
	await addPlayers(page, PLAYERS);
	await page.getByRole('button', { name: 'Start', exact: true }).tap();
	const { answerer, roles, word } = (await saved(page)).round;
	const [seer, werewolf] = [roles.indexOf('seer'), roles.indexOf('werewolf')];
	const round = { mayor: answerer, seer, werewolf, word };
	for (const [seat, name] of PLAYERS.entries()) {
		await expect(page.getByTestId('wildheart-moonword')).toContainText(
			new RegExp(`Pass the device to\\s*${name}`)
		);
		const hold = page.getByTestId('word-game-card');
		await hold.dispatchEvent('pointerdown', { pointerId: 1, isPrimary: true });
		const secret = page.getByTestId('word-game-secret');
		const role = seat === round.seer ? 'Seer' : seat === round.werewolf ? 'Werewolf' : 'Villager';
		const knows = seat === round.mayor || role !== 'Villager';
		await expect(secret).toContainText(seat === round.mayor ? `Saloon Owner` : role);
		await expect(secret).toContainText(role);
		if (knows) await expect(secret).toContainText(round.word);
		else await expect(secret).not.toContainText('The word');
		await hold.dispatchEvent('pointerup', { pointerId: 1, isPrimary: true });
		await page
			.getByRole('button', {
				name: seat === 4 ? 'I’ve seen it, start the questions' : 'I’ve seen it, pass it on'
			})
			.tap();
	}
	await expect(page.getByTestId('wildheart-moonword')).toHaveAttribute('data-phase', 'ask');
	return round;
}

test.beforeEach(({ page }) => addGameFiles(page, 'moonword'));

test('the Saloon Owner answers from the board, the word is found and the werewolves miss the Seer', async ({
	page
}) => {
	const round = await startAndDeal(page);
	await expect(page.getByTestId('wildheart-moonword-clock')).toHaveText('4:00');
	await page.getByRole('button', { name: 'Start the clock' }).tap();
	const board = page.getByTestId('wildheart-moonword-board');
	await board.getByRole('button', { name: 'Yes', exact: true }).tap();
	await board.getByRole('button', { name: 'No', exact: true }).tap();
	await expect(page.getByTestId('wildheart-moonword-yes-no')).toHaveText('34');
	await board.getByRole('button', { name: /^So close/ }).tap();
	await expect(board.getByRole('button', { name: /^So close/ })).toBeDisabled();
	await page.getByRole('button', { name: 'Correct' }).tap();
	await expect(page.getByText(`${round.word} was found.`, { exact: false })).toBeVisible();
	// Neither the Saloon Owner nor a werewolf, who has just shown themselves, can be the Seer.
	const known = [round.mayor, round.werewolf];
	const wrong = PLAYERS.find((_, seat) => !known.includes(seat) && seat !== round.seer)!;
	for (const index of known) await expect(seat(page, index)).toBeDisabled();
	await seat(page, PLAYERS.indexOf(wrong)).tap();
	await page.getByRole('button', { name: 'Reveal' }).tap();
	await expect(page.getByTestId('wildheart-moonword-outcome')).toHaveText(
		`The Werewolves named ${wrong}, not the Seer. The Village wins.`
	);
	await page.getByRole('button', { name: 'Next round' }).tap();
	expect((await saved(page)).round.answerer).toBe((round.mayor + 1) % PLAYERS.length);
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
	const werewolf = PLAYERS[round.werewolf];
	await seat(page, round.werewolf).tap();
	await page.getByRole('button', { name: 'Reveal' }).tap();
	await expect(page.getByTestId('wildheart-moonword-outcome')).toHaveText(
		`${werewolf} was a Werewolf, and was caught. The Village wins.`
	);
});

test('on their own devices the Saloon Owner answers for all to see, and the werewolf names the Seer', async ({
	page,
	browser
}, testInfo) => {
	test.setTimeout(150_000);
	const names = ['Alex', 'Bea', 'Cal', 'Dee'];
	const code = await hostRoom(page, 'Moonword', 'question-games/wildheart-moonword');
	const phones = [page];
	for (const name of names.slice(1))
		phones.push(
			await phoneJoins(browser, testInfo, 'question-games/wildheart-moonword', code, name)
		);
	await page.getByRole('button', { name: 'Start', exact: true }).tap();
	const cards = await lookAtCards(phones);
	const mayor = cards.findIndex((card) => card.includes('Saloon Owner'));
	const seer = cards.findIndex((card) => card.includes('Seer'));
	const werewolf = cards.findIndex((card) => card.includes('Werewolf'));

	// The clock runs by itself once everyone has looked; the board is on the Saloon Owner's device.
	await expect(phones[seer].getByTestId('wildheart-moonword-clock')).toHaveText(/^3:\d\d$/);
	await expect(phones[seer].getByTestId('wildheart-moonword-board')).toHaveCount(0);
	const board = phones[mayor].getByTestId('wildheart-moonword-board');
	await board.getByRole('button', { name: 'No', exact: true }).tap();
	for (const phone of phones) {
		await expect(phone.getByTestId('wildheart-moonword-last')).toHaveText('No');
		await expect(phone.getByTestId('wildheart-moonword-yes-no')).toHaveText('35');
	}
	await board.getByRole('button', { name: 'Correct' }).tap();

	for (const phone of phones) {
		await expect(phone.getByTestId('wildheart-moonword')).toHaveAttribute('data-phase', 'name');
		await expect(phone.getByTestId(`table-seat-${werewolf}`)).toContainText('Werewolf');
	}
	await expect(phones[seer].getByTestId('vote')).toHaveCount(0);
	await phones[werewolf].getByTestId(`table-seat-${seer}`).tap();
	await phones[werewolf].getByTestId('vote').tap();
	for (const phone of phones)
		await expect(phone.getByTestId('wildheart-moonword-outcome')).toHaveText(
			`The Werewolves named ${names[seer]}, the Seer. The Werewolves win.`
		);
	await page.getByRole('button', { name: 'Next round' }).tap();
	for (const phone of phones)
		await expect(phone.getByTestId('wildheart-moonword')).toHaveAttribute('data-phase', 'deal');
});
