import { expect, test } from '@playwright/test';
import { chooseGame, pickOption } from './new-game.ts';
import { openDesigner, readJson } from './table-designer.ts';

/**
 * A game of elections in the Game designer, changed on the game's own board (Trevor picked
 * "Edit on the game's own tracks", 2026-12-22): start from a plain game of that shape, tap a space on a
 * track or a quest, and change what happens there.
 */
test('a track is changed on the board players see, and the game is saved and picked', async ({
	page
}) => {
	await openDesigner(page, 'Elections', 'Cards on tracks');
	const track = page.getByTestId('election-track-red');
	const panel = page.getByTestId('designer-space');

	// A bigger table has powers of its own.
	await page.getByTestId('election-sizes').getByText('7 to 8 players').tap();
	const third = track.getByRole('button').filter({ hasText: /^\s*3/ });
	await third.tap();
	await expect(third).toHaveAttribute('aria-pressed', 'true');
	await expect(panel).toContainText('Red card, space 3');
	await expect(third).toContainText('Choose the next leader');
	await pickOption(page, page.getByTestId('election-power'), 'Put a player out');
	await expect(third).toContainText('Put a player out');
	await page.getByTestId('election-sizes').getByText('9 to 10 players').tap();
	await expect(third).toContainText('Choose the next leader');

	await expect(third).not.toContainText('Veto opens');
	await panel.getByRole('checkbox', { name: 'Veto opens here' }).check({ force: true });
	await expect(third).toContainText('Veto opens');

	// The pictures on its table are picked as a character's icon is (Trevor, 2027-01-02).
	await page.getByRole('button', { name: 'Choose, Picture: card backs' }).tap();
	const window = page.getByRole('dialog', { name: 'Picture: card backs' });
	await window.getByRole('searchbox', { name: 'Search emoji' }).fill('scroll');
	await window.getByRole('img', { name: 'scroll', exact: true }).tap();
	await window.getByRole('button', { name: 'Confirm' }).tap();
	await expect(window).toBeHidden();
	expect(await readJson(page)).toContain('"back": "/data/icons/emoji/scroll.svg"');

	// The last space wins the game, so its settings are off, in place.
	const last = track.getByRole('button').filter({ hasText: 'win' }).last();
	await last.tap();
	await expect(page.getByTestId('election-power')).toBeDisabled();

	expect(await readJson(page)).toContain('"id": "my-game"');
	await page.getByRole('button', { name: 'Save', exact: true }).tap();
	await expect(page.getByRole('button', { name: 'Saved', exact: true })).toBeDisabled();
	await page.goto('/new-game');
	await chooseGame(page, 'My Game (Custom)');
});

test('a quest is changed on the board, and days and nights come back as they were', async ({
	page
}) => {
	await openDesigner(page, 'Elections', 'Quests');
	const board = page.getByTestId('election-quest-board');
	const quests = board.getByRole('button');
	await expect(quests).toHaveCount(5);
	await quests.nth(1).tap();
	const size = page.getByTestId('election-team-size');
	const before = Number((await size.textContent())?.trim());
	await pickOption(page, size, String(before + 1));
	await expect(quests.nth(1)).toContainText(String(before + 1));
	await pickOption(page, page.getByTestId('election-fails-needed'), '2');
	await expect(quests.nth(1)).toContainText('2 to fail');

	const way = page.getByTestId('designer-played');
	await way.getByText('Days and nights', { exact: true }).tap();
	await expect(board).toHaveCount(0);
	await way.getByText('Elections', { exact: true }).tap();
	await expect(quests.nth(1)).toContainText(String(before + 1));
});

// Its tests, written the way a board game's are (M100): players by role, then what happens and
// what must be so in the game's own offices, cards and teams.
test('writes a test of the game from its own roles, elections and cards', async ({ page }) => {
	await openDesigner(page, 'Elections', 'Cards on tracks');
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
		await role('Blue player').tap();
		await expect(role('Blue player')).toContainText(String(count));
	}
	await role('Red player').tap();
	await role('Red leader').tap();
	await picker.getByRole('button', { name: 'Close' }).tap();

	const entry = page.getByTestId('test-entry');
	const form = entry.getByTestId('test-entry-form');
	const confirm = page.getByRole('button', { name: 'Confirm' });
	await tests.getByRole('button', { name: 'Add a step' }).tap();
	await pickOption(page, form, 'Cards already on their tracks');
	await pickOption(page, entry.getByRole('combobox', { name: 'Red card' }), '3');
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
	await pickOption(page, entry.getByRole('combobox', { name: 'Team' }), 'Blue team');
	await confirm.tap();
	await tests.getByTestId('tests-run').tap();
	await expect(status).toHaveText('0 of 1 pass on this version');

	// Tapped, the check opens to be put right.
	await tests.getByRole('button', { name: /Blue team win/ }).tap();
	await pickOption(page, entry.getByRole('combobox', { name: 'Team' }), 'Red team');
	await confirm.tap();
	await tests.getByTestId('tests-run').tap();
	await expect(status).toHaveText('1 of 1 pass on this version');
	expect(await readJson(page)).toContain('"id": "my-game"');
});

// Trevor picked "each step opens its own page" for How it plays, 2026-12-23.
test('a step of How it plays opens its own page, whose details go to their settings', async ({
	page
}) => {
	await openDesigner(page, 'Elections', 'Quests');
	await page.getByRole('tab', { name: 'How it plays' }).tap();
	await page.getByTestId('flow-quest').tap();
	const opened = page.getByTestId('flow-page');
	await expect(opened.getByRole('heading', { name: 'Quest' })).toBeVisible();
	await expect(opened.getByTestId('flow-step-play')).toContainText('Pass');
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
