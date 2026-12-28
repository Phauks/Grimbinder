import { addDataPacks } from './game-files.ts';
import { expect, test, type Page } from '@playwright/test';
import imposterFile from '../src/lib/core/testing/games/imposter.game.json' with { type: 'json' };
import crossedWiresFile from '../src/lib/core/testing/games/crossed-wires.game.json' with { type: 'json' };
import { addPlayers, chooseGame } from './new-game.ts';
import { hostRoom, lookAtCards, phoneJoins } from './table-rooms.ts';

/**
 * A secret word game someone made (Trevor, 2026-12-22, the plan for every game in one format):
 * its file goes in the Library, New game lists it, and it is played on its own screen, on one
 * phone or on phones that have no copy of the file.
 */
const PLAYERS = ['Alex', 'Bea', 'Cal'];

const imposter = imposterFile.game;
const crossedWires = crossedWiresFile.game;

/** `game` as a file of someone's own, its roles under names of their own. */
function fileOf(game: typeof imposter | typeof crossedWires, id: string, name: string) {
	const { alignments, types, setup, word, clues, vote } = game;
	return {
		kind: 'game',
		format: 2,
		id,
		name,
		version: 1,
		sources: [],
		game: {
			alignments,
			types: types.map((type) => ({
				...type,
				one: `Harbour ${type.one}`,
				called: `the Harbour ${type.one}`
			})),
			setup,
			word,
			clues,
			vote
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

test('a game added to the Library is played on one phone', async ({ page }) => {
	await addToLibrary(page, fileOf(imposter, 'odd-one', 'Odd One'));
	await page.goto('/new-game');
	await chooseGame(page, 'Odd One (Custom)');
	await page.getByTestId('create-game').tap();
	await expect(page).toHaveURL(/\/word-games\/odd-one$/);
	await addPlayers(page, PLAYERS);
	await expect(page.getByTestId('word-game-problem')).toHaveText('');
	await page.getByRole('button', { name: 'Start', exact: true }).tap();
	await expect(page.getByTestId('odd-one')).toHaveAttribute('data-phase', 'deal');

	// Deleted from the Library, the game in play keeps the file it started with.
	await page.evaluate(() => localStorage.removeItem('grim-games:custom-games:v1'));
	await page.reload();
	const { round } = await page.evaluate(
		() => JSON.parse(localStorage.getItem('grim-games:odd-one-game:v1')!) as Saved
	);
	const hold = page.getByTestId('word-game-card');
	for (const [seat, role] of round.roles.entries()) {
		await hold.dispatchEvent('pointerdown', { pointerId: 1, isPrimary: true });
		await expect(page.getByTestId('word-game-secret')).toContainText(
			role === 'imposter' ? 'Harbour Imposter' : round.word
		);
		await hold.dispatchEvent('pointerup', { pointerId: 1, isPrimary: true });
		const last = seat === PLAYERS.length - 1;
		await page
			.getByRole('button', {
				name: last ? 'I’ve seen it, start the clues' : 'I’ve seen it, pass it on'
			})
			.tap();
	}
	await expect(page.getByTestId('odd-one')).toHaveAttribute('data-phase', 'clues');
});

interface Saved {
	round: { roles: string[]; word: string };
}

test('phones with no copy of a game play it in a room', async ({ page, browser }, testInfo) => {
	test.slow();
	await addToLibrary(page, fileOf(crossedWires, 'near-miss', 'Near Miss'));
	const code = await hostRoom(page, 'Near Miss (Custom)', 'near-miss');
	const phones = [page];
	for (const name of PLAYERS.slice(1))
		phones.push(await phoneJoins(browser, testInfo, 'near-miss', code, name));
	await expect(phones[1]!.getByRole('heading', { name: 'Near Miss' })).toBeVisible();
	await page.getByRole('button', { name: 'Start', exact: true }).tap();
	const cards = await lookAtCards(phones);
	// Two share a word and one has a near one; no card says which.
	expect(new Set(cards).size).toBe(2);
	for (const phone of phones)
		await expect(phone.getByTestId('near-miss')).toHaveAttribute('data-phase', 'clues');
});

test('a game this device has no file for says so', async ({ page }) => {
	await page.goto('/word-games/lost-words');
	await expect(page.getByTestId('word-game-missing')).toBeVisible();
});
