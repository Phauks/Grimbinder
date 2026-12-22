import { readFileSync } from 'node:fs';
import { expect, test, type Page } from '@playwright/test';
import { openStep } from './bag-steps.ts';
import { chooseGame, pickOption, toBoard } from './new-game.ts';
import { openInfoTokens } from './toolbar.ts';

// What a game of one's own holds, in the Game designer (M136; Trevor, 2026-12-18: "Need to be able
// to load in characters into a game as well, and other scripts... Designating what info tokens
// could be in play, what are bundled scripts"; he picked A, 2026-12-22: the page shows the game,
// and Add opens a dialog).

const werewolf = JSON.parse(
	readFileSync(new URL('../src/lib/core/data/ruleset/werewolf.json', import.meta.url), 'utf8')
);
const ABOUT = ['id', 'name', 'version', 'source', 'about', 'categories'];
const parts = Object.fromEntries(Object.entries(werewolf).filter(([key]) => !ABOUT.includes(key)));

/** Opens the designer on a game with Werewolf's parts and nothing in it. */
async function openDesigner(page: Page, more: Record<string, unknown> = {}) {
	const file = {
		kind: 'game',
		format: 2,
		id: 'village-wolves',
		name: 'Village Wolves',
		version: 1,
		sources: [],
		setup: {},
		game: parts,
		...more
	};
	await page.addInitScript((f) => {
		const key = 'grim-games:mode-builder:v1';
		if (!localStorage.getItem(key)) localStorage.setItem(key, JSON.stringify({ file: f }));
	}, file);
	await page.goto('/build-mode');
	await expect(page.getByTestId('designer-characters')).toBeVisible();
}

async function addFrom(page: Page, game: string, names: readonly string[]) {
	await page.getByTestId('characters-add').tap();
	const dialog = page.getByRole('dialog', { name: 'Add characters' });
	await dialog.getByTestId('characters-from').tap();
	await page.getByRole('option', { name: game, exact: true }).tap();
	for (const name of names) {
		const line = dialog.getByRole('button', { name, exact: true });
		await line.tap();
		await expect(line).toHaveAttribute('aria-pressed', 'true');
	}
	await dialog.getByRole('button', { name: 'Close' }).tap();
	await expect(dialog).toHaveCount(0);
}

const WOLF = { id: 'oldwolf', name: 'Old Wolf', team: 'werewolf', ability: 'You are a wolf.' };
const FARMER = { id: 'farmer', name: 'Farmer', team: 'villager', ability: 'You farm.' };

test('a game made with its own characters, script and info token plays with them', async ({
	page
}) => {
	await openDesigner(page);
	const characters = page.getByTestId('designer-characters');
	const scripts = page.getByTestId('designer-scripts');
	const cards = page.getByTestId('designer-info-tokens');
	await expect(characters).toContainText('None');
	// A script is made of the game's characters, so it waits for some.
	await expect(scripts.getByTestId('scripts-new')).toBeDisabled();

	await addFrom(page, 'Werewolf', ['Werewolf', 'Seer', 'Villager']);
	await expect(characters.getByRole('listitem')).toHaveCount(3);

	await scripts.getByTestId('scripts-new').tap();
	const script = page.getByRole('dialog', { name: 'New script' });
	await script.getByTestId('game-script-name').fill('First night out');
	for (const name of ['Werewolf', 'Villager'])
		await script.getByRole('button', { name, exact: true }).tap();
	await script.getByRole('button', { name: 'Confirm' }).tap();
	await expect(scripts.getByTestId('game-script')).toContainText('First night out');
	await expect(scripts.getByTestId('game-script')).toContainText('2 characters');

	await cards.getByTestId('cards-new').tap();
	const card = page.getByRole('dialog', { name: 'New info token' });
	await card.getByRole('textbox', { name: 'Text' }).fill('The village sleeps');
	await card.getByRole('button', { name: 'Confirm' }).tap();
	await expect(cards).toContainText('The village sleeps');

	// The final product shows who is on each team.
	const flow = page.getByRole('tab', { name: 'How it plays' });
	await flow.tap();
	await expect(page.getByTestId('flow-cast').getByRole('img')).toHaveCount(3);

	await page.getByRole('button', { name: 'Save', exact: true }).tap();
	await expect(page.getByRole('button', { name: 'Saved', exact: true })).toBeDisabled();

	// New game lists the game's own script under its name, already chosen.
	await page.goto('/new');
	await chooseGame(page, 'Village Wolves (Custom)');
	await expect(page.getByTestId('script-collection')).toHaveText('Village Wolves');
	await expect(page.getByTestId('script-choice')).toHaveText('First night out');
	await page.getByRole('button', { name: 'Create game' }).tap();
	await expect(page).toHaveURL(/\/game\/[\w-]+\/setup$/);
	await openStep(page, 'Characters');
	const main = page.getByRole('main');
	await expect(main.getByText('Villager', { exact: true }).first()).toBeVisible();
	await expect(main.getByText('Seer', { exact: true })).toHaveCount(0);

	// Its cards are with the info tokens of the game in play.
	await toBoard(page);
	await openInfoTokens(page);
	await expect(
		page
			.getByRole('dialog', { name: 'Info tokens' })
			.getByRole('button', { name: 'The village sleeps', exact: true })
	).toBeVisible();
});

