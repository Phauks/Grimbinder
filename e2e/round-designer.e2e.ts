import { addDataPacks } from './game-files.ts';
import { expect, test, type Page } from '@playwright/test';
import { chooseGame, pickOption } from './new-game.ts';
import { openDesigner, readJson } from './table-designer.ts';

/**
 * Games played a round at a time in the Game designer (Trevor picked "The round, screen by
 * screen", 2026-12-23): the round is the screens players see, and tapping one opens its settings
 * under them.
 */
const screens = (page: Page) => page.getByTestId('round-screens').getByRole('button');
const panel = (page: Page) => page.getByTestId('designer-space').last();
/** A row of the row's own buttons fits its screen, with no sideways scroll. */
const fits = (page: Page) =>
	page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth);
const gameOf = async (page: Page) =>
	(JSON.parse(await readJson(page)) as { game: Record<string, unknown> }).game;

test.beforeEach(({ page }) => addDataPacks(page));

test('a game of questions is changed on the screens of its round, saved and picked', async ({
	page
}) => {
	await openDesigner(page, 'Questions', 'A set number of answers');
	await expect(screens(page)).toHaveCount(4);
	await expect(screens(page).nth(0)).toHaveAttribute('aria-pressed', 'true');
	expect(await fits(page)).toBe(true);

	// The questions: a longer clock, and fewer answers to give.
	await screens(page).nth(1).tap();
	await expect(screens(page).nth(1)).toHaveAttribute('aria-pressed', 'true');
	await pickOption(page, page.getByTestId('round-yesNo'), '20');
	await panel(page).getByRole('textbox', { name: 'Minutes' }).fill('6');
	await expect(screens(page).nth(1)).toContainText('6:00');

	// No one is looked for once time is up, so who would look is switched off.
	await screens(page).nth(3).tap();
	await pickOption(page, page.getByTestId('round-missed'), 'Everyone loses');
	await expect(page.getByTestId('missed-seek')).toBeDisabled();
	await expect(page.getByTestId('missed-by')).toBeDisabled();
	await expect(screens(page).nth(3)).toContainText('Everyone loses');

	const game = await gameOf(page);
	expect(game.questions).toMatchObject({ seconds: 360, answers: { yesNo: 20 } });
	expect(game.ending).not.toHaveProperty('missed');
	await page.getByRole('button', { name: 'Save', exact: true }).tap();
	await expect(page.getByRole('button', { name: 'Saved', exact: true })).toBeDisabled();
	await page.goto('/new-game');
	await chooseGame(page, 'My Game (Custom)');
});

test('a game of places has its places, accusations and points', async ({ page }) => {
	await openDesigner(page, 'Places', 'Secret place');
	const places = page.getByTestId('round-places').getByRole('button');
	const count = await places.count();
	await page.getByTestId('new-place').fill('Windmill');
	await page.getByTestId('new-place').press('Enter');
	await expect(places).toHaveCount(count + 1);
	// The new one is picked, to be given its roles.
	await expect(places.last()).toHaveAttribute('aria-pressed', 'true');
	await page.getByTestId('place-name').fill('Old Windmill');
	await expect(places.last()).toContainText('Old Windmill');
	// A name the game has already adds nothing.
	await page.getByTestId('new-place').fill('old windmill');
	await expect(page.getByRole('button', { name: 'Add: New place' })).toBeDisabled();

	await screens(page).nth(2).tap();
	await pickOption(page, page.getByTestId('round-each'), '2');
	await screens(page).nth(3).tap();
	await pickOption(page, page.getByTestId('round-caught'), '3');
	const game = await gameOf(page);
	expect((game.places as { name: string }[]).at(-1)).toEqual({ name: 'Old Windmill' });
	expect(game.accusations).toMatchObject({ each: 2 });
	expect(game.points).toMatchObject({ caught: 3 });
});

test('a quick guessing game and one of made-up answers are changed the same way', async ({
	page
}) => {
	await openDesigner(page, 'Quick guesses', 'Guess the word');
	await expect(screens(page)).toHaveCount(2);
	await pickOption(page, page.getByTestId('round-list'), 'Animals');
	expect((await gameOf(page)).words).toMatchObject({ list: 'animals' });

	await page.getByTestId('designer-played').getByText('Made-up answers', { exact: true }).tap();
	await expect(screens(page)).toHaveCount(3);
	await screens(page).nth(2).tap();
	await pickOption(page, page.getByTestId('round-caught'), '4');
	await expect(screens(page).nth(2)).toContainText('4');
	expect((await gameOf(page)).points).toMatchObject({ caught: 4 });
});

test('a step of How it plays opens its own page, whose details open their screen', async ({
	page
}) => {
	await openDesigner(page, 'Questions', 'Find who knew the word');
	const plays = page.getByRole('tab', { name: 'How it plays' });
	if (await plays.isVisible()) await plays.tap();
	await page.getByTestId('flow-questions').tap();
	const opened = page.getByTestId('flow-page');
	await expect(opened.getByTestId('flow-step-clock')).toContainText('5:00');
	expect(await fits(page)).toBe(true);
	await opened.getByTestId('flow-page-back').tap();
	await page.getByTestId('flow-missed').tap();
	await opened.getByRole('button', { name: 'Everyone loses' }).tap();
	await expect(screens(page).nth(3)).toHaveAttribute('aria-pressed', 'true');
	await expect(page.getByTestId('round-missed')).toBeVisible();
});

// Its tests, written the way a board game's are (M100): the players, then what they do.
test('writes a test of a game of questions', async ({ page }) => {
	await openDesigner(page, 'Questions', 'Find who knew the word');
	const tests = page.getByTestId('designer-tests');
	const status = tests.getByTestId('tests-status');
	await tests.getByRole('button', { name: 'Add a test' }).tap();
	await tests.getByTestId('tests-run').tap();
	await expect(status).toHaveText('1 of 1 pass on this version');

	await tests.getByRole('button', { name: 'Add a player' }).tap();
	const picker = page.getByRole('dialog', { name: 'Add a player' });
	for (const role of ['Answerer', 'Knower', 'Player', 'Player'])
		await picker.getByRole('button', { name: new RegExp(`^${role}`) }).tap();
	await picker.getByRole('button', { name: 'Close' }).tap();

	const form = page.getByTestId('test-entry').getByTestId('test-entry-form');
	const confirm = page.getByRole('button', { name: 'Confirm' });
	for (const name of ['Everyone looks at their card', 'Time is up']) {
		await tests.getByRole('button', { name: 'Add a step' }).tap();
		await pickOption(page, form, name);
		await confirm.tap();
	}
	await tests.getByRole('button', { name: 'Add a check' }).tap();
	await pickOption(page, form, 'How the round ends');
	await pickOption(
		page,
		page.getByTestId('test-entry').getByRole('combobox', { name: 'Ending' }),
		'Everyone loses'
	);
	await confirm.tap();
	await expect(tests).toContainText('The round ends: Everyone loses');
	await tests.getByTestId('tests-run').tap();
	await expect(status).toHaveText('1 of 1 pass on this version');
});
