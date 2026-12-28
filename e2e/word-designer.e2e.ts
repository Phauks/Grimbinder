import { addDataPacks } from './game-files.ts';
import { expect, test } from '@playwright/test';
import { chooseGame, pickOption } from './new-game.ts';
import { openDesigner, readJson } from './table-designer.ts';

/**
 * A secret word game in the Game designer, made from the cards players are dealt (Trevor picked
 * "The cards players are dealt", 2026-12-23): start from a plain game of that shape, tap a role's card,
 * and change what it says.
 */
interface WordFile {
	game: {
		types: { id: string; card: string; rest?: boolean; count?: unknown }[];
		alignments: { id: string; winLine?: string }[];
		word: Record<string, unknown>;
		clues: Record<string, unknown>;
		vote: { until: string; points?: Record<string, number> };
	};
}

test.beforeEach(({ page }) => addDataPacks(page));

test('a card is changed as its player sees it, and the game is saved and picked', async ({
	page
}) => {
	await openDesigner(page, 'Secret word', 'Votes until a side wins');
	const cards = page.getByTestId('word-cards').getByRole('button');
	const panel = page.getByTestId('designer-space');
	await expect(cards).toHaveCount(2);
	await expect(cards.nth(0)).toContainText('Everyone else');
	await expect(cards.nth(1)).toHaveAttribute('aria-pressed', 'true');

	// A role more holds no word, until it gets a near one and its card stops saying who they are.
	await page.getByRole('textbox', { name: 'New role' }).fill('Lost one');
	await page.getByRole('textbox', { name: 'New role' }).press('Enter');
	await expect(cards).toHaveCount(3);
	await cards.nth(2).tap();
	await expect(cards.nth(2)).toContainText('You are');
	const holds = page.getByTestId('word-holds');
	await pickOption(page, holds, 'A near word');
	await expect(cards.nth(2)).toContainText('Your secret word');
	await pickOption(page, page.getByTestId('word-most'), '2');
	await expect(cards.nth(2)).toContainText('1 to 2 players');

	// Everyone else's card holds the word, and its settings are switched off.
	await cards.nth(0).tap();
	await expect(page.getByTestId('word-least')).toBeDisabled();
	await expect(panel.getByRole('checkbox', { name: 'Voted for, guesses the word' })).toBeDisabled();

	// The Odd one out gets the word: the Players take the near one in its place.
	await cards.nth(1).tap();
	await pickOption(page, holds, 'The word');
	await expect(cards.nth(1)).toContainText('Everyone else');
	await expect(cards.nth(0)).toContainText('1 to 3 players');

	// Two roles to find, so one vote a round can't be chosen.
	await page.getByTestId('word-until').tap();
	await expect(page.getByRole('option', { name: 'Once a round' })).toHaveAttribute(
		'aria-disabled',
		'true'
	);
	await page.keyboard.press('Escape');

	const { game } = JSON.parse(await readJson(page)) as WordFile;
	expect(game.types.map(({ card, rest }) => [card, !!rest])).toEqual([
		['near', false],
		['word', true],
		['near', false]
	]);
	await page.getByRole('button', { name: 'Save', exact: true }).tap();
	await expect(page.getByRole('button', { name: 'Saved', exact: true })).toBeDisabled();
	await page.goto('/new-game');
	await chooseGame(page, 'My Game (Custom)');
});

