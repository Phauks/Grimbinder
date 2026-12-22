import { expect, test, type Browser, type Page, type TestInfo } from '@playwright/test';
import cheeseThief from '../src/lib/core/data/ruleset/cheese-thief.json' with { type: 'json' };
import oneNight from '../src/lib/core/data/ruleset/one-night.json' with { type: 'json' };
import { addPlayers, chooseGame } from './new-game.ts';

/**
 * A one night game someone made (Trevor, 2026-12-22, the plan for every game in one format): its
 * file goes in the Library, New game lists it, and it is played on its own screen, on one phone
 * or on phones that have no copy of the file.
 */
const PLAYERS = ['Ana', 'Ben', 'Cara'];

/** `game` as a file of someone's own, its roles under names of their own. */
function fileOf(game: typeof oneNight | typeof cheeseThief, id: string, name: string) {
	const { alignments, types, setup, night, vote } = game;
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
			night,
			vote
		}
	};
}

async function addToLibrary(page: Page, file: ReturnType<typeof fileOf>): Promise<void> {
	await page.goto('/library');
	await page.getByLabel('Script file').setInputFiles({
		name: `${file.id}.json`,
		mimeType: 'application/json',
		buffer: Buffer.from(JSON.stringify(file))
	});
	const pane = page.getByRole('dialog', { name: file.name });
	await expect(pane.getByTestId('library-mode')).toBeVisible();
	// The Game designer has no parts for a one night game yet.
	await expect(
		pane.getByRole('button', { name: `Edit ${file.name} in the Game designer` })
	).toBeDisabled();
}

async function pickInNewGame(page: Page, id: string, name: string): Promise<void> {
	await page.goto('/new');
	await chooseGame(page, `${name} (Custom)`);
	await page.getByTestId('table-game-create').tap();
	await expect(page).toHaveURL(new RegExp(`/one-night/${id}$`));
}

test('a game of cards added to the Library is played on one phone', async ({ page }) => {
	await addToLibrary(page, fileOf(oneNight, 'long-night', 'Long Night'));
	await pickInNewGame(page, 'long-night', 'Long Night');
	await addPlayers(page, PLAYERS);
	await expect(page.getByTestId('card-count')).toHaveText('6 of 6');
	await page.getByRole('button', { name: 'Deal the cards' }).tap();
	await page.getByTestId('show-turn').tap();
	await expect(page.getByTestId('role-card')).toContainText('Harbour ');

	// Deleted from the Library, the game in play keeps the file it started with.
	await page.evaluate(() => localStorage.removeItem('grim-games:custom-games:v1'));
	await page.reload();
	await page.getByTestId('show-turn').tap();
	await expect(page.getByTestId('role-card')).toContainText('Harbour ');
});

async function phoneJoins(browser: Browser, testInfo: TestInfo, code: string, name: string) {
	const phone = await (await browser.newContext({ ...testInfo.project.use })).newPage();
	await phone.goto(`/join/${code}`);
	await expect(phone).toHaveURL(new RegExp(`/one-night/crumbs#${code}$`));
	await joinAs(phone, name);
	return phone;
}

async function joinAs(phone: Page, name: string): Promise<void> {
	await phone.getByRole('textbox', { name: 'Your name' }).fill(name);
	await phone.getByRole('button', { name: 'Join', exact: true }).tap();
	await expect(phone.getByTestId('cheese-thief-lobby')).toContainText(name);
}

test('phones with no copy of a game of dice play it in a room', async ({
	page,
	browser
}, testInfo) => {
	test.slow();
	await addToLibrary(page, fileOf(cheeseThief, 'crumbs', 'Crumbs'));
	await pickInNewGame(page, 'crumbs', 'Crumbs');
	await page.getByTestId('played-on').tap();
	await page.getByRole('option', { name: /own device/ }).tap();
	const shown = page.getByTestId('cheese-thief-code');
	await expect(shown).toHaveText(/^\d{3} \d{3}$/);
	const code = (await shown.textContent())!.replace(/\s/g, '');
	const players = [...PLAYERS, 'Dev'];
	await joinAs(page, players[0]!);
	const phones = [page];
	for (const name of players.slice(1)) phones.push(await phoneJoins(browser, testInfo, code, name));
	for (const name of players)
		await expect(page.getByTestId('cheese-thief-lobby')).toContainText(name);
	await page.getByRole('button', { name: 'Deal the cards' }).tap();
	for (const phone of phones) {
		await expect(phone.getByTestId('cheese-thief')).toHaveAttribute('data-phase', 'night');
		await expect(phone.getByTestId('role-card')).toContainText('Harbour ');
	}
});
