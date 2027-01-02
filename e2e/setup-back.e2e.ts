import { expect, test, type Page } from '@playwright/test';
import { addGameFiles } from './game-files.ts';
import { buildBag, openStep } from './bag-steps.ts';
import { chooseGame, openGameTab, pickModes, pickScript } from './new-game.ts';
import { pickNumber } from './number-select.ts';
import { addGameModes } from './game-mode-files.ts';

// Trevor (2026-12-23): "The right arrow when making a new game goes right, but left always goes to
// new game. Should it do that, or back a level", then "One step back, everywhere": the bar's left
// button and the phone's own Back both open the step before, and what was chosen is kept.

const bar = (page: Page) => page.getByRole('navigation', { name: 'Setup', exact: true });
const step = (page: Page, name: string) =>
	page.getByRole('tablist', { name: 'Setup steps' }).getByRole('tab', { name });
const tapCharacter = (page: Page, name: string) =>
	page.getByRole('button', { name, exact: true }).tap();

async function create(page: Page): Promise<void> {
	await page.getByRole('button', { name: 'Create game' }).tap();
	await expect(page).toHaveURL(/\/game\/[\w-]+\/setup$/);
	await expect(page.getByTestId('setup-next')).toBeVisible();
}

/** Two characters and a bluff chosen, on the Bluffs step. */
async function chooseSome(page: Page): Promise<void> {
	await openStep(page, 'Characters');
	await tapCharacter(page, 'Piano Player');
	await tapCharacter(page, 'Outlaw');
	await openStep(page, 'Bluffs');
	await tapCharacter(page, 'Card Counter');
	await expect(step(page, 'Bluffs 1/3')).toHaveAttribute('aria-selected', 'true');
}

