import { expect, test, type Page } from '@playwright/test';
import { pickOption } from './new-game.ts';
import { openDesigner, readJson } from './table-designer.ts';

/**
 * Games of two rooms in the Game designer: the rounds are drawn as their two rooms and the cards
 * as players hold them, and tapping one opens its settings under it.
 */
const cards = (page: Page) => page.getByTestId('rooms-cards').getByRole('button');
const fits = (page: Page) =>
	page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth);
const gameOf = async (page: Page) =>
	(JSON.parse(await readJson(page)) as { game: Record<string, unknown> }).game;
const open = (page: Page) => openDesigner(page, 'Two rooms', 'Two Rooms and a Boom');

test('the rounds of a game of two rooms are changed on their rooms', async ({ page }) => {
	await open(page);
	const track = page.getByTestId('rooms-screens');
	await expect(track.getByRole('button', { name: /Round \d|The end/ })).toHaveCount(4);
	expect(await fits(page)).toBe(true);

	// The second round: a longer clock, and two hostages at the smallest tables.
	const second = track.getByRole('button', { name: /Round 2/ });
	await second.tap();
	await expect(second).toHaveAttribute('aria-pressed', 'true');
	const panel = page
		.getByTestId('designer-space')
		.filter({ has: page.getByTestId('rooms-from-0') });
	await panel.getByRole('textbox', { name: 'Minutes' }).fill('4');
	await expect(second).toContainText('4:00');
	await pickOption(page, page.getByTestId('rooms-sends-0'), '2');
	// The smallest table's row starts with the fewest who can play, so it stays.
	await expect(page.getByTestId('rooms-from-0')).toBeDisabled();

	await track.getByRole('button', { name: 'Add a round' }).tap();
	await expect(track.getByRole('button', { name: /Round \d/ })).toHaveCount(4);
	await expect(page.getByTestId('rooms-plan')).toContainText('4 rounds');

	const game = (await gameOf(page)) as {
		rooms: { plans: { seconds: number[]; hostages: { each: number[] }[] }[] };
	};
	const [plan] = game.rooms.plans;
	expect(plan?.seconds).toHaveLength(4);
	expect(plan?.seconds[1]).toBe(240);
	expect(plan?.hostages[0]?.each[1]).toBe(2);
});

test('the longer game has rounds of its own, from a player count', async ({ page }) => {
	await open(page);
	await expect(page.getByTestId('rooms-plan-from')).toBeDisabled();
	await pickOption(page, page.getByTestId('rooms-plan'), '5 rounds');
	await expect(
		page.getByTestId('rooms-screens').getByRole('button', { name: /Round \d/ })
	).toHaveCount(5);
	await pickOption(page, page.getByTestId('rooms-plan-from'), '12 players');
	const game = (await gameOf(page)) as { rooms: { plans: { from?: number }[] } };
	expect(game.rooms.plans[1]?.from).toBe(12);
});

test('the cards of a game of two rooms are changed on the cards', async ({ page }) => {
	await open(page);
	const count = await cards(page).count();
	expect(await fits(page)).toBe(true);
	// The two who decide the game are always dealt, on their own sides.
	await expect(page.getByTestId('card-dealt')).toContainText('Always');
	await expect(page.getByTestId('card-dealt')).toBeDisabled();

	await page.getByTestId('new-card').fill('Courier');
	await page.getByTestId('new-card').press('Enter');
	await expect(cards(page)).toHaveCount(count + 1);
	await expect(cards(page).last()).toHaveAttribute('aria-pressed', 'true');
	await page.getByTestId('card-goal').fill('Go over in every round');
	await expect(cards(page).last()).toContainText('Go over in every round');

	const game = (await gameOf(page)) as { types: { one: string; ability: string }[] };
	expect(game.types.at(-1)).toMatchObject({ one: 'Courier', ability: 'Go over in every round' });
	await page.getByRole('button', { name: 'Remove this card' }).tap();
	await expect(cards(page)).toHaveCount(count);
});

// Its tests, written the way a board game's are (M100).
test('writes a test of a game of two rooms', async ({ page }) => {
	await open(page);
	const tests = page.getByTestId('designer-tests');
	await tests.getByRole('button', { name: 'Add a test' }).tap();
	const form = page.getByTestId('test-entry').getByTestId('test-entry-form');
	const confirm = page.getByRole('button', { name: 'Confirm' });
	await tests.getByRole('button', { name: 'Add a check' }).tap();
	await pickOption(page, form, 'Whether a table can play');
	await pickOption(
		page,
		page.getByTestId('test-entry').getByRole('combobox', { name: 'Players' }),
		'6'
	);
	await confirm.tap();
	await expect(tests).toContainText('6 players can play');
	await tests.getByTestId('tests-run').tap();
	await expect(tests.getByTestId('tests-status')).toHaveText('1 of 1 pass on this version');
});

test('a step of How it plays opens its own page, whose details open their round', async ({
	page
}) => {
	await open(page);
	const plays = page.getByRole('tab', { name: 'How it plays' });
	if (await plays.isVisible()) await plays.tap();
	await page.getByTestId('flow-round-1').tap();
	const opened = page.getByTestId('flow-page');
	await expect(opened.getByTestId('flow-step-hostages')).toContainText('1 from each room');
	expect(await fits(page)).toBe(true);
	await opened.getByRole('button', { name: 'The leaders pick hostages' }).tap();
	await expect(
		page.getByTestId('rooms-screens').getByRole('button', { name: /Round 2/ })
	).toHaveAttribute('aria-pressed', 'true');
});