test('the word, clues, vote and points are set for a game of one vote', async ({ page }) => {
	await openDesigner(page, 'Secret word', 'One vote');
	// One vote finds one role, so there is no other to add.
	await expect(page.getByRole('textbox', { name: 'New role' })).toBeDisabled();
	await pickOption(page, page.getByTestId('word-list'), 'Animals');
	await expect(page.getByTestId('word-cards')).toContainText('Animals');
	await pickOption(page, page.getByTestId('word-grid'), 'None');
	await page.getByTestId('word-writer').fill('Writer');
	await pickOption(page, page.getByTestId('word-by'), 'One line on a drawing');
	await pickOption(page, page.getByTestId('word-rounds'), '3');
	await pickOption(page, page.getByTestId('word-escaped'), '5');
	await pickOption(page, page.getByTestId('word-goal'), '12');
	const once = (JSON.parse(await readJson(page)) as WordFile).game;
	expect(once.word).toEqual({ list: 'animals', master: { one: 'Writer' } });
	expect(once.clues).toMatchObject({ by: 'draw', rounds: { most: 3 } });
	expect(once.vote.points).toMatchObject({ escaped: 5, goal: 12 });

	// Until a side has won: no points and no one to write the word, and each side's line to read.
	await pickOption(page, page.getByTestId('word-until'), 'Until a side has won');
	await expect(page.getByTestId('word-escaped')).toBeDisabled();
	await expect(page.getByTestId('word-writer')).toBeDisabled();
	const won = (JSON.parse(await readJson(page)) as WordFile).game;
	expect(won.vote).toEqual({ until: 'won' });
	expect(won.word).toEqual({ list: 'animals' });
	expect(won.alignments.every(({ winLine }) => !!winLine)).toBe(true);
});

// Its tests, written the way a board game's are (M100): players by role, then the clues and vote.
test('writes a test of the game from its own roles, clues and vote', async ({ page }) => {
	await openDesigner(page, 'Secret word', 'One vote');
	const tests = page.getByTestId('designer-tests');
	const status = tests.getByTestId('tests-status');
	await tests.getByRole('button', { name: 'Add a test' }).tap();
	await tests.getByTestId('tests-run').tap();
	await expect(status).toHaveText('1 of 1 pass on this version');

	await tests.getByRole('button', { name: 'Add a player' }).tap();
	const picker = page.getByRole('dialog', { name: 'Add a player' });
	for (const role of ['Player', 'Player', 'Odd one out', 'Player'])
		await picker.getByRole('button', { name: new RegExp(`^${role}`) }).tap();
	await picker.getByRole('button', { name: 'Close' }).tap();

	const entry = page.getByTestId('test-entry');
	const form = entry.getByTestId('test-entry-form');
	const confirm = page.getByRole('button', { name: 'Confirm' });
	const step = async (name: string) => {
		await tests.getByRole('button', { name: 'Add a step' }).tap();
		await pickOption(page, form, name);
	};
	await step('Everyone looks at their card');
	await confirm.tap();
	await step('Clues are given');
	await confirm.tap();
	await expect(tests).toContainText('Everyone gives their clues');
	// Everyone starts out voting for the player after them, which ties.
	await step('Who each player votes for');
	await confirm.tap();
	await expect(tests).toContainText('Votes: ');

	await tests.getByRole('button', { name: 'Add a check' }).tap();
	await pickOption(page, form, 'How the round ends');
	await confirm.tap();
	await tests.getByTestId('tests-run').tap();
	await expect(status).toHaveText('0 of 1 pass on this version');

	// Tapped, the check opens to be put right.
	await tests.getByRole('button', { name: /The round ends/ }).tap();
	await pickOption(
		page,
		entry.getByRole('combobox', { name: 'Ending' }),
		'Those without the word get away'
	);
	await confirm.tap();
	await tests.getByTestId('tests-run').tap();
	await expect(status).toHaveText('1 of 1 pass on this version');
	expect(await readJson(page)).toContain('"id": "my-game"');
});

test('a step of How it plays opens its own page, whose details go to their settings', async ({
	page
}) => {
	await openDesigner(page, 'Secret word', 'One vote');
	const plays = page.getByRole('tab', { name: 'How it plays' });
	if (await plays.isVisible()) await plays.tap();
	await page.getByTestId('flow-vote').tap();
	const opened = page.getByTestId('flow-page');
	await expect(opened.getByTestId('flow-step-guess')).toContainText('Odd one out');
	await opened.getByRole('tab', { name: 'Clues' }).tap();
	await opened.getByRole('button', { name: 'Each player gives a clue' }).tap();
	await expect(page.locator('[data-path="game.clues.by"]').first()).toBeVisible();
});