for (const how of ['the left button', 'the phone’s Back'] as const) {
	test(`${how} goes back one step at a time, and New game keeps what was chosen`, async ({
		page
	}) => {
		await page.goto('/new-game');
		await pickScript(page, 'First Round');
		await create(page);
		await chooseSome(page);
		const back = async (name: string) => {
			await expect(bar(page).getByRole('button', { name })).toBeVisible();
			if (how === 'the left button') await bar(page).getByRole('button', { name }).tap();
			else await page.evaluate(() => history.back());
		};

		await back('Characters');
		await expect(step(page, 'Characters 2/8')).toHaveAttribute('aria-selected', 'true');
		await back('Players');
		await expect(step(page, 'Players 8')).toHaveAttribute('aria-selected', 'true');
		await back('New game');
		await expect(page).toHaveURL(/\/new-game#back$/);

		// The same script again has them all, once.
		await create(page);
		await expect(step(page, 'Characters 2/8')).toHaveAttribute('aria-selected', 'true');
		await expect(step(page, 'Bluffs 1/3')).toBeVisible();
	});
}

test('another script starts empty, and so does New game opened afresh', async ({ page }) => {
	await page.goto('/new-game');
	await create(page);
	await chooseSome(page);
	for (const name of ['Characters', 'Players', 'New game'])
		await bar(page).getByRole('button', { name }).tap();
	await expect(page).toHaveURL(/\/new-game#back$/);
	await pickScript(page, 'Bad Blood');
	await create(page);
	await expect(step(page, 'Characters 0/8')).toBeVisible();

	await chooseSomeOf(page, 'Riverboat Captain');
	for (const name of ['Players', 'New game']) await bar(page).getByRole('button', { name }).tap();
	await expect(page).toHaveURL(/\/new-game#back$/);
	await page.goto('/new-game');
	await pickScript(page, 'Bad Blood');
	await create(page);
	await expect(step(page, 'Characters 0/8')).toBeVisible();
});

async function chooseSomeOf(page: Page, name: string): Promise<void> {
	await openStep(page, 'Characters');
	await tapCharacter(page, name);
	await expect(step(page, 'Characters 1/8')).toBeVisible();
}

test('the browser’s Back from New game skips the setup of the game that was dropped', async ({
	page
}) => {
	await page.goto('/rules');
	await page.goto('/new-game');
	await create(page);
	await chooseSome(page);
	await openStep(page, 'Characters');
	await buildBag(page);
	// A bag this short asks first.
	await page.getByRole('alertdialog').getByRole('button', { name: 'Confirm' }).tap();
	await expect(page).toHaveURL(/\/draw$/);
	await bar(page).getByRole('link', { name: 'Characters' }).tap();
	await page.getByRole('alertdialog').getByRole('button', { name: 'Confirm' }).tap();
	await expect(page).toHaveURL(/\/setup$/);
	for (const name of ['Players', 'New game']) await bar(page).getByRole('button', { name }).tap();
	await expect(page).toHaveURL(/\/new-game#back$/);
	await page.evaluate(() => history.back());
	await expect(page).toHaveURL(/\/new-game$/);
	await expect(page.getByRole('button', { name: 'Create game' })).toBeVisible();
});

test('two games at once: town 2 goes back to town 1, and the review to town 2', async ({
	page
}) => {
	await addGameModes(page);
	await page.goto('/new-game');
	await pickModes(page, 'Two games at once (Beta)');
	const panel = page.getByRole('main');
	await openGameTab(page, 'Script');
	await panel.getByRole('combobox', { name: 'Town 2 script' }).tap();
	await page.getByRole('option', { name: /^Bad Blood by/ }).tap();
	await openGameTab(page, 'Modes and rules');
	await pickNumber(panel, 'Players', 5);
	await panel.getByRole('button', { name: 'Create game' }).tap();
	await expect(page).toHaveURL(/\/game\/[\w-]+\/setup$/);
	const first = page.url();
	await openStep(page, 'Characters');
	for (const name of ['Barkeep', 'Piano Player', 'Deputy', 'Apothecary', 'Outlaw'])
		await tapCharacter(page, name);
	await buildBag(page);
	await expect(page).not.toHaveURL(first);
	const second = page.url();
	await expect(step(page, 'Players 5')).toHaveAttribute('aria-selected', 'true');

	await bar(page).getByRole('button', { name: 'Town 1' }).tap();
	await expect(page).toHaveURL(first);
	await expect(step(page, 'Characters 5/5')).toHaveAttribute('aria-selected', 'true');
	// Its bag is built already, so the main button names the town after it.
	await bar(page).getByRole('button', { name: 'Town 2' }).tap();
	await expect(page).toHaveURL(second);

	await openStep(page, 'Characters');
	for (const name of [
		'Godparent',
		'Riverboat Captain',
		'Night Porter',
		'Cattle Rustler',
		'Revenant'
	])
		await tapCharacter(page, name);
	await buildBag(page);
	await expect(page).toHaveURL(/\/towns\/[\w-]+\/review$/);
	await bar(page).getByRole('link', { name: 'Town 2' }).tap();
	await expect(page).toHaveURL(second);
	await expect(step(page, 'Characters 5/5')).toBeVisible();

	// All the way back, and both towns come back with their characters.
	for (const name of ['Players', 'Town 1', 'Players', 'New game'])
		await bar(page).getByRole('button', { name }).tap();
	await expect(page).toHaveURL(/\/new-game#back$/);
	await openGameTab(page, 'Script');
	await expect(panel.getByRole('combobox', { name: 'Town 2 script' })).toContainText('Bad Blood');
	await panel.getByRole('button', { name: 'Create game' }).tap();
	await expect(step(page, 'Characters 5/5')).toBeVisible();
	await buildBag(page);
	await expect(step(page, 'Characters 5/5')).toBeVisible();
	await expect(page.getByRole('button', { name: 'Godparent', exact: true })).toBeVisible();
});

for (const { game, path } of [
	{ game: 'Imposter', path: '/word-games/wildheart-imposter' },
	{ game: 'Before Sunup', path: '/one-night/wildheart-before-sunup' }
]) {
	test(`${game}'s setup goes back to New game, with the game still picked`, async ({ page }) => {
		await addGameFiles(page, 'imposter', 'before-sunup');
		await page.goto('/new-game');
		await chooseGame(page, game);
		await page.getByTestId('create-game').tap();
		await expect(page).toHaveURL(path);
		await bar(page).getByRole('button', { name: 'New game' }).tap();
		await expect(page).toHaveURL(/\/new-game#back$/);
		await page.getByTestId('create-game').tap();
		await expect(page).toHaveURL(path);
		await page.evaluate(() => history.back());
		await expect(page).toHaveURL(/\/new-game#back$/);
		await expect(page.getByTestId('create-game')).toBeVisible();
	});
}

test(
	'going back to New game keeps the Game settings, the bluffs and the characters of a mode’s game',
	{ tag: '@data-check' },
	async ({ page }) => {
		await addGameModes(page);
		await page.goto('/new-game');
		await pickModes(page, 'Flesh and Bone (Beta)');
		await create(page);
		await page.getByTestId('game-options').getByRole('button', { name: 'Game settings' }).tap();
		const settings = page.getByRole('dialog', { name: 'Game settings' });
		const track = settings.getByRole('checkbox', {
			name: 'Track nominations',
			includeHidden: true
		});
		await settings.getByText('Track nominations', { exact: true }).tap();
		await expect(track).toBeChecked();
		await settings.getByRole('button', { name: 'Close' }).tap();
		await openStep(page, 'Players');
		await pickNumber(page, 'Players', 9);
		await chooseSome(page);
		for (const name of ['Characters', 'Players', 'New game'])
			await bar(page).getByRole('button', { name }).tap();
		await expect(page).toHaveURL(/\/new-game#back$/);

		await create(page);
		await expect(step(page, 'Characters 2/9')).toBeVisible();
		await expect(step(page, 'Bluffs 1/3')).toBeVisible();
		await openStep(page, 'Players');
		await page.getByTestId('game-options').getByRole('button', { name: 'Game settings' }).tap();
		await expect(track).toBeChecked();
	}
);