test('a character taken out of a game leaves its scripts too', async ({ page }) => {
	await openDesigner(page, {
		characters: [WOLF, FARMER],
		scripts: [{ id: 'both', name: 'Both', characters: ['oldwolf', 'farmer'] }]
	});
	const characters = page.getByTestId('designer-characters');
	await expect(page.getByTestId('game-script')).toContainText('2 characters');
	await characters.getByRole('button', { name: 'Remove Farmer' }).tap();
	const ask = page.getByRole('alertdialog', { name: /Farmer/ });
	await ask.getByRole('button', { name: 'Confirm' }).tap();
	await expect(characters.getByRole('listitem')).toHaveCount(1);
	await expect(page.getByTestId('game-script')).toContainText('1 character');
});

test('a character opens in the Character builder in the game’s own types', async ({ page }) => {
	await openDesigner(page, { characters: [WOLF, FARMER] });
	const characters = page.getByTestId('designer-characters');
	await characters.getByRole('button', { name: 'Edit Farmer' }).tap();
	const builder = page.getByRole('dialog');
	await builder.getByRole('combobox', { name: 'Character type' }).tap();
	await expect(page.getByRole('option', { name: 'Demon', exact: true })).toHaveCount(0);
	await page.getByRole('option', { name: 'Werewolf', exact: true }).tap();
	await builder.getByRole('button', { name: 'Confirm' }).tap();
	await expect(builder).toHaveCount(0);
	await expect(characters.getByRole('heading', { level: 4 })).toHaveCount(1);
	await expect(characters.getByRole('listitem')).toHaveCount(2);
});

test('characters load from a file, and one that holds none says so', async ({ page }) => {
	await openDesigner(page);
	await page.getByTestId('characters-add').tap();
	const dialog = page.getByRole('dialog', { name: 'Add characters' });
	const upload = (name: string, text: string) =>
		dialog
			.getByTestId('characters-file')
			.setInputFiles({ name, mimeType: 'application/json', buffer: Buffer.from(text) });
	await upload('notes.json', '{"hello": 1}');
	await expect(dialog.getByRole('status').first()).not.toBeEmpty();
	await upload('farm.json', JSON.stringify([{ id: '_meta', name: 'Farm' }, FARMER]));
	await expect(dialog.getByTestId('characters-from')).toHaveText('Farm');
	await dialog.getByRole('button', { name: 'Farmer', exact: true }).tap();
	await dialog.getByRole('button', { name: 'Close' }).tap();
	await expect(page.getByTestId('designer-characters')).toContainText('Farmer');
});

