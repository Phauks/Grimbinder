import { expect, test, type Browser, type Page, type TestInfo } from '@playwright/test';
import avalon from '../src/lib/core/data/ruleset/avalon.json' with { type: 'json' };
import { addPlayers, chooseGame } from './new-game.ts';

/**
 * A game of elections someone made (Trevor, 2026-12-22: "Election games first" of every game in
 * one format): its file goes in the Library, New game lists it, and it is played on its own
 * screen, on one device or on phones that have no copy of the file.
 */
const PLAYERS = ['Ana', 'Ben', 'Cara', 'Dev', 'Eli'];

const { setup, election } = avalon;
const types = avalon.types.map((type) => ({ ...type, one: `Court ${type.one}` }));
const FILE = {
	kind: 'game',
	format: 2,
	id: 'my-quests',
	name: 'My Quests',
	version: 3,
	sources: [],
	game: {
		alignments: [
			{ id: 'good', name: 'Royals', colour: 'blue' },
			{ id: 'evil', name: 'Rebels', colour: 'red' }
		],
		types,
		setup,
		election
	}
};

async function addToLibrary(page: Page): Promise<void> {
	await page.goto('/library');
	await page.getByLabel('Script file').setInputFiles({
		name: 'my-quests.json',
		mimeType: 'application/json',
		buffer: Buffer.from(JSON.stringify(FILE))
	});
	const pane = page.getByRole('dialog', { name: 'My Quests' });
	await expect(pane.getByTestId('library-mode')).toBeVisible();
	// The Game designer has no parts for a game of elections yet.
	await expect(
		pane.getByRole('button', { name: 'Edit My Quests in the Game designer' })
	).toBeDisabled();
}

/** On a phone the pane is behind the bar's Game tab; beside the board it always shows. */
async function openGame(page: Page): Promise<void> {
	const bar = page.getByTestId('election-screen-bar');
	if (await bar.isVisible()) await bar.getByRole('tab', { name: 'Game' }).tap();
}

async function pickInNewGame(page: Page): Promise<void> {
	await page.goto('/new');
	await chooseGame(page, 'My Quests (Custom)');
	await page.getByTestId('table-game-create').tap();
	await expect(page).toHaveURL(/\/elections\/my-quests$/);
}

test('a game of elections added to the Library is picked in New game and played', async ({
	page
}) => {
	await addToLibrary(page);
	await pickInNewGame(page);
	await page.getByTestId('election-play-on').getByText('This device, passed round').tap();
	await addPlayers(page, PLAYERS);
	await page.getByRole('button', { name: 'Create game' }).tap();
	await expect(page.getByTestId('election-quests')).toBeVisible();

	// The role card shows the file's own role names.
	await openGame(page);
	const hold = page.getByTestId('election-role');
	await hold.dispatchEvent('pointerdown', { pointerId: 1, isPrimary: true });
	await expect(page.getByTestId('election-role-card')).toContainText('Court ');
	await hold.dispatchEvent('pointerup', { pointerId: 1, isPrimary: true });

	// Deleted from the Library, the game in play keeps the file it started with.
	await page.evaluate(() => localStorage.removeItem('grim-games:custom-games:v1'));
	await page.reload();
	await expect(page.getByTestId('election-quests')).toBeVisible();
});

async function phoneJoins(browser: Browser, testInfo: TestInfo, code: string, name: string) {
	const phone = await (await browser.newContext({ ...testInfo.project.use })).newPage();
	await phone.goto(`/join/${code}`);
	await expect(phone).toHaveURL(new RegExp(`/elections/my-quests#${code}$`));
	await joinAs(phone, name);
	return phone;
}

async function joinAs(phone: Page, name: string): Promise<void> {
	await phone.getByRole('textbox', { name: 'Your name' }).fill(name);
	await phone.getByRole('button', { name: 'Join', exact: true }).tap();
	await expect(phone.getByTestId('election-lobby')).toContainText(name);
}

test('phones with no copy of the file play it in a room', async ({ page, browser }, testInfo) => {
	test.slow();
	await addToLibrary(page);
	await pickInNewGame(page);
	await page.getByTestId('election-play-on').getByText("Each player's own device").tap();
	await expect(page.getByTestId('election-code')).toHaveText(/^\d{3} \d{3}$/);
	const code = (await page.getByTestId('election-code').textContent())!.replace(/\s/g, '');
	await joinAs(page, 'Ana');
	const phones = [page];
	for (const name of PLAYERS.slice(1)) phones.push(await phoneJoins(browser, testInfo, code, name));
	for (const name of PLAYERS) await expect(page.getByTestId('election-lobby')).toContainText(name);
	await page.getByRole('button', { name: 'Create game' }).tap();

	for (const phone of phones) {
		await expect(phone.getByTestId('election-quests')).toBeVisible();
		await openGame(phone);
		const hold = phone.getByTestId('election-role');
		await hold.dispatchEvent('pointerdown', { pointerId: 1, isPrimary: true });
		await expect(phone.getByTestId('election-role-card')).toContainText('Court ');
		await hold.dispatchEvent('pointerup', { pointerId: 1, isPrimary: true });
	}
});
