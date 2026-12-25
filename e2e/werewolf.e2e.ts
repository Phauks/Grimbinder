import { expect, test, type Page } from '@playwright/test';
import { addGameFiles } from './game-files.ts';
import { chooseCollection, chooseGame, chooseScript, toBoard } from './new-game.ts';
import { openStep } from './bag-steps.ts';
import { choose } from './night-two.ts';
import { boardSeat, putReminder } from './reminder-bank.ts';
import { pickNumber } from './number-select.ts';
import { pickExecuted, startExecution, toDayOne } from './execution.ts';
import { closePane, openPane, paneDay } from './players.ts';
import { leaveChecklist, walkName, walkNext, walkThrough } from './night-step.ts';

/**
 * Werewolf as a second game (Trevor, 2026-12-17: "Begin move to implement as alt game type"):
 * its script names the game, so choosing it on New game sets up Werewolf's counts. The rules
 * are Andrew Plotkin's, https://www.eblong.com/zarf/werewolf.html.
 */
test('Classic Werewolf starts from New game with two Werewolves and the rest Villagers', async ({
	page
}) => {
	await addGameFiles(page, 'werewolf');
	await page.goto('/new');
	await chooseGame(page, 'Werewolf');
	await chooseCollection(page, 'Werewolf');
	await chooseScript(page, 'Classic Werewolf');
	await page.getByRole('button', { name: 'Create game' }).tap();
	await expect(page).toHaveURL(/\/game\/[\w-]+\/setup$/);
	// The game is named apart from its script (Trevor, 2026-12-17).
	await expect(page.getByTestId('setup-game-name')).toHaveText('Werewolf');
	await expect(page.getByTestId('setup-script-name')).toContainText('Classic Werewolf');
	await pickNumber(page, 'Players', 7);
	await expect(page.getByTestId('player-count')).toHaveText('7');
	// Werewolf deals only good players and Werewolves, so the table has those two rows.
	const table = page.getByTestId('setup-table');
	await expect(table.locator('tbody tr')).toHaveCount(2);
	await expect(table.locator('tbody [data-current]')).toHaveText(['5', '2']);
	await expect(table.locator('thead [data-current]')).toHaveText('7');
	await openStep(page, 'Characters');
	// Its three characters are listed to choose from.
	for (const name of ['Villager', 'Seer', 'Werewolf'])
		await expect(
			page.getByRole('button', { name, exact: true }).and(page.locator('[aria-pressed]'))
		).toBeVisible();
	// In the game's own words, with only its own types, and its characters are not custom
	// (Trevor, 2026-12-17: "custom characters are simply those who are not bundled with the base game").
	await expect(table.locator('tbody th')).toHaveText(['Villagers', 'Werewolves']);
	await expect(page.getByTestId('count-traveller')).toHaveCount(0);
	for (const type of ['Travellers', 'Fabled', 'Loric'])
		await expect(page.getByRole('button', { name: type, exact: true })).toHaveCount(0);
	await expect(page.getByTestId('custom-tag')).toHaveCount(0);
	await expect(page.getByText('Bootlegger')).toHaveCount(0);
});

/**
 * Ultimate Werewolf as its own game (Trevor, 2026-12-18: every role, in stages), dealt by its
 * rulebook's table: one Werewolf for 6 to 8 players
 * (https://rulespal.com/ultimate-werewolf-ultimate-edition/rulebook, Game Setup).
 */
test('Ultimate Werewolf starts from New game with its own roles and one Werewolf for 7', async ({
	page
}) => {
	await page.goto('/new');
	await chooseGame(page, 'Ultimate Werewolf');
	await chooseCollection(page, 'Ultimate Werewolf');
	await chooseScript(page, 'Ultimate Werewolf');
	await page.getByRole('button', { name: 'Create game' }).tap();
	await expect(page).toHaveURL(/\/game\/[\w-]+\/setup$/);
	await pickNumber(page, 'Players', 7);
	const table = page.getByTestId('setup-table');
	await expect(table.locator('tbody th')).toHaveText(['Villagers', 'Werewolves']);
	await expect(table.locator('tbody [data-current]')).toHaveText(['6', '1']);
	await openStep(page, 'Characters');
	for (const name of ['Bodyguard', 'Witch', 'Lycan', 'Apprentice Seer', 'Wolf Cub', 'Minion'])
		await expect(
			page.getByRole('button', { name, exact: true }).and(page.locator('[aria-pressed]'))
		).toBeVisible();
	await expect(page.getByTestId('custom-tag')).toHaveCount(0);
	// The Werewolf team is one group with the Werewolves (Trevor, 2026-12-18), in the counts and
	// in the character list.
	await expect(page.getByTestId('count-werewolf-team')).toHaveCount(0);
	for (const name of ['Wolf Cub', 'Minion'])
		await page.getByRole('button', { name, exact: true }).and(page.locator('[aria-pressed]')).tap();
	await expect(page.getByTestId('count-werewolf')).toHaveText('2');
	await expect(page.getByText('Werewolf team', { exact: true })).toHaveCount(0);
});

