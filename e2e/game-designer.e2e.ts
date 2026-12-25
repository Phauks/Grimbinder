import { expect, test, type Page } from '@playwright/test';
import { addGameFiles } from './game-files.ts';
import { openModesAndRules, pickOption } from './new-game.ts';
import { pageAction } from './page-actions.ts';

// The Game designer in Prepare (Trevor, 2026-10-31: an interactive mode creator built from the
// format itself; he picked a form drawn from the format guide). Every part and field comes
// from the guide, the file is checked as it is made, and Save adds it to this device's own.

test('builds a special rule without JSON, saves it on this device, and shares it', async ({
	page
}) => {
	await page.goto('/build-game');
	await expect(page.getByRole('heading', { name: 'Game designer', level: 1 })).toBeVisible();
	const builder = page.getByTestId('game-designer');
	const save = page.getByRole('button', { name: 'Save', exact: true });
	await expect(save).toBeDisabled();

	// Nothing to pick: the parts say what the file is (Trevor, 2026-11-01).
	await expect(builder.getByRole('combobox', { name: 'Makes' })).toHaveCount(0);
	await builder.getByRole('textbox', { name: /^Id/ }).fill('quiet-nights');
	await builder.getByRole('textbox', { name: /^Name/ }).fill('Quiet Nights');

	// A rule's own part, from the guide: its lines, added one at a time.
	const text = builder.locator('[data-part="text"]');
	await text.getByRole('button', { name: 'Add a line' }).tap();
	await text.getByRole('textbox', { name: 'Line 1' }).fill('Nobody talks at night.');

	// A part with kinds and fields: its own table, its settings usable while it is off.
	const deaths = builder.locator('[data-part="deaths"]');
	await expect(deaths).toHaveAttribute('data-off', '');
	await deaths.getByRole('checkbox', { includeHidden: true }).check({ force: true });
	await expect(deaths).not.toHaveAttribute('data-off');

	// The checker Import uses lists what is missing, always in view, with where it is.
	const problems = page.getByTestId('game-designer-problems');
	const output = page.getByRole('tab', { name: /^Output/ });
	if (await output.isVisible()) await output.tap();
	await expect(problems).toHaveText(
		'setup.deaths.instructions the Storyteller runs this section, so say what they do'
	);
	await expect(save).toBeDisabled();
	// Tapping the problem goes to the setting: the part's Storyteller instructions.
	await problems.getByRole('button').tap();
	const instructions = deaths.locator('[data-note="instructions"]');
	await expect(instructions).toBeFocused();
	await instructions.tap();
	await page
		.getByTestId('game-designer-note')
		.getByRole('textbox', { name: /^Storyteller instructions/ })
		.fill('Announce no deaths at dawn.');
	await page.keyboard.press('Escape');
	await expect(instructions).toHaveAttribute('data-set', '');
	if (await output.isVisible()) await output.tap();
	await expect(problems).toHaveText('No problems');
	// The output's JSON holds the part, and its lines go to its settings.
	await expect(page.getByTestId('game-designer-json')).toContainText('"instructions": "Announce');
	await expect(page.getByTestId('game-designer-kind')).toHaveText('Special rule');
	await expect(save).toBeEnabled();
	await save.tap();
	await expect(page.getByRole('button', { name: 'Saved', exact: true })).toBeDisabled();
	expect(await page.evaluate(() => localStorage.getItem('grim-games:custom-rules:v1'))).toContain(
		'quiet-nights'
	);
	// Shared like any mode file.
	await (await pageAction(page, 'Share Quiet Nights')).tap();
	await expect(
		page.getByRole('dialog', { name: 'Share Quiet Nights' }).getByTestId('share-url')
	).toHaveValue(/\/new#m=1\./);
});

// Trevor, 2026-12-23: "allow 0/1/2/3" for the Demon's bluffs, in place of "standard" or none.
test('a rule gives the Demon 0 to 3 bluffs, chosen from a list', async ({ page }) => {
	await page.goto('/build-game');
	const builder = page.getByTestId('game-designer');
	await builder.getByRole('textbox', { name: /^Id/ }).fill('one-bluff');
	await builder.getByRole('textbox', { name: /^Name/ }).fill('One Bluff');
	const bluffs = builder.locator('[data-part="bluffs"]');
	await bluffs.getByRole('checkbox', { includeHidden: true }).check({ force: true });
	await bluffs.getByRole('combobox', { name: /^How many/ }).tap();
	await expect(page.getByRole('option')).toHaveText(['0', '1', '2', '3']);
	await page.getByRole('option', { name: '1', exact: true }).tap();
	const output = page.getByRole('tab', { name: /^Output/ });
	if (await output.isVisible()) await output.tap();
	await expect(page.getByTestId('game-designer-problems')).toHaveText('No problems');
	await expect(page.getByTestId('game-designer-json')).toContainText('"count": 1');
	await expect(page.getByTestId('game-designer-kind')).toHaveText('Special rule');
});

// One format, auto-labelled (Trevor, 2026-11-01): a part that sets up the whole game makes the
// file a game mode, and Save files it with the game modes, which New game lists.
test('a file that deals the game is labelled a game mode and saved as one', async ({ page }) => {
	await page.goto('/build-game');
	const builder = page.getByTestId('game-designer');
	await builder.getByRole('textbox', { name: /^Id/ }).fill('dead-wake');
	await builder.getByRole('textbox', { name: /^Name/ }).fill('Dead Wake');
	const kind = page.getByTestId('game-designer-kind');
	const output = page.getByRole('tab', { name: /^Output/ });
	const settings = page.getByRole('tab', { name: 'Settings' });
	if (await output.isVisible()) await output.tap();
	await expect(kind).toHaveText('Special rule');
	if (await settings.isVisible()) await settings.tap();
	await expect(builder.getByTestId('game-designer-group-wholeGame')).toBeVisible();
	const assignment = builder.locator('[data-part="assignment"]');
	await assignment.getByRole('checkbox', { includeHidden: true }).check({ force: true });
	// A rule part on a game mode: the dead wake on the first night.
	const text = builder.locator('[data-part="text"]');
	await text.getByRole('button', { name: 'Add a line' }).tap();
	await text.getByRole('textbox', { name: 'Line 1' }).fill('The dead wake.');
	if (await output.isVisible()) await output.tap();
	await expect(kind).toHaveText(/^Game mode, because it sets /);
	await expect(page.getByTestId('game-designer-problems')).toHaveText('No problems');
	await page.getByRole('button', { name: 'Save', exact: true }).tap();
	await expect(page.getByRole('button', { name: 'Saved', exact: true })).toBeDisabled();
	expect(await page.evaluate(() => localStorage.getItem('grim-games:custom-modes:v1'))).toContain(
		'dead-wake'
	);
	await page.goto('/new');
	// Every mode but Standard is marked Beta where it is picked (Trevor, 2026-12-16).
	const picks = await openModesAndRules(page);
	await expect(
		picks.getByRole('checkbox', { name: 'Dead Wake (Beta)', includeHidden: true })
	).toHaveCount(1);
});

test('a problem keeps Save off and is listed with where it is', async ({ page }) => {
	await page.goto('/build-game');
	const builder = page.getByTestId('game-designer');
	await builder.getByRole('textbox', { name: /^Id/ }).fill('Bad Id');
	await builder.getByRole('textbox', { name: /^Name/ }).fill('Bad');
	await expect(page.getByRole('button', { name: 'Save', exact: true })).toBeDisabled();
	const output = page.getByRole('tab', { name: /^Output · 1 problem/ });
	if (await output.isVisible()) await output.tap();
	await expect(page.getByTestId('game-designer-problems')).toContainText('id must be lower-case');
});

test('changing a setting of a part that is off turns it on, and each setting links to the guide', async ({
	page
}) => {
	await page.goto('/build-game');
	const builder = page.getByTestId('game-designer');
	const pool = builder.locator('[data-part="pool"]');
	await expect(pool).toHaveAttribute('data-off', '');
	// Trevor, 2026-11-01: "while something is disabled, you should still be able to open the menus".
	await pool.getByRole('combobox', { name: /^Kind/ }).tap();
	await page.getByRole('option', { name: /^Every character/ }).tap();
	await expect(pool).not.toHaveAttribute('data-off');
	await expect(pool.getByRole('checkbox', { includeHidden: true })).toBeChecked();

	// The guide opens at the setting's own row.
	await builder.getByRole('button', { name: 'Guide: Name', exact: true }).tap();
	const guide = page.getByTestId('mode-guide');
	await expect(guide.locator('[data-target]')).toContainText('name');
	await expect(guide.locator('[data-target]')).toBeInViewport();
});

test('opens a built-in mode as a copy to start from', async ({ page }) => {
	await page.goto('/build-game');
	await (await pageAction(page, 'Open a mode or rule')).tap();
	const open = page.getByTestId('saved-modes');
	await open.getByText('Whale Buffet', { exact: true }).tap();
	const builder = page.getByTestId('game-designer');
	await expect(builder.getByRole('textbox', { name: /^Id/ })).toHaveValue(/-copy$/);
	await expect(builder.getByRole('textbox', { name: /^Name/ })).toHaveValue('Whale Buffet');
	// The output lists the app's own modes and rules it conflicts with, played together
	// (Trevor, 2026-12-17: they stack, and the conflicts are shown).
	const clashes = page.getByTestId('game-designer-clashes');
	if (!(await clashes.isVisible())) await page.getByRole('tab', { name: /^Output/ }).tap();
	await expect(clashes.locator('li').filter({ hasText: 'Sushi Buffet' })).toContainText(
		'Both change'
	);
});

// Request feature (Trevor, 2026-11-01): the Report form opens as an enhancement request
// with what is on the builder as removable details.
test('Request feature opens the Report form with the mode being built', async ({ page }) => {
	await page.goto('/build-game');
	const builder = page.getByTestId('game-designer');
	await builder.getByRole('textbox', { name: /^Name/ }).fill('Moon Rules');
	// In the output beside the settings; on a phone, under the Output tab.
	const output = page.getByRole('tab', { name: /^Output/ });
	if (await output.isVisible()) await output.tap();
	await page.getByRole('button', { name: 'Request feature' }).tap();
	const form = page.getByTestId('report-form');
	await expect(form).toBeVisible();
	await expect(form.getByRole('combobox', { name: 'Kind' })).toContainText('Enhancement request');
	await expect(form.getByRole('textbox', { name: /^Title/ })).toHaveValue('Game designer: ');
	await expect(form.locator('pre.details')).toContainText('Moon Rules', { useInnerText: false });
});

// One builder makes whole games too (Trevor, 2026-12-17: games and modes "are the same"; he
// picked one form with a Game drop-down). Choosing a game shows its parts as the game has them,
// and switching one on changes it, which makes the file a game mode; choosing none makes the file
// a game of its own, saved on this device.
test('changes a part of a game, and makes a whole game of its own', async ({ page }) => {
	await addGameFiles(page, 'werewolf');
	await page.goto('/build-game');
	const builder = page.getByTestId('game-designer');
	await builder.getByRole('textbox', { name: /^Id/ }).fill('block-werewolf');
	await builder.getByRole('textbox', { name: /^Name/ }).fill('Werewolf on the block');

	await builder.getByRole('combobox', { name: 'Game', exact: true }).tap();
	await page.getByRole('option', { name: /^Werewolf/ }).tap();
	await expect(page.getByTestId('game-designer-group-game')).toHaveText('Werewolf’s parts');
	const day = builder.locator('[data-part="day"]');
	await expect(day).toHaveAttribute('data-off', '');
	await expect(day.getByTestId('game-part-from')).toHaveText('From Werewolf');
	await day.getByRole('checkbox', { includeHidden: true }).check({ force: true });
	await expect(day.getByTestId('game-part-from')).toHaveText('Changed');
	await day.getByRole('combobox', { name: /^Kind/ }).tap();
	await page.getByRole('option', { name: /^Nominations and the block/ }).tap();

	const output = page.getByRole('tab', { name: /^Output/ });
	if (await output.isVisible()) await output.tap();
	await expect(page.getByTestId('game-designer-kind')).toHaveText(
		'Game mode, because it sets Day vote'
	);
	await expect(page.getByTestId('game-designer-json')).toContainText('"kind": "block"');

	const settings = page.getByRole('tab', { name: 'Settings' });
	if (await settings.isVisible()) await settings.tap();
	await builder.getByRole('combobox', { name: 'Game', exact: true }).tap();
	await page.getByRole('option', { name: /^None, a new game/ }).tap();
	await expect(page.getByTestId('game-designer-group-game')).toHaveText('Game parts');
	// Only a game of one's own is listed under categories (Trevor, 2026-12-17).
	await expect(builder.getByText('Categories', { exact: true }).first()).toBeVisible();
	if (await output.isVisible()) await output.tap();
	await expect(page.getByTestId('game-designer-kind')).toHaveText('Game, version 1');
	// Every required part is missing until it is set.
	const problems = page.getByTestId('game-designer-problems');
	await expect(problems).toContainText('game.terms missing');
	await expect(page.getByRole('button', { name: 'Save', exact: true })).toBeDisabled();
});

// Trevor, 2026-12-18: the builders choose the game they are built for, so a mode for Werewolf
// names Werewolf's characters.
test("a mode for another game chooses from that game's characters", async ({ page }) => {
	await addGameFiles(page, 'werewolf');
	await page.goto('/build-game');
	const builder = page.getByTestId('game-designer');
	await builder.getByRole('combobox', { name: 'Game', exact: true }).tap();
	await page.getByRole('option', { name: /^Werewolf/ }).tap();
	await builder
		.locator('[data-part="restricted"]')
		.getByRole('button', { name: /^Choose characters/ })
		.first()
		.tap();
	const picker = page.getByRole('dialog').getByTestId('character-picker');
	await expect(picker.getByRole('button', { name: 'Seer', exact: true })).toBeVisible();
	await expect(picker.getByRole('button', { name: 'Chef', exact: true })).toHaveCount(0);
	await expect(picker.getByRole('heading', { name: /^Villagers/ })).toBeVisible();
});

// The Game designer laid out for a computer (Trevor, 2026-12-18: "nav on the left, details next to
// it, and the final product on the right"; the nav goes through one page, not separate pages).
// How it plays draws the game as a flowchart, and each step goes to its settings.
async function designWerewolf(page: Page) {
	await addGameFiles(page, 'werewolf');
	await page.goto('/build-game');
	const builder = page.getByTestId('game-designer');
	await builder.getByRole('combobox', { name: 'Game', exact: true }).tap();
	await page.getByRole('option', { name: /^Werewolf/ }).tap();
	return builder;
}

test('on a laptop, the nav, the settings and How it plays sit side by side', async ({ page }) => {
	await page.setViewportSize({ width: 1440, height: 900 });
	const builder = await designWerewolf(page);
	const nav = page.getByTestId('designer-nav');
	const flow = page.getByTestId('game-flow');
	await expect(nav).toBeVisible();
	await expect(flow).toBeVisible();
	const navBox = (await nav.boundingBox())!;
	const day = builder.locator('[data-part="day"]');
	const flowBox = (await flow.boundingBox())!;
	expect(navBox.x + navBox.width).toBeLessThan((await day.boundingBox())!.x);
	expect((await day.boundingBox())!.x).toBeLessThan(flowBox.x);

	// The nav moves through the one page to a part, and marks it.
	await nav.getByRole('button', { name: 'Day vote' }).tap();
	await expect(day).toBeInViewport();
	await expect(nav.getByRole('button', { name: 'Day vote' })).toHaveAttribute(
		'aria-current',
		'location'
	);

	// How it plays shows the game's teams and round, from its parts.
	await expect(flow.getByTestId('flow-team')).toHaveCount(2);
	await expect(flow.getByTestId('flow-day')).toContainText('everyone votes at once');
	// Changing a part redraws its step, marked as changed.
	await day.getByRole('checkbox', { includeHidden: true }).check({ force: true });
	await day.getByRole('combobox', { name: /^Votes taken/ }).tap();
	await page.getByRole('option', { name: /^In turn/ }).tap();
	await expect(flow.getByTestId('flow-day')).toContainText('votes go around the circle');
	await expect(flow.getByTestId('flow-day')).toHaveAttribute('data-changed', 'true');

	// A step opens its own page, whose details go to their settings.
	await flow.getByTestId('flow-death').tap();
	await page.getByTestId('flow-page').getByRole('button', { name: 'What everyone sees' }).tap();
	await expect(builder.locator('[data-part="death"]')).toBeInViewport();
	await expect(nav.getByRole('button', { name: 'On death' })).toHaveAttribute(
		'aria-current',
		'location'
	);
});

test('on a phone or tablet, How it plays is a tab, and a detail opens its settings', async ({
	page
}) => {
	const builder = await designWerewolf(page);
	await page.getByRole('tab', { name: 'How it plays' }).tap();
	const flow = page.getByTestId('game-flow');
	await expect(flow.getByTestId('flow-deal')).toContainText('Each player gets a secret card');
	// The nav goes with the settings, so How it plays starts under the tabs.
	await expect(page.getByTestId('designer-nav').filter({ visible: true })).toHaveCount(0);
	await flow.getByTestId('flow-night').tap();
	await page.getByTestId('flow-page').getByRole('button', { name: 'Players wake' }).tap();
	await expect(page.getByRole('tab', { name: 'Settings' })).toHaveAttribute(
		'aria-selected',
		'true'
	);
	await expect(builder.locator('[data-part="night"]')).toBeInViewport();
	// The nav is beside the settings where there is room, a Go to drop-down where there is not.
	const nav = page.getByTestId('designer-nav');
	if (await nav.isVisible()) await nav.getByRole('button', { name: 'Rounds' }).tap();
	else {
		await page.getByTestId('designer-go').tap();
		await page.getByRole('option', { name: 'Rounds' }).tap();
	}
	await expect(builder.locator('[data-part="rounds"]')).toBeInViewport();
});

// Trevor, 2026-12-23: "How it plays also needs allowing to go into specifics for executions,
// nominations, what happens at night. Subpart navigation"; he picked "each step opens its own page".
test('each step of How it plays opens its own page, with icons to move between them', async ({
	page
}) => {
	await designWerewolf(page);
	await page.getByRole('tab', { name: 'How it plays' }).tap();
	const flow = page.getByTestId('game-flow');
	await flow.getByTestId('flow-setup').tap();
	const opened = page.getByTestId('flow-page');
	await expect(opened.getByRole('heading', { name: 'Set up' })).toBeVisible();
	await expect(opened.getByTestId('flow-step-script')).toContainText('Any script for Werewolf');
	// Werewolf has no bluffs, so none are picked.
	await expect(opened.getByTestId('flow-step-bluffs')).toHaveCount(0);

	// Every step's icon is on the row, and moves to its page.
	const steps = opened.getByRole('tablist', { name: 'Steps' });
	await expect(steps.getByRole('tab')).toHaveCount(6);
	await steps.getByRole('tab', { name: 'Day' }).tap();
	await expect(opened.getByTestId('flow-step-nominations')).toContainText('The living');
	await expect(opened.getByTestId('flow-step-vote')).toContainText('All at once');
	await expect(opened.getByTestId('flow-step-elimination')).toContainText('Lynch');

	// The votes needed follow the player count.
	await pickOption(page, opened.getByRole('combobox', { name: 'Players' }), '12 players');
	await expect(opened.getByTestId('flow-step-vote')).toContainText('7 votes');

	await opened.getByTestId('flow-page-next').tap();
	await expect(opened.getByRole('heading', { name: 'A player dies' })).toBeVisible();
	await expect(opened).toBeFocused();
	// Back returns to that step on the chart.
	await opened.getByTestId('flow-page-back').tap();
	await expect(flow.getByTestId('flow-death')).toBeFocused();
});

// Trevor, 2026-12-24: a generic name for late arriving players, "and how they are treated".
test('a game says how it treats late players, and How it plays shows it', async ({ page }) => {
	await designWerewolf(page);
	const late = page.getByTestId('game-designer').locator('[data-part="latePlayers"]');
	// Werewolf treats them as anyone else, so Set up has nothing to say of them.
	const plays = page.getByRole('tab', { name: 'How it plays' });
	const settings = page.getByRole('tab', { name: 'Settings' });
	await plays.tap();
	await page.getByTestId('game-flow').getByTestId('flow-setup').tap();
	const step = page.getByTestId('flow-page').getByTestId('flow-step-late-players');
	await expect(page.getByTestId('flow-page').getByTestId('flow-step-script')).toBeVisible();
	await expect(step).toHaveCount(0);

	if (await settings.isVisible()) await settings.tap();
	await pickOption(
		page,
		late.getByRole('combobox', { name: /^The town removes them by/ }),
		'Exile, which spends no votes'
	);
	await expect(late.getByTestId('game-part-from')).toHaveText('Changed');
	await plays.tap();
	if (!(await step.isVisible()))
		await page.getByTestId('game-flow').getByTestId('flow-setup').tap();
	await expect(step).toContainText('Late players');
	await expect(step).toContainText('Exile, which spends no votes');
});

// A game's own tests in the Game designer (M100; Trevor picked A, 2026-12-18: one test at a time
// beside How it plays, which marks where a test fails).
test('writes and runs the game’s own tests, and How it plays marks where one fails', async ({
	page
}) => {
	const builder = await designWerewolf(page);
	const tests = builder.getByTestId('designer-tests');
	await tests.scrollIntoViewIfNeeded();
	await expect(tests.getByTestId('tests-status')).toHaveText('None');
	await tests.getByRole('button', { name: 'Add a test' }).tap();
	await expect(tests.getByTestId('tests-checks')).toContainText('The game is Werewolf');
	await tests.getByTestId('tests-run').tap();
	await expect(tests.getByTestId('tests-status')).toHaveText('1 of 1 pass on this version');

	const town = ['werewolf', 'werewolf', 'seer', 'villager', 'villager', 'villager', 'villager'];
	await tests.getByRole('textbox', { name: 'Tests (JSON)' }).fill(
		JSON.stringify({
			script: 'classic-werewolf',
			tests: [
				{
					name: 'A lynch needs four votes',
					cast: town,
					steps: [{ probe: 'day.votesNeeded', is: 4 }]
				},
				{
					name: 'Two deaths still need four',
					cast: town,
					steps: [{ dies: 3 }, { dies: 4 }, { probe: 'day.votesNeeded', is: 4 }]
				}
			]
		})
	);
	await expect(tests.getByTestId('tests-status')).toHaveText('Not run on this version');
	await tests.getByTestId('tests-run').tap();
	await expect(tests.getByTestId('tests-status')).toHaveText('1 of 2 pass on this version');

	await tests.getByTestId('tests-pick').tap();
	await page.getByRole('option', { name: 'Two deaths still need four' }).tap();
	await expect(tests.getByRole('listitem').first()).toContainText(/Werewolf.*Ana|Ana.*Werewolf/);
	await expect(tests).toContainText('Dev dies');
	const check = tests.getByTestId('tests-checks').getByRole('listitem');
	await expect(check).toHaveAttribute('data-result', 'fail');
	await expect(check).toContainText('Got: 3');

	const nav = page.getByTestId('designer-nav');
	if (await nav.isVisible())
		await expect(nav.locator('[data-section="tests"]')).toContainText('1 of 2');
	const playsTab = page.getByRole('tab', { name: 'How it plays' });
	if (await playsTab.isVisible()) await playsTab.tap();
	const flow = page.getByTestId('game-flow');
	await expect(flow.getByTestId('flow-tests')).toHaveText(
		'Fails at Day vote: Two deaths still need four'
	);
	await expect(flow.getByTestId('flow-day')).toHaveAttribute('data-failed', 'true');
});

// Add a player, Add a step and Add a check (M100; Trevor picked A, 2026-12-18): a whole test
// without the file, each line tapped to change it.
test('builds a test from players, steps and checks', async ({ page }) => {
	const builder = await designWerewolf(page);
	const tests = builder.getByTestId('designer-tests');
	await tests.getByRole('button', { name: 'Add a test' }).tap();
	await expect(tests.getByRole('button', { name: 'Add a step' })).toBeDisabled();

	// The picker stays open: a tap for each player.
	await tests.getByRole('button', { name: 'Add a player' }).tap();
	const picker = page.getByRole('dialog', { name: 'Add a player' });
	await picker.locator('[data-character-id="werewolf"]').tap();
	await expect(picker.locator('[data-character-id="werewolf"]')).toContainText('1 in the test');
	for (const count of [1, 2, 3, 4]) {
		await picker.locator('[data-character-id="villager"]').tap();
		await expect(picker.locator('[data-character-id="villager"]')).toContainText(
			`${count} in the test`
		);
	}
	await picker.getByRole('button', { name: 'Close' }).tap();
	await expect(tests.locator('.players').getByRole('listitem')).toHaveCount(5);

	// A step goes before the check already there; the form asks for what its step needs.
	const entry = page.getByTestId('test-entry');
	await tests.getByRole('button', { name: 'Add a step' }).tap();
	await pickOption(page, entry.getByTestId('test-entry-form'), 'A player is executed');
	await page.getByRole('button', { name: 'Confirm' }).tap();
	await expect(tests).toContainText('Ana is executed');

	await tests.getByRole('button', { name: 'Add a check' }).tap();
	await pickOption(page, entry.getByTestId('test-entry-form'), 'A team wins');
	await pickOption(page, entry.getByRole('combobox', { name: 'Team' }), 'Werewolves');
	await page.getByRole('button', { name: 'Confirm' }).tap();
	const checks = tests.getByTestId('tests-checks').getByRole('listitem');
	await expect(checks).toHaveText(['The game is Werewolf', 'Game over, Werewolves win']);
	await tests.getByTestId('tests-run').tap();
	await expect(checks.nth(1)).toContainText('Got: Game over, Villagers win');

	// Tapped, the check opens to be put right.
	await checks.nth(1).getByRole('button').tap();
	await pickOption(page, entry.getByRole('combobox', { name: 'Team' }), 'Villagers');
	await page.getByRole('button', { name: 'Confirm' }).tap();
	await tests.getByTestId('tests-run').tap();
	await expect(tests.getByTestId('tests-status')).toHaveText('1 of 1 pass on this version');

	// Ana is named by the step, so she stays; Ben can go.
	const players = tests.locator('.players').getByRole('button');
	await players.first().tap();
	const ana = page.getByRole('dialog', { name: 'Ana' });
	await expect(ana.getByRole('button', { name: 'A step or check names Ana' })).toBeDisabled();
	await ana.getByRole('button', { name: 'Close' }).tap();
	await players.nth(1).tap();
	await page.getByRole('dialog', { name: 'Ben' }).getByRole('button', { name: 'Remove Ben' }).tap();
	await expect(players).toHaveCount(4);

	await tests.getByRole('button', { name: 'Edit test' }).tap();
	await page.getByTestId('test-details').getByLabel('Name').fill('A lynch ends it');
	await page.getByRole('button', { name: 'Confirm' }).tap();
	await expect(tests.getByTestId('tests-pick')).toContainText('A lynch ends it');
	await tests.getByRole('button', { name: 'Edit test' }).tap();
	await page.getByRole('button', { name: 'Delete test' }).tap();
	await page
		.getByRole('alertdialog', { name: 'Delete test' })
		.getByRole('button', { name: 'Confirm' })
		.tap();
	await expect(tests.getByTestId('tests-status')).toHaveText('None');
});
