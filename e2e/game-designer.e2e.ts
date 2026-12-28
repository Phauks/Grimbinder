import { expect, test, type Page } from '@playwright/test';
import { addGameFiles } from './game-files.ts';
import { openModesAndRules, pickOption } from './new-game.ts';
import { pageAction } from './page-actions.ts';
import { addRule } from './table-designer.ts';
import { addGameModes } from './game-mode-files.ts';

// The Game designer in Prepare (Trevor, 2026-10-31: an interactive mode creator built from the
// format itself; he picked a form drawn from the format guide). Every part and field comes
// from the guide, the file is checked as it is made, and Save adds it to this device's own. The
// parts are grouped by the step of the game they change, showing only the ones in use (Trevor,
// 2026-12-24).

test('builds a special rule without JSON, saves it on this device, and shares it', async ({
	page
}) => {
	await page.goto('/game-designer');
	await expect(page.getByRole('heading', { name: 'Game designer', level: 1 })).toBeVisible();
	const builder = page.getByTestId('game-designer');
	const save = page.getByRole('button', { name: 'Save', exact: true });
	await expect(save).toBeDisabled();

	// Nothing to pick: the parts say what the file is (Trevor, 2026-11-01).
	await expect(builder.getByRole('combobox', { name: 'Makes' })).toHaveCount(0);
	await expect(page.getByTestId('designer-changes')).toContainText('None');
	await builder.getByRole('textbox', { name: /^Name/ }).fill('Quiet Nights');
	// Its ID writes itself from the name.
	await expect(builder.locator('[data-path="id"]').getByRole('textbox')).toHaveValue(
		'quiet-nights'
	);

	// A part with kinds and fields: a card of its own once added.
	const deaths = builder.locator('[data-part="deaths"]');
	await addRule(page, 'Deaths', 'Announcing deaths');
	await expect(deaths).toBeInViewport();

	// The checker Import uses lists what is missing, always in view, with where it is: a rule with
	// no text of its own says what the Storyteller does.
	const problems = page.getByTestId('game-designer-problems');
	const output = page.getByRole('tab', { name: /^Output/ });
	if (await output.isVisible()) await output.tap();
	await expect(problems).toHaveText(
		'setup.deaths.instructions the Storyteller runs this section, so say what they do'
	);
	await expect(save).toBeDisabled();
	// Tapping the problem goes to the setting: what the Storyteller does, on the card itself.
	await problems.getByRole('button').tap();
	const instructions = deaths.getByRole('textbox', { name: /^What the Storyteller does/ });
	await expect(instructions).toBeFocused();
	await instructions.fill('Announce no deaths at dawn.');

	// A rule's own part, from the guide: its lines, added one at a time.
	const text = builder.locator('[data-part="text"]');
	await expect(text).toHaveCount(0);
	await addRule(page, 'Whole game', 'Extra rules');
	await expect(text).toBeInViewport();
	await text.getByRole('textbox', { name: 'Line 1' }).fill('Nobody talks at night.');
	await expect(page.getByTestId('designer-changes').getByRole('button')).toHaveText([
		'Deaths',
		'Whole game'
	]);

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
	).toHaveValue(/\/new-game#m=1\./);
});

