import { expect, test, type Page } from '@playwright/test';
import { chooseGame, pickOption } from './new-game.ts';

/**
 * A game of elections in the Game designer, changed on the game's own board (Trevor picked
 * "Edit on the game's own tracks", 2026-12-22): start from one of the app's, tap a space on a
 * track or a quest, and change what happens there.
 */
async function openElections(page: Page, startFrom: string): Promise<void> {
	await page.goto('/build-mode');
	const builder = page.getByTestId('mode-builder');
	await builder.getByRole('combobox', { name: 'Game', exact: true }).tap();
	await page.getByRole('option', { name: /^None, a new game/ }).tap();
	await builder.getByRole('textbox', { name: /^Id/ }).fill('my-game');
	await builder.getByRole('textbox', { name: /^Name/ }).first().fill('My Game');
	const start = page.getByTestId('election-start');
	await expect(start).toBeDisabled();
	await page.getByTestId('designer-played').getByText('Elections', { exact: true }).tap();
	await expect(start).toBeEnabled();
	if ((await start.textContent())?.trim() !== startFrom) await pickOption(page, start, startFrom);
}

/** The Output tab's problems and JSON, back on the editor after. */
async function readJson(page: Page): Promise<string> {
	const output = page.getByRole('tab', { name: /^Output/ });
	await output.tap();
	const text = (await page.getByTestId('mode-builder-json').textContent()) ?? '';
	await expect(page.getByTestId('mode-builder-problems')).toHaveText('None');
	const edit = page.getByRole('tab', { name: 'Edit', exact: true });
	if (await edit.isVisible()) await edit.tap();
	return text;
}

test('a track is changed on the board players see, and the game is saved and picked', async ({
	page
}) => {
	await openElections(page, 'Crooked Council');
	const crooked = page.getByTestId('election-track-crooked');
	const panel = page.getByTestId('election-space');

	// A bigger table has powers of its own.
	await page.getByTestId('election-sizes').getByText('7 to 8 players').tap();
	const third = crooked.getByRole('button').filter({ hasText: /^\s*3/ });
	await third.tap();
	await expect(third).toHaveAttribute('aria-pressed', 'true');
	await expect(panel).toContainText('Crooked law, space 3');
	await expect(third).toContainText('Appoint a mayor');
	await pickOption(page, page.getByTestId('election-power'), 'Run out of town');
	await expect(third).toContainText('Run out of town');
	await page.getByTestId('election-sizes').getByText('9 to 10 players').tap();
	await expect(third).toContainText('Appoint a mayor');

	await expect(third).not.toContainText('Veto opens');
	await panel.getByRole('checkbox', { name: 'Veto opens here' }).check({ force: true });
	await expect(third).toContainText('Veto opens');

	// The last space wins the game, so its settings are off, in place.
	const last = crooked.getByRole('button').filter({ hasText: 'win' }).last();
	await last.tap();
	await expect(page.getByTestId('election-power')).toBeDisabled();

	expect(await readJson(page)).toContain('"id": "my-game"');
	await page.getByRole('button', { name: 'Save', exact: true }).tap();
	await expect(page.getByRole('button', { name: 'Saved', exact: true })).toBeDisabled();
	await page.goto('/new');
	await chooseGame(page, 'My Game (Custom)');
});

test('a quest is changed on the board, and days and nights come back as they were', async ({
	page
}) => {
	await openElections(page, 'Avalon');
	const board = page.getByTestId('election-quest-board');
	const quests = board.getByRole('button');
	await expect(quests).toHaveCount(5);
	await quests.nth(1).tap();
	const size = page.getByTestId('election-team-size');
	const before = Number((await size.textContent())?.trim());
	await pickOption(page, size, String(before + 1));
	await expect(quests.nth(1)).toContainText(String(before + 1));
	await pickOption(page, page.getByTestId('election-fails-needed'), '2');
	await expect(quests.nth(1)).toContainText('2 fails');

	const way = page.getByTestId('designer-played');
	await way.getByText('Days and nights', { exact: true }).tap();
	await expect(board).toHaveCount(0);
	await way.getByText('Elections', { exact: true }).tap();
	await expect(quests.nth(1)).toContainText(String(before + 1));
});

