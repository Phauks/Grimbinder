import { expect, test, type Page } from '@playwright/test';
import spyfall from '../src/lib/core/data/ruleset/spyfall.json' with { type: 'json' };
import { addPlayers, chooseGame, pickOption } from './new-game.ts';
import { hostRoom, lookAtCards, phoneJoins } from './table-rooms.ts';

/**
 * A secret word game of places someone made (Trevor, 2026-12-22, the plan for every game in one
 * format): its file goes in the Library, New game lists it, and it is played on its own screen,
 * on one phone or on phones that have no copy of the file.
 */
const PLAYERS = ['Alex', 'Bea', 'Cal', 'Dee'];

const { alignments, setup, questions, points } = spyfall;
/** Two places of its own, one with no roles, and roles under names of their own. */
const WHERE_ARE_WE = {
	kind: 'game',
	format: 2,
	id: 'where-are-we',
	name: 'Where Are We',
	version: 1,
	sources: [],
	game: {
		alignments,
		types: [
			{ id: 'local', one: 'Local', many: 'Locals', alignment: 'players', rest: true },
			{
				id: 'stranger',
				one: 'Stranger',
				many: 'Strangers',
				alignment: 'spy',
				called: 'the Stranger'
			}
		],
		setup,
		places: [{ name: 'Old Harbour' }, { name: 'Attic', roles: ['Moth', 'Ghost', 'Aunt'] }],
		questions,
		accusations: { each: 1 },
		points
	}
};

async function addToLibrary(page: Page): Promise<void> {
	await page.goto('/library');
	await page.getByLabel('Script file').setInputFiles({
		name: 'where-are-we.json',
		mimeType: 'application/json',
		buffer: Buffer.from(JSON.stringify(WHERE_ARE_WE))
	});
	const pane = page.getByRole('dialog', { name: 'Where Are We' });
	await expect(pane.getByTestId('library-mode')).toBeVisible();
	// The Game designer has no parts for a secret word game yet.
	await expect(
		pane.getByRole('button', { name: 'Edit Where Are We in the Game designer' })
	).toBeDisabled();
}

test('a game added to the Library is played on one phone', async ({ page }) => {
	await addToLibrary(page);
	await page.goto('/new');
	await chooseGame(page, 'Where Are We (Custom)');
	await page.getByTestId('table-game-create').tap();
	await expect(page).toHaveURL(/\/place-games\/where-are-we$/);
	await addPlayers(page, PLAYERS);
	await expect(page.getByTestId('word-game-problem')).toHaveText('');
	await page.getByRole('button', { name: 'Start', exact: true }).tap();
	await expect(page.getByTestId('where-are-we')).toHaveAttribute('data-phase', 'deal');

	// Deleted from the Library, the game in play keeps the file it started with.
	await page.evaluate(() => localStorage.removeItem('grim-games:custom-games:v1'));
	await page.reload();
	const { round } = await page.evaluate(
		() =>
			JSON.parse(localStorage.getItem('grim-games:where-are-we-game:v1')!) as {
				round: { odd: number; place: string };
			}
	);
	const hold = page.getByTestId('word-game-card');
	for (const seat of PLAYERS.keys()) {
		await hold.dispatchEvent('pointerdown', { pointerId: 1, isPrimary: true });
		await expect(page.getByTestId('word-game-secret')).toContainText(
			seat === round.odd ? 'Stranger' : round.place
		);
		await hold.dispatchEvent('pointerup', { pointerId: 1, isPrimary: true });
		const last = seat === PLAYERS.length - 1;
		await page
			.getByRole('button', { name: last ? 'Seen, on to the questions' : 'Seen, pass it on' })
			.tap();
	}
	await page.getByRole('button', { name: 'Stranger’s guess' }).tap();
	await expect(page.getByText('Which place does the Stranger name?')).toBeVisible();
	await pickOption(page, page.getByTestId('where-are-we-guess'), round.place);
	await page.getByRole('button', { name: 'Reveal' }).tap();
	await expect(page.getByTestId('where-are-we-outcome')).toHaveText(
		`${PLAYERS[round.odd]} was the Stranger and named the place.`
	);
});

test('phones with no copy of a game play it in a room', async ({ page, browser }, testInfo) => {
	test.slow();
	await addToLibrary(page);
	const code = await hostRoom(page, 'Where Are We (Custom)', 'where-are-we');
	const phones = [page];
	for (const name of ['Bea', 'Cal'])
		phones.push(await phoneJoins(browser, testInfo, 'where-are-we', code, name));
	await expect(phones[1].getByRole('heading', { name: 'Where Are We' })).toBeVisible();
	await page.getByRole('button', { name: 'Start', exact: true }).tap();
	const cards = await lookAtCards(phones);
	expect(cards.filter((card) => card.includes('Stranger'))).toHaveLength(1);
	for (const phone of phones)
		await expect(phone.getByTestId('where-are-we')).toHaveAttribute('data-phase', 'ask');
});

test('a game this device has no file for says so', async ({ page }) => {
	await page.goto('/place-games/lost-places');
	await expect(page.getByTestId('word-game-missing')).toBeVisible();
});