// Trevor, 2026-12-23: "allow 0/1/2/3" for the Beast's bluffs, in place of "standard" or none.
test('a rule gives the Beast 0 to 3 bluffs, chosen from a list', async ({ page }) => {
	await page.goto('/game-designer');
	const builder = page.getByTestId('game-designer');
	await builder.getByRole('textbox', { name: /^Name/ }).fill('One Bluff');
	const bluffs = builder.locator('[data-part="bluffs"]');
	await addRule(page, 'Set up', 'Beast bluffs');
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
	await page.goto('/game-designer');
	const builder = page.getByTestId('game-designer');
	await builder.getByRole('textbox', { name: /^Name/ }).fill('Dead Wake');
	const kind = page.getByTestId('game-designer-kind');
	const output = page.getByRole('tab', { name: /^Output/ });
	const settings = page.getByRole('tab', { name: 'Settings' });
	if (await output.isVisible()) await output.tap();
	await expect(kind).toHaveText('Special rule');
	if (await settings.isVisible()) await settings.tap();
	await addRule(page, 'Set up', 'How characters reach players');
	// A rule part on a game mode: the dead wake on the first night.
	await addRule(page, 'Whole game', 'Extra rules');
	const text = builder.locator('[data-part="text"]');
	await text.getByRole('textbox', { name: 'Line 1' }).fill('The dead wake.');
	if (await output.isVisible()) await output.tap();
	await expect(kind).toHaveText(/^Game mode, because it sets /);
	await expect(page.getByTestId('game-designer-problems')).toHaveText('No problems');
	await page.getByRole('button', { name: 'Save', exact: true }).tap();
	await expect(page.getByRole('button', { name: 'Saved', exact: true })).toBeDisabled();
	expect(await page.evaluate(() => localStorage.getItem('grim-games:custom-modes:v1'))).toContain(
		'dead-wake'
	);
	await page.goto('/new-game');
	// Every mode but Standard is marked Beta where it is picked (Trevor, 2026-12-16).
	const picks = await openModesAndRules(page);
	await expect(
		picks.getByRole('checkbox', { name: 'Dead Wake (Beta)', includeHidden: true })
	).toHaveCount(1);
});

test('a problem keeps Save off and is listed with where it is', async ({ page }) => {
	await page.goto('/game-designer');
	const builder = page.getByTestId('game-designer');
	await builder.getByRole('textbox', { name: /^Name/ }).fill('Bad');
	await builder.locator('[data-path="id"]').getByRole('textbox').fill('Bad Id');
	await expect(page.getByRole('button', { name: 'Save', exact: true })).toBeDisabled();
	const output = page.getByRole('tab', { name: /^Output · 1 problem/ });
	if (await output.isVisible()) await output.tap();
	await expect(page.getByTestId('game-designer-problems')).toContainText('id must be lower-case');
});

// Trevor, 2026-12-24: "better delineate what parts it affects (win conditions)". How each side wins
// is one card, chosen from lists, and taking it away plays the game's own rule again.
test('how each side wins is chosen from lists, and goes back to the game’s own', async ({
	page
}) => {
	const builder = await designWerewolf(page);
	const strip = page.getByTestId('designer-changes');
	await addRule(page, 'Winning', 'How each side wins');
	await expect(strip.getByRole('button')).toHaveText(['Winning']);

	const wolves = builder.getByRole('group', { name: 'Werewolves' });
	await expect(wolves.locator('[data-kind]')).toHaveCount(1);
	await wolves.getByRole('button', { name: 'And also' }).tap();
	await pickOption(page, wolves.getByRole('combobox', { name: /^Players/ }), '3 players');
	const villagers = builder.getByRole('group', { name: 'Villagers' });
	await expect(villagers.getByRole('combobox', { name: 'What has to be true' })).toHaveText(
		'Everyone of this type is dead'
	);

	const settings = page.getByRole('tab', { name: 'Settings' });
	const output = page.getByRole('tab', { name: /^Output/ });
	await output.tap();
	await expect(page.getByTestId('game-designer-json')).toContainText('"aliveAtMost": 3');
	if (await settings.isVisible()) await settings.tap();

	// Only the winning changed: the sides are still the game's.
	await expect(builder.locator('.settings [data-section="step.teams"]')).toContainText(
		'Same as Werewolf'
	);
	await builder.getByRole('button', { name: 'Back to Werewolf: How each side wins' }).tap();
	await expect(wolves).toHaveCount(0);
	await expect(strip).toContainText('None');
});

test('the file guide opens from Advanced', async ({ page }) => {
	await page.goto('/game-designer');
	await page.getByRole('button', { name: 'File guide' }).tap();
	await expect(page.getByTestId('mode-guide')).toBeVisible();
});