/**
 * Cupid's Lovers die together (https://rulespal.com/ultimate-werewolf-ultimate-edition/rulebook,
 * Cupid): marking one Lover dead offers the other's death, and Confirm marks them dead too.
 */
test("Cupid's Lovers die together: one Lover's death offers the other's", async ({ page }) => {
	await page.goto('/new');
	await chooseGame(page, 'Ultimate Werewolf');
	await chooseCollection(page, 'Ultimate Werewolf');
	await chooseScript(page, 'Ultimate Werewolf');
	await page.getByRole('button', { name: 'Create game' }).tap();
	await toBoard(page);
	await choose(page, 1, 'Cupid');
	await choose(page, 2, 'Werewolf');
	await putReminder(page, 'Lover', 3);
	await putReminder(page, 'Lover', 4);
	await boardSeat(page, 3).tap();
	const sheet = page.locator('[data-scope="drawer"][data-part="content"]');
	await sheet.getByRole('combobox', { name: 'Status: Alive' }).tap();
	await page.getByRole('listbox').getByRole('option').nth(1).tap();
	const ask = page.getByRole('alertdialog', { name: 'Mark them dead too?' });
	await expect(ask).toContainText('Seat 4');
	await ask.getByRole('button', { name: 'Confirm', exact: true }).tap();
	await expect(ask).toBeHidden();
	await page.keyboard.press('Escape');
	await expect(boardSeat(page, 4)).toHaveAttribute('aria-label', /dead/);
});

/**
 * End game names the game's own teams, and a player who wins on their own beside them
 * (https://rulespal.com/ultimate-werewolf-ultimate-edition/rulebook, Tanner): the dead Tanner
 * is already picked with the Villagers once the Werewolf is dead.
 */
test('End game picks the Villagers and the dead Tanner', async ({ page }, testInfo) => {
	await page.goto('/new');
	await chooseGame(page, 'Ultimate Werewolf');
	await chooseCollection(page, 'Ultimate Werewolf');
	await chooseScript(page, 'Ultimate Werewolf');
	await page.getByRole('button', { name: 'Create game' }).tap();
	await toBoard(page);
	await choose(page, 1, 'Tanner');
	await choose(page, 2, 'Werewolf');
	await choose(page, 3, 'Seer');
	const sheet = page.locator('[data-scope="drawer"][data-part="content"]');
	const kill = async (number: number) => {
		await boardSeat(page, number).tap();
		await sheet.getByRole('combobox', { name: 'Status: Alive' }).tap();
		await page.getByRole('listbox').getByRole('option').nth(1).tap();
	};
	const end = page.getByRole('alertdialog', { name: 'End game?' });
	await kill(1);
	await page.keyboard.press('Escape');
	await expect(sheet).toBeHidden();
	await expect(end).toBeHidden();
	await kill(2);
	await expect(end).toBeVisible();
	const winner = end.getByRole('combobox', { name: 'Winner' });
	await expect(winner).toContainText(/Villagers\s*and/);
	await expect(winner).toContainText('Tanner');
	await end.screenshot({ path: `test-results/tanner-wins-${testInfo.project.name}.png` });
	await winner.tap();
	// Each team with the Tanner and without, for three teams, and Not recorded.
	await expect(page.getByRole('option')).toHaveCount(7);
	await expect(page.getByRole('option', { name: /^Vampires/ })).toHaveCount(2);
	await page.screenshot({ path: `test-results/tanner-winners-${testInfo.project.name}.png` });
	await page.getByRole('option', { name: /^Villagers\s*and/ }).tap();
	await end.getByRole('button', { name: 'Confirm', exact: true }).tap();
	await expect(page.getByTestId('game-over')).toContainText('Villagers won');
});

