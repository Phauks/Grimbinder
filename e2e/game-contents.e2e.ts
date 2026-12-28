import { expect, test, type Page } from '@playwright/test';
import { addGameFiles, WEREWOLF_FILE } from './game-files.ts';
import { openStep } from './bag-steps.ts';
import { chooseGame, openGameInfo, pickOption, toBoard } from './new-game.ts';
import { addRule } from './table-designer.ts';
import { openBoardTheme } from './theme.ts';
import { openInfoTokens } from './toolbar.ts';
import { addGameModes } from './game-mode-files.ts';

// What a game of one's own holds, in the Game designer (M136; Trevor, 2026-12-18: "Need to be able
// to load in characters into a game as well, and other scripts... Designating what info tokens
// could be in play, what are bundled scripts"; he picked A, 2026-12-22: the page shows the game,
// and Add opens a dialog).

const parts = WEREWOLF_FILE.game;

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
	await page.goto('/game-designer');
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
const FARMER = { id: 'homesteader', name: 'Homesteader', team: 'villager', ability: 'You farm.' };

test('a game made with its own characters, script and info token plays with them', async ({
	page
}) => {
	await addGameFiles(page, 'werewolf');
	await openDesigner(page);
	const characters = page.getByTestId('designer-characters');
	const scripts = page.getByTestId('designer-scripts');
	const cards = page.getByTestId('designer-info-tokens');
	await expect(characters).toContainText('No characters');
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
	await page.goto('/new-game');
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

test('a game brings its own background, until someone chooses another', async ({ page }) => {
	test.setTimeout(90_000);
	// One in the Library, as the Background builder saves it.
	await page.goto('/library');
	await page.getByLabel('Script file').setInputFiles({
		name: 'dusk.json',
		mimeType: 'application/json',
		buffer: Buffer.from(
			JSON.stringify({
				id: 'dusk',
				name: 'Village dusk',
				scene: {
					kind: 'layers',
					layers: [
						{ kind: 'colour', name: 'Sky', params: { top: '#1c2a44', bottom: '#0a1020' } },
						{ kind: 'glow', name: 'Lamp', params: {} }
					]
				}
			})
		)
	});
	await expect(page.getByTestId('library-background-preview')).toBeVisible();

	await openDesigner(page, { characters: [WOLF, FARMER] });
	const row = page.locator('[data-path="background"]');
	await expect(row.getByRole('link', { name: 'Make a background' })).toBeVisible();
	await row.getByRole('combobox', { name: 'Background' }).tap();
	await page.getByRole('option', { name: /^Village dusk/ }).tap();
	await expect(row.getByRole('combobox', { name: 'Background' })).toContainText('Village dusk');
	await page.getByRole('button', { name: 'Save', exact: true }).tap();
	await expect(page.getByRole('button', { name: 'Saved', exact: true })).toBeDisabled();

	await page.goto('/new-game');
	await chooseGame(page, 'Village Wolves (Custom)');
	await page.getByRole('button', { name: 'Create game' }).tap();
	await toBoard(page);
	const board = page.getByTestId('board-background');
	await expect(board).toHaveAttribute('data-layers', '2');

	// Someone's own choice wins, None too, and the game's own is there to go back to.
	const theme = await openBoardTheme(page, 'Background');
	const now = theme.getByTestId('background-now');
	const own = theme.getByTestId('background-game-own');
	await expect(now).toHaveText('Village dusk, from the game');
	await expect(own).toHaveAttribute('aria-pressed', 'true');
	await theme.getByRole('button', { name: 'None', exact: true }).tap();
	await expect(now).toHaveText('None (plain board), for this game');
	await expect(board).toHaveCount(0);
	await own.tap();
	await expect(board).toHaveAttribute('data-layers', '2');
});

test('a character taken out of a game leaves its scripts too', async ({ page }) => {
	await openDesigner(page, {
		characters: [WOLF, FARMER],
		scripts: [{ id: 'both', name: 'Both', characters: ['oldwolf', 'homesteader'] }]
	});
	const characters = page.getByTestId('designer-characters');
	await expect(page.getByTestId('game-script')).toContainText('2 characters');
	await characters.getByRole('button', { name: 'Remove Homesteader' }).tap();
	const ask = page.getByRole('alertdialog', { name: /Homesteader/ });
	await ask.getByRole('button', { name: 'Confirm' }).tap();
	await expect(characters.getByRole('listitem')).toHaveCount(1);
	await expect(page.getByTestId('game-script')).toContainText('1 character');
});

test('a character opens in the Character builder in the game’s own types', async ({ page }) => {
	await openDesigner(page, { characters: [WOLF, FARMER] });
	const characters = page.getByTestId('designer-characters');
	await characters.getByRole('button', { name: 'Edit Homesteader' }).tap();
	const builder = page.getByRole('dialog');
	await builder.getByRole('combobox', { name: 'Character type' }).tap();
	await expect(page.getByRole('option', { name: 'Beast', exact: true })).toHaveCount(0);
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
	await dialog.getByRole('button', { name: 'Homesteader', exact: true }).tap();
	await dialog.getByRole('button', { name: 'Close' }).tap();
	await expect(page.getByTestId('designer-characters')).toContainText('Homesteader');
});

test('a Library script brings its characters into the game', async ({ page }) => {
	await page.goto('/script-builder');
	await page.getByRole('textbox', { name: 'Name' }).fill('Two of them');
	for (const name of ['Barkeep', 'Outlaw'])
		await page.getByTestId('character-picker').getByRole('button', { name, exact: true }).tap();
	await page.getByRole('button', { name: 'Save', exact: true }).tap();
	await expect(page.getByRole('button', { name: 'Saved', exact: true })).toBeVisible();

	await openDesigner(page);
	await page.getByTestId('scripts-library').tap();
	const library = page.getByRole('dialog', { name: 'Library' });
	// One tap takes it (Trevor, 2026-12-23).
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
		scripts: [{ id: 'classic-werewolf', name: 'Farm only', characters: ['homesteader'] }]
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
		const farmer = picker.locator('[data-character-id="homesteader"]');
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
	await expect(listed).toContainText('Homesteader');
});

// Trevor (2026-12-22): creators choose fonts for what they make (he picked a style that fills
// each part, then any part changed).
test('a game shows in the fonts its creator chose, and so does its info token', async ({
	page
}) => {
	await openDesigner(page, { characters: [WOLF, FARMER] });
	const fonts = page.getByTestId('designer-fonts');
	await fonts.getByRole('combobox', { name: 'Style' }).tap();
	await page.getByRole('option', { name: 'Horror', exact: true }).tap();
	await expect(fonts.getByText('Village Wolves')).toHaveCSS('font-family', /Creepster/);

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

	await page.goto('/new-game');
	await chooseGame(page, 'Village Wolves (Custom)');
	await page.getByRole('button', { name: 'Create game' }).tap();
	await expect(page).toHaveURL(/\/game\/[\w-]+\/setup$/);
	await expect(page.locator('html')).toHaveAttribute('style', /--font-character: 'Creepster'/);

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

// Trevor picked B (2026-12-22): modes and rules share one section, and Try on a card plays it in
// How it plays, which marks each step it changes and any conflict.
const SILENT = {
	format: 2,
	id: 'silent',
	name: 'Silent village',
	about: 'Nobody learns what a dead player was.',
	sources: [],
	setup: {},
	game: { death: { reveal: 'none', speak: false, vote: 'none' } }
};
const RESTLESS = {
	...SILENT,
	id: 'restless',
	name: 'Restless dead',
	about: 'The dead keep talking.',
	game: { death: { reveal: 'character', speak: true, vote: 'once' } }
};
const MOON = {
	kind: 'special-rule',
	format: 2,
	id: 'moon',
	name: 'Full moon',
	sources: [],
	setup: { text: ['Every third night the wolves choose two players.'] }
};
const VILLAGE = {
	characters: [WOLF, FARMER],
	scripts: [{ id: 'both', name: 'Both', characters: ['oldwolf', 'homesteader'] }]
};

test('a game’s modes are tried in How it plays, which marks what two of them both change', async ({
	page
}) => {
	await openDesigner(page, { ...VILLAGE, modesAndRules: [SILENT, RESTLESS, MOON] });
	const section = page.getByTestId('designer-modes-and-rules');
	await expect(section.getByTestId('held-game-modes').getByTestId('held-pick')).toHaveCount(2);
	await expect(section.getByTestId('held-special-rules').getByTestId('held-pick')).toHaveCount(1);
	const card = (name: string) => section.getByTestId('held-pick').filter({ hasText: name }).first();
	await expect(card('Nobody learns')).toContainText('Deaths, also changed by Restless dead');

	const flow = page.getByRole('tab', { name: 'How it plays' });
	const editor = page.getByRole('tab', { name: 'Settings' });
	await flow.tap();
	await expect(page.getByTestId('flow-trying')).toHaveText('Trying: None');
	await expect(page.getByTestId('flow-death')).not.toContainText('Nothing is shown');

	await editor.tap();
	await card('Nobody learns').getByRole('button', { name: 'Try' }).tap();
	await flow.tap();
	await expect(page.getByTestId('flow-trying')).toHaveText('Trying: Silent village');
	await expect(page.getByTestId('flow-death')).toContainText('Nothing is shown');
	await expect(page.getByTestId('flow-note-death')).toHaveText('Silent village');

	// The first one tried keeps the part both change.
	await editor.tap();
	await card('The dead keep talking').getByRole('button', { name: 'Try' }).tap();
	await flow.tap();
	await expect(page.getByTestId('flow-note-death')).toHaveText('Silent village, not Restless dead');
	await expect(page.getByTestId('flow-death')).toContainText('Nothing is shown');
});

test('a mode made in a game opens in the designer, goes back, and plays from New game', async ({
	page
}) => {
	await openDesigner(page, { ...VILLAGE, modesAndRules: [MOON] });
	const section = page.getByTestId('designer-modes-and-rules');
	await section.getByTestId('modes-new').tap();

	// The mode has the designer to itself, for the game that holds it.
	await expect(page.getByTestId('designer-characters')).toHaveCount(0);
	await expect(page.getByRole('combobox', { name: 'Game', exact: true })).toHaveText(
		'Village Wolves'
	);
	const name = page.locator('[data-path="name"]').getByRole('textbox');
	await name.fill('Silent village');
	await name.blur();
	// Set, a part starts as the game has it.
	const deaths = page.locator('.settings [data-section="step.deaths"]');
	await expect(deaths).toContainText('Same as Village Wolves');
	await addRule(page, 'Deaths', 'When a player dies');
	await expect(deaths.locator('[data-part="death"]')).toBeInViewport();
	await page.getByTestId('designer-back').tap();

	const modes = section.getByTestId('held-game-modes');
	await expect(modes.getByTestId('held-pick')).toHaveCount(1);
	await expect(modes).toContainText('Silent village');
	await expect(modes).toContainText('Deaths');
	await page.getByRole('button', { name: 'Save', exact: true }).tap();
	await expect(page.getByRole('button', { name: 'Saved', exact: true })).toBeDisabled();

	await page.goto('/new-game');
	await chooseGame(page, 'Village Wolves (Custom)');
	await page.getByTestId('modes-and-rules').tap();
	const dialog = page.getByRole('dialog', { name: 'Modes and rules' });
	await dialog.getByTestId('game-modes').getByText('Silent village').tap();
	await dialog.getByTestId('special-rules').getByText('Full moon').tap();
	// They are the game's, so they are changed in it, not deleted here.
	await expect(
		dialog.getByTestId('game-modes').getByRole('button', { name: /^Delete/ })
	).toHaveCount(0);
	await dialog.getByRole('button', { name: 'Close' }).tap();
	// The script chosen stays, and the mode's own list is still the game's.
	await expect(page.getByTestId('script-collection')).toHaveText('Village Wolves');
	await expect(page.getByTestId('script-choice')).toHaveText('Both');
	await page.getByRole('button', { name: 'Create game' }).tap();
	await expect(page).toHaveURL(/\/game\/[\w-]+\/setup$/);
	await page.reload();
	await expect(page.getByRole('main').getByText('Village Wolves')).toBeVisible();
	// The game keeps both, and reads them back.
	await toBoard(page);
	const info = await openGameInfo(page);
	await expect(info).toContainText('Silent village');
	await expect(info).toContainText('Full moon');
});

test('a mode from the Library joins the game, and leaves it', async ({ page }) => {
	await addGameModes(page);
	await openDesigner(page, VILLAGE);
	const section = page.getByTestId('designer-modes-and-rules');
	await section.getByTestId('modes-library').tap();
	const library = page.getByRole('dialog', { name: 'Add a mode or rule' });
	await library.getByTestId('library-modes').getByRole('button').first().tap();
	await expect(library).toHaveCount(0);
	await expect(section.getByTestId('held-pick')).toHaveCount(1);
	await section.getByRole('button', { name: /^Remove/ }).tap();
	await page.getByRole('alertdialog').getByRole('button', { name: 'Confirm' }).tap();
	await expect(section.getByTestId('held-pick')).toHaveCount(0);
});
