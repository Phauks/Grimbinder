import { addDataPacks } from './game-files.ts';
import { expect, test, type Page } from '@playwright/test';
import leadingQuestion from '../src/lib/core/testing/games/leading-question.game.json' with { type: 'json' };
import moonword from '../src/lib/core/testing/games/moonword.game.json' with { type: 'json' };
import { addPlayers, chooseGame } from './new-game.ts';
import { hostRoom, lookAtCards, phoneJoins } from './table-rooms.ts';

/**
 * A secret word game of questions someone made (Trevor, 2026-12-22, the plan for every game in
 * one format): its file goes in the Library, New game lists it, and it is played on its own
 * screen, on one phone or on phones that have no copy of the file.
 */
const PLAYERS = ['Alex', 'Bea', 'Cal', 'Dee'];

/** `game` as a file of someone's own, its roles under names of their own. */
function fileOf({ game }: typeof leadingQuestion | typeof moonword, id: string, name: string) {
	const { alignments, types, setup, word, questions, ending } = game;
	return {
		kind: 'game',
		format: 2,
		id,
		name,
		version: 1,
		sources: [],
		game: {
			alignments,
			types: types.map((type) => ({ ...type, one: `Harbour ${type.one}` })),
			setup,
			word,
			questions,
			ending
		}
	};
}

async function addToLibrary(page: Page, file: ReturnType<typeof fileOf>): Promise<void> {
	await addDataPacks(page);
	await page.goto('/library');
	await page.getByLabel('Script file').setInputFiles({
		name: `${file.id}.json`,
		mimeType: 'application/json',
		buffer: Buffer.from(JSON.stringify(file))
	});
	const pane = page.getByRole('dialog', { name: file.name });
	await expect(pane.getByTestId('library-mode')).toBeVisible();
	await expect(pane.getByRole('button', { name: 'Edit', exact: true })).toBeEnabled();
}

interface Saved {
	round: { answerer: number; roles: (string | null)[]; word: string };
}

test('a game added to the Library is played on one phone', async ({ page }) => {
	await addToLibrary(page, fileOf(leadingQuestion, 'who-knew', 'Who Knew'));
	await page.goto('/new-game');
	await chooseGame(page, 'Who Knew (Custom)');
	await page.getByTestId('create-game').tap();
	await expect(page).toHaveURL(/\/question-games\/who-knew$/);
	await addPlayers(page, PLAYERS);
	await expect(page.getByTestId('word-game-problem')).toHaveText('');
	await page.getByRole('button', { name: 'Start', exact: true }).tap();
	await expect(page.getByTestId('who-knew')).toHaveAttribute('data-phase', 'deal');

	// Deleted from the Library, the game in play keeps the file it started with.
	await page.evaluate(() => localStorage.removeItem('grim-games:custom-games:v1'));
	await page.reload();
	const { round } = await page.evaluate(
		() => JSON.parse(localStorage.getItem('grim-games:who-knew-game:v1')!) as Saved
	);
	const hold = page.getByTestId('word-game-card');
	for (const [seat, role] of round.roles.entries()) {
		await hold.dispatchEvent('pointerdown', { pointerId: 1, isPrimary: true });
		await expect(page.getByTestId('word-game-secret')).toContainText(
			role === null ? 'Host' : `Harbour ${role === 'tipster' ? 'Tipster' : 'Regular'}`
		);
		await hold.dispatchEvent('pointerup', { pointerId: 1, isPrimary: true });
		const last = seat === PLAYERS.length - 1;
		await page
			.getByRole('button', {
				name: last ? 'I’ve seen it, start the questions' : 'I’ve seen it, pass it on'
			})
			.tap();
	}
	await expect(page.getByTestId('who-knew')).toHaveAttribute('data-phase', 'ask');
});

test('phones with no copy of a game play it in a room', async ({ page, browser }, testInfo) => {
	test.slow();
	await addToLibrary(page, fileOf(moonword, 'night-word', 'Night Word'));
	const code = await hostRoom(page, 'Night Word (Custom)', 'night-word');
	const phones = [page];
	for (const name of PLAYERS.slice(1))
		phones.push(await phoneJoins(browser, testInfo, 'night-word', code, name));
	await expect(phones[1].getByRole('heading', { name: 'Night Word' })).toBeVisible();
	await page.getByRole('button', { name: 'Start', exact: true }).tap();
	const cards = await lookAtCards(phones);
	expect(cards.filter((card) => card.includes('Harbour Seer'))).toHaveLength(1);
	expect(cards.filter((card) => card.includes('Harbour Werewolf'))).toHaveLength(1);
	for (const phone of phones)
		await expect(phone.getByTestId('night-word')).toHaveAttribute('data-phase', 'ask');
});

test('a game this device has no file for says so', async ({ page }) => {
	await page.goto('/question-games/lost-questions');
	await expect(page.getByTestId('word-game-missing')).toBeVisible();
});