/**
 * Lovers on different teams win as the last two alive (the same rulebook, Lovers): End game
 * picks their own team, not the Werewolves, who would be as many as everyone else.
 */
test('End game picks the Lovers when a Werewolf and a Seer are the last two', async ({ page }) => {
	test.slow();
	await page.goto('/new');
	await chooseGame(page, 'Ultimate Werewolf');
	await chooseCollection(page, 'Ultimate Werewolf');
	await chooseScript(page, 'Ultimate Werewolf');
	await expect(page.getByTestId('how-to-win')).toContainText('Lovers');
	await page.getByRole('button', { name: 'Create game' }).tap();
	await toBoard(page);
	await choose(page, 1, 'Werewolf');
	await choose(page, 2, 'Seer');
	await choose(page, 3, 'Cupid');
	const seats = await page.getByTestId('seat').count();
	await putReminder(page, 'Lover', 1);
	await putReminder(page, 'Lover', 2);
	const sheet = page.locator('[data-scope="drawer"][data-part="content"]');
	for (let number = 3; number <= seats; number++) {
		await boardSeat(page, number).tap();
		await sheet.getByRole('combobox', { name: 'Status: Alive' }).tap();
		await page.getByRole('listbox').getByRole('option').nth(1).tap();
		if (number === seats) break;
		await page.keyboard.press('Escape');
		await expect(sheet).toBeHidden();
	}
	const end = page.getByRole('alertdialog', { name: 'End game?' });
	await expect(end.getByRole('combobox', { name: 'Winner' })).toContainText('Lovers');
	await expect(end.getByRole('combobox', { name: 'How it ended' })).toContainText('Cupid');
	await end.screenshot({ path: `test-results/lovers-win-${test.info().project.name}.png` });
	await end.getByRole('button', { name: 'Confirm', exact: true }).tap();
	await expect(page.getByTestId('game-over')).toContainText('Lovers won');
});

test('the day names the player the Enchantress silenced and the one the Old Hag sent away', async ({
	page
}) => {
	await page.goto('/new');
	await chooseGame(page, 'Ultimate Werewolf');
	await chooseCollection(page, 'Ultimate Werewolf');
	await chooseScript(page, 'Ultimate Werewolf');
	await page.getByRole('button', { name: 'Create game' }).tap();
	await toBoard(page);
	const cast = ['Werewolf', 'Enchantress', 'Old Hag', 'Seer'];
	for (const [i, name] of cast.entries()) await choose(page, i + 1, name);
	const seats = await page.getByTestId('seat').count();
	for (let number = cast.length + 1; number <= seats; number++)
		await choose(page, number, 'Villager');
	await toDayOne(page);
	await putReminder(page, 'Silenced', 4);
	await putReminder(page, 'Banished', 5);
	const day = await paneDay(page);
	await expect(day.locator('li[data-character="enchantress"]')).toContainText(/silenced\s*Seer/i);
	await expect(day.locator('li[data-character="oldhag"]')).toContainText(/sent away\s*Villager/i);
	await day.locator('li[data-character="oldhag"]').scrollIntoViewIfNeeded();
	await page.screenshot({ path: `test-results/sent-away-${test.info().project.name}.png` });
});

/**
 * A third team in its own colour (Trevor, 2026-12-22, option A: "The game picks each team's
 * colour"): Ultimate Werewolf's Vampires are purple, and the alive counts, the alignment picker
 * and End game have every team.
 */