test('opens a built-in mode as a copy to start from', async ({ page }) => {
	await page.goto('/game-designer');
	await (await pageAction(page, 'Open a mode or rule')).tap();
	const open = page.getByTestId('saved-modes');
	await open.getByText('Standard', { exact: true }).tap();
	const builder = page.getByTestId('game-designer');
	await expect(builder.locator('[data-path="id"]').getByRole('textbox')).toHaveValue(/-copy$/);
	await expect(builder.getByRole('textbox', { name: /^Name/ })).toHaveValue('Standard');
});

test('lists the modes on this device that the open one conflicts with', async ({ page }) => {
	await addGameModes(page);
	await page.goto('/game-designer');
	await (await pageAction(page, 'Open a mode or rule')).tap();
	const open = page.getByTestId('saved-modes');
	await open.getByText('Whale Buffet', { exact: true }).tap();
	const builder = page.getByTestId('game-designer');
	await expect(builder.getByRole('textbox', { name: /^Name/ })).toHaveValue('Whale Buffet');
	// Played together they stack, and the conflicts are shown (Trevor, 2026-12-17).
	const clashes = page.getByTestId('game-designer-clashes');
	if (!(await clashes.isVisible())) await page.getByRole('tab', { name: /^Output/ }).tap();
	await expect(clashes.locator('li').filter({ hasText: 'Sushi Buffet' })).toContainText(
		'Both change'
	);
});

// Request feature (Trevor, 2026-11-01): the Report form opens as an enhancement request
// with what is on the builder as removable details.
test('Request feature opens the Report form with the mode being built', async ({ page }) => {
	await page.goto('/game-designer');
	const builder = page.getByTestId('game-designer');
	await builder.getByRole('textbox', { name: /^Name/ }).fill('Moon Rules');
	// In the output beside the settings; on a phone, under the Output tab.
	const output = page.getByRole('tab', { name: /^Output/ });
	if (await output.isVisible()) await output.tap();
	await page.getByRole('button', { name: 'Request feature' }).tap();
	const form = page.getByTestId('feedback-form');
	await expect(form).toBeVisible();
	await expect(form.getByRole('combobox', { name: 'Ask for' })).toContainText('A new feature');
	await expect(form.getByRole('textbox', { name: /^Title/ })).toHaveValue('Game Designer: ');
	await form.getByRole('button', { name: 'See what’s sent' }).tap();
	await expect(page.getByRole('dialog', { name: 'See what’s sent' })).toContainText('Moon Rules');
});

// One builder makes whole games too (Trevor, 2026-12-17: games and modes "are the same"; he
// picked one form with a Game drop-down). Choosing a game shows its parts as the game has them,
// and adding one to the file changes it, which makes the file a game mode; choosing none makes the file
// a game of its own, saved on this device.
test('changes a part of a game, and makes a whole game of its own', async ({ page }) => {
	await addGameFiles(page, 'werewolf');
	await page.goto('/game-designer');
	const builder = page.getByTestId('game-designer');
	await builder.getByRole('textbox', { name: /^Name/ }).fill('Werewolf on the block');

	await builder.getByRole('combobox', { name: 'Game', exact: true }).tap();
	await page.getByRole('option', { name: /^Werewolf/ }).tap();
	// A step nothing changes plays as the game does; one that does names itself at the top.
	const step = builder.locator('.settings [data-section="step.day"]');
	await expect(step).toContainText('Same as Werewolf');
	await addRule(page, 'Day', 'How the day votes');
	await expect(step).not.toContainText('Same as Werewolf');
	await expect(page.getByTestId('designer-changes')).toHaveText(/^Changes in Werewolf\s+Day$/);
	const day = builder.locator('[data-part="day"]');
	await day.getByRole('combobox', { name: /^Kind/ }).tap();
	await page.getByRole('option', { name: /^Nominations and the block/ }).tap();

	const output = page.getByRole('tab', { name: /^Output/ });
	if (await output.isVisible()) await output.tap();
	await expect(page.getByTestId('game-designer-kind')).toHaveText(
		'Game mode, because it sets How the day votes'
	);
	await expect(page.getByTestId('game-designer-json')).toContainText('"kind": "block"');

	const settings = page.getByRole('tab', { name: 'Settings' });
	if (await settings.isVisible()) await settings.tap();
	await builder.getByRole('combobox', { name: 'Game', exact: true }).tap();
	await page.getByRole('option', { name: /^None, a new game/ }).tap();
	await expect(page.getByTestId('designer-changes')).toHaveCount(0);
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
	await page.goto('/game-designer');
	const builder = page.getByTestId('game-designer');
	await builder.getByRole('combobox', { name: 'Game', exact: true }).tap();
	await page.getByRole('option', { name: /^Werewolf/ }).tap();
	await addRule(page, 'Set up', 'Restricted characters');
	await builder
		.locator('[data-part="restricted"]')
		.getByRole('button', { name: /^Choose characters/ })
		.first()
		.tap();
	const picker = page.getByRole('dialog').getByTestId('character-picker');
	await expect(picker.getByRole('button', { name: 'Seer', exact: true })).toBeVisible();
	await expect(picker.getByRole('button', { name: 'Card Counter', exact: true })).toHaveCount(0);
	await expect(picker.getByRole('heading', { name: /^Villagers/ })).toBeVisible();
});

