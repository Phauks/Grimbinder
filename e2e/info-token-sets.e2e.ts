import { leaveBuildersOnClocktower } from './clocktower-builders.ts';
import { expect, test, type Page } from '@playwright/test';
import { addGameFiles } from './game-files.ts';

test.beforeEach(({ page }) => leaveBuildersOnClocktower(page));

// Trevor (2026-12-18): info tokens become Workshop items, an "info token set" for one game;
// "botc has default cards, but you can also add custom ones" (several sets in play at once).
const tableCards = {
	kind: 'info-tokens',
	format: 1,
	id: 'table-cards',
	name: 'Table cards',
	game: 'botc',
	author: 'Wildheart',
	cards: [
		{ id: 'did-you-vote', text: 'Did you vote today?', group: 'questions' },
		{ id: 'select-a-player', text: 'Select a player', group: 'actions' }
	]
};

async function addSet(page: Page, set: object) {
	await page.goto('/library');
	await page.getByLabel('Script file').setInputFiles({
		name: 'cards.json',
		mimeType: 'application/json',
		buffer: Buffer.from(JSON.stringify(set))
	});
}

const section = (page: Page, name: string) =>
	page.locator('section.collapsible').filter({ has: page.getByRole('heading', { name }) });

test('an added card set is kept in the Library and its cards join the game’s own', async ({
	page
}) => {
	await addGameFiles(page, 'bar-the-doors');
	await addSet(page, tableCards);
	const pane = page
		.getByRole('dialog', { name: 'Table cards' })
		.or(page.getByRole('region', { name: 'Table cards' }));
	await expect(pane.getByTestId('set-cards')).toBeVisible();
	await expect(
		pane.getByRole('button', { name: 'Did you vote today?', exact: true })
	).toBeVisible();
	await expect(pane.getByRole('checkbox', { name: 'Use in games' })).toBeChecked();
	await page.goto('/library');
	const row = page.getByTestId('library-table').getByRole('button', { name: /^Table cards/ });
	await expect(row).toHaveAttribute('data-kind', 'info-tokens');
	await expect(row).toContainText('Blood on the Clocktower · 2 cards');

	// In play: its cards sit in their sections beside the game's own.
	await page.goto('/info-tokens');
	const sets = page.getByTestId('info-tokens-sets');
	await expect(sets).toHaveText('Table cards');
	const questions = section(page, 'Questions');
	await expect(
		questions.getByRole('button', { name: 'Did you vote today?', exact: true })
	).toBeVisible();
	await expect(
		section(page, 'Actions').getByRole('button', { name: 'Select a player', exact: true })
	).toBeVisible();
	await expect(
		section(page, 'Info').getByRole('button', { name: 'This is the Demon', exact: true })
	).toBeVisible();

	// Ticked off under Card sets, they go; the game's own cards stay.
	await sets.tap();
	await page.getByRole('option', { name: /^Table cards/ }).tap();
	await page.keyboard.press('Escape');
	await expect(sets).toHaveText('No card sets');
	await expect(questions.getByText('No info tokens', { exact: true })).toBeVisible();
	await expect(
		section(page, 'Info').getByRole('button', { name: 'This is the Demon', exact: true })
	).toBeVisible();

	// Another game has none of these cards, nor Blood on the Clocktower's.
	await page.getByTestId('info-tokens-game').tap();
	await page.getByRole('option', { name: 'Bar the Doors', exact: true }).tap();
	await expect(sets).toHaveText('No card sets');
	await expect(section(page, 'Info').getByText('No info tokens', { exact: true })).toBeVisible();
});

test('a file that is not a usable card set says why', async ({ page }) => {
	await addSet(page, { ...tableCards, cards: [] });
	await expect(page.getByText('This info token set has no cards.')).toBeVisible();
});