test('a Library script brings its characters into the game', async ({ page }) => {
	await page.goto('/build-script');
	await page.getByRole('textbox', { name: 'Name' }).fill('Two of them');
	for (const name of ['Chef', 'Imp'])
		await page.getByTestId('character-picker').getByRole('button', { name, exact: true }).tap();
	await page.getByRole('button', { name: 'Save', exact: true }).tap();
	await expect(page.getByRole('button', { name: 'Saved', exact: true })).toBeVisible();

	await openDesigner(page);
	await page.getByTestId('scripts-library').tap();
	const library = page.getByRole('dialog', { name: 'Library' });
	// One tap selects, a double tap takes it (Trevor, 2026-10-18).
	await library.getByText('Two of them').tap();
	await library.getByText('Two of them').tap();
	await expect(library).toBeHidden();
	await expect(page.getByTestId('game-script')).toContainText('2 characters');
	// Each takes this game's type for its side.
	const characters = page.getByTestId('designer-characters');
	await expect(characters.getByRole('listitem')).toHaveCount(2);
	await expect(characters.getByRole('heading', { level: 4 })).toHaveText([
		/Villagers/,
		/Werewolves/
	]);
});

test('its tests play its own characters, or the script of its own a test names', async ({
	page
}) => {
	// Its name and its script's id are also a bundled game's; its own come first.
	await openDesigner(page, {
		name: 'Werewolf',
		characters: [WOLF, FARMER],
		scripts: [{ id: 'classic-werewolf', name: 'Farm only', characters: ['farmer'] }]
	});
	const tests = page.getByTestId('designer-tests');
	await tests.getByRole('button', { name: 'Add a test' }).tap();
	const add = tests.getByRole('button', { name: 'Add a player' });
	const picker = page.getByRole('dialog', { name: 'Add a player' });
	const listed = picker.locator('[data-character-id]');
	await add.tap();
	await expect(listed).toHaveCount(2);
	await picker.locator('[data-character-id="oldwolf"]').tap();
	for (const count of [1, 2, 3, 4]) {
		const farmer = picker.locator('[data-character-id="farmer"]');
		await farmer.tap();
		await expect(farmer).toContainText(`${count} in the test`);
	}
	await picker.getByRole('button', { name: 'Close' }).tap();
	await tests.getByTestId('tests-run').tap();
	await expect(tests.getByTestId('tests-status')).toHaveText('1 of 1 pass on this version');

	// A second test on the game's own script picks from that script alone.
	await tests.getByRole('button', { name: 'Add a test' }).tap();
	await tests.getByRole('button', { name: 'Edit test' }).tap();
	const details = page.getByTestId('test-details');
	await pickOption(page, details.getByRole('combobox', { name: 'Script' }), 'Farm only');
	await page.getByRole('button', { name: 'Confirm' }).tap();
	await add.tap();
	await expect(listed).toHaveCount(1);
	await expect(listed).toContainText('Farmer');
});

// Trevor (2026-12-22): creators choose fonts for what they make (M144).
test('an info token in a game shows in the font its creator chose', async ({ page }) => {
	await openDesigner(page, { characters: [WOLF, FARMER] });
	const cards = page.getByTestId('designer-info-tokens');
	await cards.getByTestId('cards-new').tap();
	const card = page.getByRole('dialog', { name: 'New info token' });
	await card.getByRole('textbox', { name: 'Text' }).fill('A letter for you');
	await card.getByRole('combobox', { name: 'Font', exact: true }).tap();
	await page.getByRole('option', { name: /^Caveat/ }).tap();
	await card.getByRole('button', { name: 'Confirm' }).tap();
	await expect(cards).toContainText('A letter for you');
	await page.getByRole('button', { name: 'Save', exact: true }).tap();
	await expect(page.getByRole('button', { name: 'Saved', exact: true })).toBeDisabled();

	await page.goto('/new');
	await chooseGame(page, 'Village Wolves (Custom)');
	await page.getByRole('button', { name: 'Create game' }).tap();
	await expect(page).toHaveURL(/\/game\/[\w-]+\/setup$/);

	await toBoard(page);
	await openInfoTokens(page);
	await page
		.getByRole('dialog', { name: 'Info tokens' })
		.getByRole('button', { name: 'A letter for you', exact: true })
		.tap();
	await expect(
		page.getByTestId('show-to-player').getByRole('heading', { name: 'A letter for you' })
	).toHaveCSS('font-family', /Caveat/);
});