// The Game designer laid out for a computer (Trevor, 2026-12-18: "nav on the left, details next to
// it, and the final product on the right"; the nav goes through one page, not separate pages).
// How it plays draws the game as a flowchart, and each step goes to its settings.
async function designWerewolf(page: Page) {
	await addGameFiles(page, 'werewolf');
	await page.goto('/game-designer');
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
	const day = builder.locator('.settings [data-section="step.day"]');
	const flowBox = (await flow.boundingBox())!;
	expect(navBox.x + navBox.width).toBeLessThan((await day.boundingBox())!.x);
	expect((await day.boundingBox())!.x).toBeLessThan(flowBox.x);

	// The nav moves through the one page to a step, and marks it.
	const dayItem = nav.locator('[data-section="step.day"]');
	await dayItem.tap();
	await expect(day).toBeInViewport();
	await expect(dayItem).toHaveAttribute('aria-current', 'location');

	// How it plays shows the game's teams and round, from its parts.
	await expect(flow.getByTestId('flow-team')).toHaveCount(2);
	await expect(flow.getByTestId('flow-day')).toContainText('everyone votes at once');
	// Changing a part redraws its step, marked as changed.
	await addRule(page, 'Day', 'How the day votes');
	await expect(dayItem).toContainText('Changed');
	await day.getByRole('combobox', { name: /^Votes taken/ }).tap();
	await page.getByRole('option', { name: /^In turn/ }).tap();
	await expect(flow.getByTestId('flow-day')).toContainText('votes go around the circle');
	await expect(flow.getByTestId('flow-day')).toHaveAttribute('data-changed', 'true');

	// A step opens its own page, whose details go to their settings.
	await flow.getByTestId('flow-death').tap();
	await page.getByTestId('flow-page').getByRole('button', { name: 'What everyone sees' }).tap();
	await expect(builder.locator('.settings [data-section="step.deaths"]')).toBeInViewport();
	await expect(nav.locator('[data-section="step.deaths"]')).toHaveAttribute(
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
	await expect(builder.locator('.settings [data-section="step.night"]')).toBeInViewport();
	// The nav is beside the settings where there is room, a Go to drop-down where there is not.
	const nav = page.getByTestId('designer-nav');
	if (await nav.isVisible()) await nav.getByRole('button', { name: 'Whole game' }).tap();
	else {
		await page.getByTestId('designer-go').tap();
		await page.getByRole('option', { name: 'Whole game' }).tap();
	}
	await expect(builder.locator('.settings [data-section="step.whole"]')).toBeInViewport();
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
	await addRule(page, 'Set up', 'Late players');
	await pickOption(
		page,
		late.getByRole('combobox', { name: /^The town removes them by/ }),
		'Exile, which spends no votes'
	);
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
		'Fails at How the day votes: Two deaths still need four'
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
