import { expect, test, type Page } from '@playwright/test';
import { pickNumber } from './number-select.ts';
import { addRule, openDesigner, readJson } from './table-designer.ts';

/** The Game designer on a game mode of one of the app's games. */
async function designMode(page: Page, game: RegExp) {
	await page.goto('/build-game');
	const builder = page.getByTestId('game-designer');
	await builder.getByRole('combobox', { name: 'Game', exact: true }).tap();
	await page.getByRole('option', { name: game }).tap();
	await addRule(page, 'Set up', 'Dealing');
	return builder;
}

const rules = (page: Page) => page.getByTestId('deal-rules');
const dialog = (page: Page) => page.getByTestId('count-rule');
/** What the open rule comes to at each player count, in order. */
const strip = (page: Page) => page.getByTestId('count-rule-strip').locator('dd');

// Trevor, 2026-12-23: "better design how team counts are calculated and quantified"; he picked a
// rule for each type, with the table they work out to and How it plays saying where each comes from.
test('how many of a type are dealt is a rule, changed in a dialog', async ({ page }) => {
	await designMode(page, /^Blood on the Clocktower/);
	const minions = rules(page).getByRole('button', { name: /^How many Minions/ });
	await expect(minions).toContainText('1, then 1 more at 10 players and every 3 after');
	await minions.tap();
	await expect(strip(page)).toHaveText(['1', '1', '1', '1', '1', '2', '2', '2', '3', '3', '3']);

	const before = await page.getByTestId('count-rule-strip').boundingBox();
	await dialog(page).getByText('A share', { exact: true }).tap();
	await expect(strip(page)).toHaveText(['1', '1', '1', '2', '2', '2', '2', '3', '3', '3', '3']);
	// Another way of counting never moves what is under it.
	expect((await page.getByTestId('count-rule-strip').boundingBox())!.y).toBe(before!.y);
	await pickNumber(dialog(page), '1 for every', '5 players');
	await expect(strip(page).last()).toHaveText('3');
	await page.getByRole('button', { name: 'Done' }).tap();
	await expect(minions).toContainText('1 for every 5 players');

	// A type made everyone else: the one that was keeps what it dealt.
	await rules(page)
		.getByRole('button', { name: /^How many Outsiders/ })
		.tap();
	await dialog(page).getByText('Everyone else', { exact: true }).tap();
	await page.getByRole('button', { name: 'Done' }).tap();
	await expect(rules(page).getByRole('button', { name: /^How many Townsfolk/ })).not.toContainText(
		'Everyone else'
	);
	await expect(page.getByTestId('deal-sum')).toHaveText('Every player gets a character');
});

test('rules that can’t deal every table say at which one', async ({ page }) => {
	await designMode(page, /^Blood on the Clocktower/);
	await rules(page)
		.getByRole('button', { name: /^How many Demons/ })
		.tap();
	await pickNumber(dialog(page), 'How many', '7');
	await page.getByRole('button', { name: 'Done' }).tap();
	await expect(page.getByTestId('deal-sum')).toHaveText('With 5 players, that deals 8');
});

test('How it plays adds up each team and says where its counts come from', async ({ page }) => {
	const builder = await designMode(page, /^Blood on the Clocktower/);
	// A player count tapped in the table is the one How it plays shows.
	const table = builder.getByTestId('setup-table').filter({ visible: true });
	await table.getByRole('button', { name: '9 players', exact: true }).tap();
	const tab = page.getByRole('tab', { name: 'How it plays' });
	await tab.tap();
	const flow = page.getByTestId('game-flow');
	await expect(flow.getByTestId('flow-total')).toHaveText(['7 of 9', '2 of 9']);
	await expect(flow.getByTestId('flow-team').first()).toContainText('Everyone else');
	await expect(flow.getByTestId('flow-team').last()).toContainText('Always 1');

	const changes = flow.getByTestId('flow-changes');
	await expect(changes).toContainText(/\d+ characters change these/);
	await changes.tap();
	await expect(page.getByTestId('count-changers')).toContainText('+2 Outsiders');
});

test('a game of elections is dealt by the same rules', async ({ page }) => {
	await openDesigner(page, 'Elections', 'Cards on tracks');
	await rules(page)
		.getByRole('button', { name: /^How many Red players/ })
		.tap();
	// The app deals it, so no one picks a number within a range.
	await expect(dialog(page).getByText('Goes up', { exact: true })).toBeVisible();
	await expect(dialog(page).getByText(/ picks$/)).toHaveCount(0);
	await pickNumber(dialog(page), 'At most', '2');
	await page.getByRole('button', { name: 'Done' }).tap();
	expect(await readJson(page)).toMatch(/"most":\s*2/);
});