// Its tests, written the way a board game's are (M100): players by role, then what happens and
// what must be so in the game's own offices, cards and teams.
test('writes a test of the game from its own roles, elections and cards', async ({ page }) => {
	await openElections(page, 'Crooked Council');
	const tests = page.getByTestId('designer-tests');
	const status = tests.getByTestId('tests-status');
	await tests.getByRole('button', { name: 'Add a test' }).tap();
	await expect(tests.getByTestId('tests-checks')).toContainText('5 players');
	await tests.getByTestId('tests-run').tap();
	await expect(status).toHaveText('1 of 1 pass on this version');

	// The picker stays open: a tap for each player.
	await tests.getByRole('button', { name: 'Add a player' }).tap();
	const picker = page.getByRole('dialog', { name: 'Add a player' });
	const role = (name: string) => picker.getByRole('button', { name: new RegExp(`^${name}`) });
	for (const count of [1, 2, 3]) {
		await role('Settler').tap();
		await expect(role('Settler')).toContainText(String(count));
	}
	await role('Outlaw').tap();
	await role('The Kingpin').tap();
	await picker.getByRole('button', { name: 'Close' }).tap();

	const entry = page.getByTestId('test-entry');
	const form = entry.getByTestId('test-entry-form');
	const confirm = page.getByRole('button', { name: 'Confirm' });
	await tests.getByRole('button', { name: 'Add a step' }).tap();
	await pickOption(page, form, 'Cards already on their tracks');
	await pickOption(page, entry.getByRole('combobox', { name: 'Crooked law' }), '3');
	await confirm.tap();
	await tests.getByRole('button', { name: 'Add a step' }).tap();
	await pickOption(page, form, 'Nominated and elected');
	await entry.getByRole('combobox', { name: 'Elected' }).tap();
	await page.getByRole('option', { name: /Eve/ }).tap();
	await page.keyboard.press('Escape');
	await confirm.tap();
	await expect(tests).toContainText('Eve nominated and elected');

	await tests.getByRole('button', { name: 'Add a check' }).tap();
	await pickOption(page, form, 'A team wins');
	await pickOption(page, entry.getByRole('combobox', { name: 'Team' }), 'Settlers');
	await confirm.tap();
	await tests.getByTestId('tests-run').tap();
	await expect(status).toHaveText('0 of 1 pass on this version');

	// Tapped, the check opens to be put right.
	await tests.getByRole('button', { name: /Settlers win/ }).tap();
	await pickOption(page, entry.getByRole('combobox', { name: 'Team' }), 'Outlaws');
	await confirm.tap();
	await tests.getByTestId('tests-run').tap();
	await expect(status).toHaveText('1 of 1 pass on this version');
	expect(await readJson(page)).toContain('"id": "my-game"');
});

// Trevor picked "each step opens its own page" for How it plays, 2026-12-23.
test('a step of How it plays opens its own page, whose details go to their settings', async ({
	page
}) => {
	await openElections(page, 'Avalon');
	await page.getByRole('tab', { name: 'How it plays' }).tap();
	await page.getByTestId('flow-quest').tap();
	const opened = page.getByTestId('flow-page');
	await expect(opened.getByRole('heading', { name: 'Quest' })).toBeVisible();
	await expect(opened.getByTestId('flow-step-play')).toContainText('Success');
	// What to play on is chosen when the game starts, so it has no setting here.
	await opened.getByRole('tab', { name: 'Set up' }).tap();
	await expect(opened.getByTestId('flow-step-device').getByRole('button')).toHaveCount(0);

	await opened.getByRole('tab', { name: 'Nominate' }).tap();
	await opened.getByRole('button', { name: 'Pick a team' }).tap();
	await expect(page.getByRole('tab', { name: 'Settings' })).toHaveAttribute(
		'aria-selected',
		'true'
	);
	await expect(page.getByTestId('election-quest-board')).toBeInViewport();
});