test('Ultimate Werewolf shows its Vampires in their own colour, everywhere a team is', async ({
	page
}) => {
	await page.goto('/new');
	await chooseGame(page, 'Ultimate Werewolf');
	await chooseCollection(page, 'Ultimate Werewolf');
	await chooseScript(page, 'Ultimate Werewolf');
	await page.getByRole('button', { name: 'Create game' }).tap();
	await toBoard(page);
	await choose(page, 1, 'Seer');
	await choose(page, 2, 'Werewolf');
	// Two teams in play fold into one pill, with no count for teams nobody is on.
	const pane = await openPane(page, 'Day');
	const counts = pane.getByTestId('day-counts');
	await expect(counts.locator('.teams').getByRole('button')).toHaveText(['1', '8/8', '1']);
	await closePane(page);
	await choose(page, 3, 'Vampire');
	await choose(page, 4, 'Tanner');
	const purple = 'rgb(125, 63, 152)';

	// The alive counts: the living first, then every team in play, the Tanner's own too (Trevor,
	// 2026-12-23, "A. Living first, then every team"), and a tap says who is behind one.
	await openPane(page, 'Day');
	await expect(counts.locator('.segments').getByRole('button')).toHaveText([
		'8/8',
		'1',
		'1',
		'1',
		'1'
	]);
	await expect(counts.getByTestId('alive-other')).toHaveAccessibleName('1 other teams alive');
	await expect(counts.getByTestId('alive-good')).toHaveAccessibleName('1 villagers alive');
	await expect(counts.getByTestId('alive-evil')).toHaveAccessibleName('1 werewolves alive');
	const vampires = counts.getByTestId('alive-vampires');
	await expect(vampires).toHaveAccessibleName('1 vampires alive');
	await expect(vampires).toHaveCSS('background-color', purple);
	await closePane(page);

	// The seat's alignment: the two other teams, each a button.
	await boardSeat(page, 3).tap();
	const sheet = page.locator('[data-scope="drawer"][data-part="content"]');
	await sheet.getByRole('button', { name: 'Seat actions' }).tap();
	await page.getByRole('dialog').getByRole('button', { name: 'Change alignment' }).last().tap();
	const ask = page.getByRole('dialog', { name: 'Alignment', exact: true });
	await expect(ask.locator('[data-character-id="vampire"]')).toHaveAttribute(
		'data-team',
		'team-purple'
	);
	await expect(ask.getByText('Vampires', { exact: true })).toHaveCSS('background-color', purple);
	await expect(ask.locator('.becomes').getByRole('button')).toHaveText(['Villagers', 'Werewolves']);
	await ask.getByRole('button', { name: 'Werewolves' }).tap();
	await expect(ask).toBeHidden();
	await expect(sheet).toContainText('Werewolves');
	await sheet.getByRole('button', { name: 'Seat actions' }).tap();
	await page.getByRole('dialog').getByRole('button', { name: 'Change alignment' }).last().tap();
	await ask.getByRole('button', { name: 'Vampires' }).tap();
	await page.keyboard.press('Escape');

	// End game records the third team, in its colour.
	const menu = await openPane(page, 'Session');
	await menu.getByRole('button', { name: 'End game' }).tap();
	const end = page.getByRole('alertdialog', { name: 'End game?' });
	await end.getByRole('combobox', { name: 'Winner' }).tap();
	await expect(page.getByRole('option')).toHaveText([
		'Villagers',
		'Werewolves',
		'Vampires',
		'Not recorded'
	]);
	await page.getByRole('option', { name: 'Vampires' }).tap();
	await end.getByRole('button', { name: 'Confirm', exact: true }).tap();
	const over = page.getByTestId('game-over');
	await expect(over).toHaveText('Game over: Vampires won');
	await expect(over).toHaveCSS('background-color', purple);
});

/** An Ultimate Werewolf game whose first seats hold `cast` and the rest Villagers. */
async function castGame(page: Page, cast: string[]): Promise<void> {
	await page.goto('/new');
	await chooseGame(page, 'Ultimate Werewolf');
	await chooseCollection(page, 'Ultimate Werewolf');
	await chooseScript(page, 'Ultimate Werewolf');
	await page.getByRole('button', { name: 'Create game' }).tap();
	await toBoard(page);
	for (const [i, name] of cast.entries()) await choose(page, i + 1, name);
	const seats = await page.getByTestId('seat').count();
	for (let number = cast.length + 1; number <= seats; number++)
		await choose(page, number, 'Villager');
}

/**
 * The Trouble Maker's day has two executions, one after the other, and the Martyr may take the
 * place of either player (https://rulespal.com/ultimate-werewolf-ultimate-edition/rulebook).
 */
