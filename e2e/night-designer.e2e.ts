import { expect, test } from '@playwright/test';
import { chooseGame, pickOption } from './new-game.ts';
import { openDesigner, readJson } from './table-designer.ts';

/**
 * A one night game in the Game designer, its night a row of role cards (Trevor picked "The night
 * as a row of role cards", 2026-12-22): start from a plain game of that shape, tap a role in the order they
 * wake, and change what it does.
 */
test('a role is changed in the order they wake, and the game is saved and picked', async ({
	page
}) => {
	await openDesigner(page, 'One night', 'Cards');
	const order = page.getByTestId('night-order');
	const asleep = page.getByTestId('night-asleep');
	const panel = page.getByTestId('designer-space').filter({ hasText: /wakes|sleeps/ });
	const cards = order.getByRole('button');
	await expect(cards).toHaveCount(4);

	// The Looker wakes one place earlier, and looks at a player's card alone.
	const looker = cards.filter({ hasText: 'Looker' });
	await looker.tap();
	await expect(looker).toHaveAttribute('aria-pressed', 'true');
	await expect(panel).toContainText('Looker, wakes 2 of 4');
	await panel.getByRole('button', { name: 'Earlier' }).tap();
	await expect(panel).toContainText('Looker, wakes 1 of 4');
	await expect(cards.nth(0)).toContainText('Looker');
	await expect(looker).toContainText('or 2 in the centre');
	await pickOption(page, page.getByTestId('night-looks'), 'A player’s card');
	await expect(looker).not.toContainText('centre');

	// A role that sleeps is woken from its own row, and stays picked.
	await asleep.getByRole('button').filter({ hasText: 'Blue player' }).tap();
	await expect(panel).toContainText('Blue player, sleeps');
	await expect(page.getByTestId('night-swaps')).toBeDisabled();
	await panel.getByRole('button', { name: 'Wake it' }).tap();
	await expect(cards).toHaveCount(5);
	await expect(panel).toContainText('Blue player, wakes 5 of 5');
	await pickOption(page, page.getByTestId('night-swaps'), 'Its card and one in the centre');
	await expect(cards.filter({ hasText: 'Blue player' })).toContainText('Swaps with the centre');

	expect(await readJson(page)).toContain('"id": "my-game"');
	await page.getByRole('button', { name: 'Save', exact: true }).tap();
	await expect(page.getByRole('button', { name: 'Saved', exact: true })).toBeDisabled();
	await page.goto('/new-game');
	await chooseGame(page, 'My Game (Custom)');
});

test('a night of dice is set for each table size, and a role gets its own way to win', async ({
	page
}) => {
	await openDesigner(page, 'One night', 'Dice');
	await pickOption(page, page.getByTestId('night-table-size'), '6 players');
	const joins = page.getByTestId('night-joins');
	await expect(joins).toHaveText(/1/);
	await pickOption(page, joins, '2');
	await pickOption(page, page.getByTestId('night-table-size'), '8 players');
	await pickOption(page, joins, '0');
	await pickOption(page, page.getByTestId('night-table-size'), '6 players');
	await expect(joins).toHaveText(/2/);

	// Its drop-down offers the next role once one is given its way.
	await page.getByTestId('night-own-ways').tap();
	await page.getByRole('option', { name: 'Sleeper', exact: true }).tap();
	await expect(
		page.getByRole('button', { name: 'Remove the ways Sleeper wins on its own' })
	).toBeVisible();
	const json = JSON.parse(await readJson(page)) as {
		game: {
			night: { dice: { followers: { at: Record<string, { count: number }> } } };
			types: { id: string; alsoWins?: unknown }[];
		};
	};
	const { at } = json.game.night.dice.followers;
	expect(at['6']).toEqual({ count: 2 });
	expect(at['8']).toBeUndefined();
	expect(json.game.types.find(({ id }) => id === 'blue')?.alsoWins).toEqual([[{ own: 'dies' }]]);
});

// Its tests, written the way a board game's are (M100): players by role, then the night and vote.
test('writes a test of the game from its own roles, night and vote', async ({ page }) => {
	await openDesigner(page, 'One night', 'Cards');
	const tests = page.getByTestId('designer-tests');
	const status = tests.getByTestId('tests-status');
	await tests.getByRole('button', { name: 'Add a test' }).tap();
	await tests.getByTestId('tests-run').tap();
	await expect(status).toHaveText('1 of 1 pass on this version');

	await tests.getByRole('button', { name: 'Add a player' }).tap();
	const picker = page.getByRole('dialog', { name: 'Add a player' });
	for (const role of ['Red player', 'Taker', 'Blue player'])
		await picker.getByRole('button', { name: new RegExp(`^${role}`) }).tap();
	await picker.getByRole('button', { name: 'Close' }).tap();

	const entry = page.getByTestId('test-entry');
	const form = entry.getByTestId('test-entry-form');
	const confirm = page.getByRole('button', { name: 'Confirm' });
	await tests.getByRole('button', { name: 'Add a step' }).tap();
	await pickOption(page, form, 'The day begins');
	await confirm.tap();
	await tests.getByRole('button', { name: 'Add a step' }).tap();
	await pickOption(page, form, 'Who is voted out');
	await entry.getByRole('combobox', { name: 'Voted out' }).tap();
	await page.getByRole('option').first().tap();
	await page.keyboard.press('Escape');
	await confirm.tap();
	await expect(tests).toContainText('Voted out: ');

	await tests.getByRole('button', { name: 'Add a check' }).tap();
	await pickOption(page, form, 'A team wins');
	await pickOption(page, entry.getByRole('combobox', { name: 'Team' }), 'Red team');
	await confirm.tap();
	await tests.getByTestId('tests-run').tap();
	await expect(status).toHaveText('0 of 1 pass on this version');

	// Tapped, the check opens to be put right.
	await tests.getByRole('button', { name: /Red team win/ }).tap();
	await pickOption(page, entry.getByRole('combobox', { name: 'Team' }), 'Blue team');
	await confirm.tap();
	await tests.getByTestId('tests-run').tap();
	await expect(status).toHaveText('1 of 1 pass on this version');
	expect(await readJson(page)).toContain('"id": "my-game"');
});

test('a step of How it plays opens its own page, whose details go to their settings', async ({
	page
}) => {
	await openDesigner(page, 'One night', 'Cards');
	await page.getByRole('tab', { name: 'How it plays' }).tap();
	await page.getByTestId('flow-night').tap();
	const opened = page.getByTestId('flow-page');
	await expect(opened.getByRole('heading', { name: 'Night' })).toBeVisible();
	await expect(opened.getByTestId('flow-step-wake-looker')).toContainText('Looks at a player');
	await opened.getByRole('tab', { name: 'Day' }).tap();
	await expect(opened.getByTestId('flow-step-vote')).toBeVisible();

	await opened.getByRole('tab', { name: 'Night' }).tap();
	await opened.getByRole('button', { name: 'Looker', exact: true }).tap();
	await expect(page.getByRole('tab', { name: 'Settings' })).toHaveAttribute(
		'aria-selected',
		'true'
	);
	await expect(page.getByTestId('night-order')).toBeInViewport();
});