test('the Trouble Maker’s day goes on to a second execution, where the Martyr steps in', async ({
	page
}) => {
	test.slow();
	await castGame(page, ['Werewolf', 'Trouble Maker', 'Martyr', 'Seer']);
	await toDayOne(page);
	await putReminder(page, 'Two Executions', 2);
	await startExecution(page);
	const ask = await pickExecuted(page, 'Seat 5');
	const keep = ask.getByRole('checkbox', { name: 'Keep the day going', includeHidden: true });
	await expect(keep).toBeChecked();
	await page.screenshot({ path: `test-results/two-executions-${test.info().project.name}.png` });
	await ask.getByRole('button', { name: 'Confirm', exact: true }).tap();
	await expect(ask).toBeHidden();
	await expect(boardSeat(page, 5)).toHaveAttribute('aria-label', /dead/);

	// Still the same day, and the second execution doesn't start on the first player.
	await startExecution(page);
	await expect(page.getByTestId('execution-pick-question')).toHaveText(
		'Choose the executed player'
	);
	await pickExecuted(page, 'Seat 4');
	await expect(ask.getByRole('combobox', { name: 'Execution' })).toContainText('Seat 4');
	await expect(keep).not.toBeChecked();
	await ask
		.locator('[data-scope="switch"][data-part="root"]')
		.filter({ hasText: 'Martyr is executed instead' })
		.tap();
	await page.screenshot({ path: `test-results/martyr-${test.info().project.name}.png` });
	await ask.getByRole('button', { name: 'Confirm', exact: true }).tap();
	await expect(ask).toBeHidden();
	await expect(boardSeat(page, 3)).toHaveAttribute('aria-label', /dead/);
	await expect(boardSeat(page, 4)).not.toHaveAttribute('aria-label', /dead/);
});

/**
 * The Doppelganger takes over the role and team of the player they chose when that player dies
 * (the same rulebook, Doppelganger).
 */
test('the Doppelganger is offered the role of the player they chose once that player dies', async ({
	page
}) => {
	await castGame(page, ['Werewolf', 'Doppelganger', 'Seer']);
	await putReminder(page, 'Double', 1);
	await boardSeat(page, 1).tap();
	const sheet = page.locator('[data-scope="drawer"][data-part="content"]');
	await sheet.getByRole('combobox', { name: 'Status: Alive' }).tap();
	await page.getByRole('listbox').getByRole('option').nth(1).tap();
	const ask = page.getByRole('alertdialog', { name: 'Change character?' });
	await expect(ask).toContainText('Doppelganger');
	await expect(ask).toContainText('Werewolves');
	await page.screenshot({ path: `test-results/doppelganger-${test.info().project.name}.png` });
	await ask.getByRole('button', { name: 'Confirm', exact: true }).tap();
	await expect(ask).toBeHidden();
	await page.keyboard.press('Escape');
	await expect(boardSeat(page, 2)).toHaveAttribute('aria-label', /Werewolf/);
	// A Werewolf still lives, so the game goes on.
	await expect(page.getByRole('alertdialog', { name: 'End game?' })).toBeHidden();
});

/**
 * Every Werewolf role chooses the night's player with the others, so the step is there though
 * nobody was dealt a plain Werewolf (the same rulebook, Lone Wolf: "wakes with them every night
 * to choose a victim").
 */
test('a Wolf Cub and a Lone Wolf wake together as the Werewolves', async ({ page }) => {
	await castGame(page, ['Wolf Cub', 'Lone Wolf', 'Seer']);
	await page
		.getByRole('list', { name: 'Reminder bank' })
		.locator('..')
		.getByRole('button', { name: 'Start game', exact: true })
		.tap();
	const ask = page.getByRole('alertdialog', { name: 'Start the game?' });
	await expect(walkThrough(page).or(ask)).toBeVisible();
	if (await ask.isVisible()) await ask.getByRole('button', { name: 'Confirm', exact: true }).tap();
	await leaveChecklist(page);
	for (let i = 0; i < 5 && (await walkName(page).textContent()) !== 'Werewolf'; i++)
		await walkNext(page).tap();
	await expect(walkName(page)).toHaveText('Werewolf');
	await expect(walkThrough(page)).toContainText('Seat 1');
	await expect(walkThrough(page)).toContainText('Seat 2');
	await page.screenshot({ path: `test-results/shared-wolves-${test.info().project.name}.png` });
	// Their Dead reminder is in the bank and marks the player dead at once, as a Werewolf's does.
	await putReminder(page, 'Dead', 5);
	await expect(boardSeat(page, 5)).toHaveAttribute('aria-label', /dead/);
	await page.screenshot({ path: `test-results/shared-kill-${test.info().project.name}.png` });
});
