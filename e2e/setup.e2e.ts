import { libraryItem, openImport } from './library-actions.ts';
import { expect, test, type Locator, type Page } from '@playwright/test';
import { addGameFiles } from './game-files.ts';
import { withMotion } from './motion.ts';
import { openProfile, setPlayerName } from './player-name.ts';
import {
	chooseCollection,
	chooseGame,
	chooseRulesOnSetup,
	pickScript,
	toBoard,
	chooseScript
} from './new-game.ts';
import { menuButton } from './shell.ts';
import { pageAction } from './page-actions.ts';
import { pickNumber } from './number-select.ts';
import { nameSeat } from './seat-name.ts';
import { buildBag, openStep, setPlayers } from './bag-steps.ts';
import { takenFocus } from './overlays.ts';
import { addSpecialRules } from './special-rules.ts';

// Character selection, the bag and the draw (ROADMAP Phase 2 Setup).

/** Starts a game of `script` with `players` seats and opens its character selection. */
async function selectionFor(page: Page, players: number, script = 'First Round') {
	await page.goto('/new-game');
	await pickScript(page, script);
	await page.getByRole('button', { name: 'Create game' }).tap();
	// A new game opens on character selection (G7), where the count is set (Trevor, 2026-10-28).
	await expect(page).toHaveURL(/\/game\/[\w-]+\/setup$/);
	await expect(page.getByRole('heading', { name: 'Build the bag', level: 1 })).toBeVisible();
	await setPlayers(page, players);
	await expect(page.getByTestId('player-count')).toHaveText(String(players));
}

test('the setup table is shown and follows the player count', async ({ page }) => {
	await selectionFor(page, 6);
	await openStep(page, 'Players');
	const table = page.getByTestId('setup-table');
	await expect(table).toBeVisible();
	const current = table.locator('thead [data-current]');
	await expect(current).toHaveText('6');
	await expect(table.locator('tbody [data-current]')).toHaveText(['3', '1', '1', '1']);
	await pickNumber(page, 'Players', 7);
	await expect(current).toHaveText('7');
	await expect(table.locator('tbody [data-current]')).toHaveText(['5', '0', '1', '1']);
	// Tapping a column sets the count too (Trevor, 2026-10-16), anywhere in the column.
	await table.locator('tbody tr[data-type="minion"] td').nth(5).tap();
	await expect(page.getByTestId('player-count')).toHaveText('10');
	await table.getByRole('button', { name: '5 players', exact: true }).tap();
	await expect(page.getByTestId('player-count')).toHaveText('5');
	await expect(table.getByRole('button', { name: '5 players', exact: true })).toHaveAttribute(
		'aria-pressed',
		'true'
	);
});

test("character selection names the script, as every script's name", async ({ page }) => {
	// Trevor, 2026-10-31: "in character selector, you should be able to see the script logo".
	await selectionFor(page, 6);
	await openStep(page, 'Players');
	const name = page.getByTestId('setup-script-name');
	await expect(name).toHaveText('First Round');
	// The game, its script and its settings are one Game card, so one cog; the header is one
	// row of icons (Trevor, 2026-12-18: settings go in their section).
	const card = page.getByRole('region', { name: 'Game', exact: true });
	await expect(card.getByTestId('setup-game-name')).toBeVisible();
	await expect(card.getByTestId('setup-script-name')).toBeVisible();
	await expect(card.getByRole('button', { name: /^Special rules/ })).toBeVisible();
	await expect(card.getByRole('button', { name: 'Game settings' })).toBeVisible();
	await card.getByRole('button', { name: 'Bag draw' }).tap();
	await expect(page.getByTestId('bag-settings')).toBeVisible();
	await page.keyboard.press('Escape');
	const header = page.getByTestId('page-actions');
	await expect(header.getByRole('button', { name: 'Bag draw' })).toHaveCount(0);
	await expect(header.getByRole('button', { name: 'Seating' })).toBeVisible();
});

test('setup is one flow of two steps with the same bar on each', async ({ page }) => {
	await selectionFor(page, 5);
	const board = new URL(page.url()).pathname.replace(/\/setup$/, '');
	// No step header: the bar at the bottom moves between the steps (Trevor, 2026-10-17).
	await expect(page.getByRole('navigation', { name: 'Setup steps' })).toHaveCount(0);
	// The bar: Back on the left, the step's main action on the right.
	const bar = page.getByRole('navigation', { name: 'Setup', exact: true });
	const barButtons = async () => {
		const [back, next] = await Promise.all([
			bar.locator('a, button').first().boundingBox(),
			bar.locator('a, button').last().boundingBox()
		]);
		expect(back!.x).toBeLessThan(next!.x);
		return { back, next };
	};
	// Back is the step before (Trevor, 2026-12-23); the board is one tap away.
	await expect(bar.getByRole('button', { name: 'Players' })).toBeVisible();
	await expect(bar.getByTestId('setup-to-board')).toBeVisible();
	await expect(bar.getByRole('button', { name: 'Build bag' })).toBeVisible();
	const onCharacters = await barButtons();

	await select(page, 'Barkeep', 'Piano Player', 'Deputy', 'Apothecary', 'Outlaw');
	await buildBag(page);
	await expect(page).toHaveURL(`${board}/draw`);
	await expect(bar.getByRole('link', { name: 'Characters' })).toBeVisible();
	await expect(bar.getByRole('link', { name: 'Binder' })).toBeVisible();
	// Same place on both steps.
	const onDraw = await barButtons();
	expect(Math.abs(onDraw.back!.y - onCharacters.back!.y)).toBeLessThan(2);
	expect(
		Math.abs(
			onDraw.next!.x + onDraw.next!.width - (onCharacters.next!.x + onCharacters.next!.width)
		)
	).toBeLessThan(2);
	// Leaving the draw before every tile is drawn asks first (Trevor, 2026-10-16).
	const leave = page.getByRole('alertdialog', { name: 'Leave the draw?' });
	await bar.getByRole('link', { name: 'Characters' }).tap();
	await expect(leave).toContainText('5 of 5 tiles haven’t been drawn.');
	await leave.getByRole('button', { name: 'Confirm' }).tap();
	await expect(page).toHaveURL(`${board}/setup`);
	await bar.getByRole('button', { name: 'Continue draw' }).tap();
	await expect(page).toHaveURL(`${board}/draw`);

	// Once the draw has started, the way back stays on screen.
	await page.getByRole('button', { name: 'Tile 1', exact: true }).tap();
	await page.getByRole('button', { name: 'Confirm' }).tap();
	await expect(page.getByTestId('reveal')).toBeHidden();
	await expect(page.getByText(/\d+ left|Enter draws/)).toHaveCount(0);
	await bar.getByRole('link', { name: 'Characters' }).tap();
	await expect(leave).toContainText('4 of 5 tiles haven’t been drawn.');
	await leave.getByRole('button', { name: 'Cancel' }).tap();
	await expect(page).toHaveURL(`${board}/draw`);
	await page.goBack();
	await expect(leave).toBeVisible();
	await leave.getByRole('button', { name: 'Cancel' }).tap();
	await expect(page).toHaveURL(`${board}/draw`);
	await bar.getByRole('link', { name: 'Characters' }).tap();
	await leave.getByRole('button', { name: 'Confirm' }).tap();
	await expect(page).toHaveURL(`${board}/setup`);
	// Going back changes nothing: with the same characters, the button goes back to the same
	// draw (Trevor, 2026-10-17).
	await bar.getByRole('button', { name: 'Continue draw' }).tap();
	await expect(page).toHaveURL(`${board}/draw`);
	await expect(page.getByRole('button', { name: /^Tile \d, drawn$/ })).toHaveCount(1);
	await bar.getByRole('link', { name: 'Characters' }).tap();
	await leave.getByRole('button', { name: 'Confirm' }).tap();
	// Other characters make a new bag: it asks first, and the old draw leaves the grimoire.
	await select(page, 'Deputy', 'Card Counter');
	await bar.getByRole('button', { name: 'Build bag' }).tap();
	const replace = page.getByRole('alertdialog', { name: 'Replace the bag?' });
	await expect(replace).toContainText('1 of 5 tiles has been drawn.');
	await replace.getByRole('button', { name: 'Cancel' }).tap();
	await bar.getByRole('button', { name: 'Build bag' }).tap();
	await replace.getByRole('button', { name: 'Confirm' }).tap();
	await expect(page).toHaveURL(`${board}/draw`);
	await expect(page.getByRole('button', { name: /^Tile \d, drawn$/ })).toHaveCount(0);
	// No "Next: Seat 1": the draw order is never shown (Trevor, 2026-10-19).
	await expect(page.getByTestId('next-seat')).toHaveCount(0);
	await page.getByRole('button', { name: 'Tile 1', exact: true }).tap();
	await page.getByRole('button', { name: 'Confirm' }).tap();

	// Finishing goes to the board, which opens its setup reminders.
	await bar.getByRole('link', { name: 'Binder' }).tap();
	await leave.getByRole('button', { name: 'Confirm' }).tap();
	await expect(page).toHaveURL(new RegExp(`${board}(#setup-reminders)?$`));
});

/** The names on the reveal to pick from, as read out: name, then what its marks say. */
const names = (reveal: Locator) =>
	reveal
		.getByTestId('reveal-name-choice')
		.evaluateAll((els) => els.map((el) => el.getAttribute('aria-label')));

const choice = (page: Page, name: string) =>
	page.getByRole('button', { name, exact: true }).and(page.locator('[aria-pressed]'));

/** One of the Bluffs step's sets: the Beast's first. */
const bluffSet = (page: Page, set: number) =>
	page.locator(`[data-testid="setup-bluff-set"][data-set="${set}"]`);

async function select(page: Page, ...names: string[]) {
	await openStep(page, 'Characters');
	for (const name of names) await choice(page, name).tap();
}

async function noSidewaysScroll(page: Page) {
	const overflow = await page.evaluate(
		() => document.documentElement.scrollWidth - document.documentElement.clientWidth
	);
	expect(overflow).toBeLessThanOrEqual(0);
}

// Trevor, 2026-10-17: the counts and search stay in view below the app header, never over it.
test('the counts and search stick at the top of the screen while the list scrolls', async ({
	page
}) => {
	await selectionFor(page, 5);
	await page.mouse.wheel(0, 3000);
	await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
	const counts = page.getByTestId('setup-counts');
	await expect(counts).toBeInViewport();
	const search = page.getByRole('searchbox', { name: 'Search characters' });
	await expect(search).toBeInViewport();
	for (const box of [await counts.boundingBox(), await search.boundingBox()]) {
		expect(box!.y).toBeGreaterThanOrEqual(-1);
	}
	expect((await counts.boundingBox())!.y).toBeLessThan(100);
	// It really did scroll: the page heading is gone.
	await expect(page.getByRole('heading', { name: 'Build the bag', level: 1 })).not.toBeInViewport();
});

test('tapping a type count shows the setup sheet count and every change to it', async ({
	page
}) => {
	// Trevor (2026-10-20): a small info popup, like definitions, with the base and each modifier.
	await selectionFor(page, 8);
	await select(page, 'Railroad Tycoon');
	const before = await page.getByTestId('setup-counts').boundingBox();
	await page.getByTestId('count-info-outsider').tap();
	const info = page.getByTestId('count-info');
	await expect(info).toBeVisible();
	await expect(info).toContainText('Setup sheet, 8 players1');
	await expect(info).toContainText(/Railroad Tycoon\s*: \+2 Outcasts/);
	await expect(info).toContainText('Expected3');
	await expect(info).toContainText('Chosen0');
	// An overlay: the counts don't move.
	expect(await page.getByTestId('setup-counts').boundingBox()).toEqual(before);
	await page.keyboard.press('Escape');
	await expect(info).toBeHidden();
	// Citizens make room for the Outcasts, so the Railroad Tycoon explains them too.
	await page.getByTestId('count-info-townsfolk').tap();
	await expect(info).toContainText('Setup sheet, 8 players5');
	await expect(info).toContainText(/Railroad Tycoon\s*: \+2 Outcasts/);
	await expect(info).toContainText('Expected3');
	// Tapping the open count again closes it (Trevor, 2026-10-28).
	await page.getByTestId('count-info-townsfolk').tap();
	await expect(info).toBeHidden();
});

test(
	'selection counts against the setup sheet and explains the Impostor',
	{ tag: '@rule-check' },
	async ({ page }) => {
		await selectionFor(page, 6);
		await select(page, 'Barkeep', 'Piano Player', 'Deputy', 'Impostor', 'Apothecary', 'Outlaw');
		// Adding the Impostor asks nothing (Trevor, 2026-10-16): the Impostor has no token in the bag,
		// so the check asks for one more Citizen, and who is the Impostor is decided after the draw.
		await expect(page.getByRole('dialog')).toHaveCount(0);
		const check = page.getByTestId('setup-check');
		await expect(page.getByTestId('warning-count')).not.toHaveText('0');
		await expect(check).toContainText(/Impostor\s*: \+1 Citizen in the bag/);
		await select(page, 'Card Counter');
		await expect(choice(page, 'Impostor')).toHaveAttribute('aria-pressed', 'true');
		await expect(page.getByTestId('count-townsfolk')).toHaveText('4');
		await expect(page.getByTestId('count-outsider')).toHaveText('1');
		await expect(page.getByTestId('warning-count')).toHaveText('0');
		await noSidewaysScroll(page);

		// A Railroad Tycoon needs two more Outcasts: the counts and the check say so, but nothing blocks.
		await select(page, 'Railroad Tycoon');
		await expect(page.getByTestId('warning-count')).not.toHaveText('0');
		await openStep(page, 'Players');
		// The check is on the Players step, not behind a button.
		await expect(page.getByRole('button', { name: /Check/ })).toHaveCount(0);
		await expect(check).toBeVisible();
		await expect(check).toContainText(/Railroad Tycoon\s*: \+2 Outcasts/);
		await select(page, 'Railroad Tycoon');

		// The selection is kept on the device.
		await page.reload();
		await expect(choice(page, 'Impostor')).toHaveAttribute('aria-pressed', 'true');
		await expect(page.getByTestId('warning-count')).toHaveText('0');

		// Clear is an icon by the search and says what it discards before clearing.
		await page.getByRole('button', { name: 'Clear selection' }).tap();
		const clear = page.getByRole('alertdialog', { name: 'Clear the selection?' });
		await expect(clear).toContainText('Now: 7 characters chosen. After: none.');
		await clear.getByRole('button', { name: 'Confirm' }).tap();
		await expect(page.getByTestId('count-townsfolk')).toHaveText('0');
		await page.getByRole('button', { name: 'Random selection' }).tap();
		await expect(page.getByTestId('warning-count')).toHaveText('0');
	}
);

test('characters can be searched by name or ability', async ({ page }) => {
	await selectionFor(page, 5);
	const search = page.getByRole('searchbox', { name: 'Search characters' });
	await search.fill('pairs of NEIGHBOURS');
	await expect(choice(page, 'Card Counter')).toBeVisible();
	await expect(choice(page, 'Outlaw')).toHaveCount(0);
	await search.press('Enter');
	await expect(search).not.toBeFocused();
	await choice(page, 'Card Counter').tap();
	await page.getByRole('button', { name: 'Clear search' }).tap();
	await expect(choice(page, 'Outlaw')).toBeVisible();
	await expect(choice(page, 'Card Counter')).toHaveAttribute('aria-pressed', 'true');
	await search.fill('zzzz');
	await expect(page.getByTestId('character-picker')).toHaveText('No matches');
});

// Trevor, 2026-10-19: with Stowed Away, "the 0-2 travelers should show themselves in the
// calculation". Rule: https://beardytas.com/garden-of-djinn/stowed-away/
test(
	'Stowed Away: up to 2 Strangers count in the bag, the rest for fewer players',
	{ tag: '@rule-check' },
	async ({ page }) => {
		await addSpecialRules(page);
		await page.goto('/new-game');
		await pickScript(page, 'First Round');
		await page.getByRole('button', { name: 'Create game' }).tap();
		await chooseRulesOnSetup(page, 'Stowed Away');
		await expect(page).toHaveURL(/\/game\/[\w-]+/);
		const gameId = new URL(page.url()).pathname.split('/')[2];
		await page.goto(`/game/${gameId}/setup`);
		await expect(page.getByRole('heading', { name: 'Build the bag', level: 1 })).toBeVisible();

		// The rule's Strangers are part of setup, so their section starts open.
		await openStep(page, 'Characters');
		const header = page.getByRole('button', { name: 'Strangers', exact: true });
		await expect(header).toHaveAttribute('aria-expanded', 'true');
		const travellers = page.locator('[data-testid="setup-counts"] [data-type="traveller"]');
		await expect(travellers).toContainText('0/ 0–2');
		await expect(travellers).toHaveAttribute('data-ok', '');

		// Two Strangers: the other counts are for 6 players.
		await select(page, 'Fall Guy', 'Quick Draw');
		await expect(travellers).toContainText('2/ 0–2');
		await expect(travellers).toHaveAttribute('data-ok', '');
		await expect(
			page.locator('[data-testid="setup-counts"] [data-type="townsfolk"]')
		).toContainText('/ 3');
		// A third is more than the rule allows.
		await select(page, 'Panhandler');
		await expect(travellers).not.toHaveAttribute('data-ok', '');
		await noSidewaysScroll(page);
	}
);

// Trevor, 2026-10-18: Strangers in the bag, the recommended ones listed first and every
// other one found through a searchable dialog.
test("Strangers can join the bag: the edition's are listed, the rest are a search away", async ({
	page
}) => {
	await selectionFor(page, 8);
	// Rarely in play, so the section starts closed (Trevor, 2026-10-18); its header opens it.
	const header = page.getByRole('button', { name: 'Strangers', exact: true });
	await expect(header).toHaveAttribute('aria-expanded', 'false');
	await header.tap();
	// First Round's own Strangers are listed without being on its sheet.
	await expect(choice(page, 'Fall Guy')).toBeVisible();
	await expect(choice(page, 'Late Caller')).toHaveCount(0);
	await page.getByRole('button', { name: 'Add a Stranger' }).tap();
	const dialog = page.getByRole('dialog', { name: 'All Strangers' });
	await dialog.getByRole('searchbox').fill('Late Caller');
	await dialog.getByRole('button', { name: /^Late Caller/ }).tap();
	await expect(dialog.getByRole('button', { name: /^Late Caller/ })).toHaveAttribute(
		'aria-pressed',
		'true'
	);
	await page.keyboard.press('Escape');
	await expect(dialog).toBeHidden();
	await expect(choice(page, 'Late Caller')).toHaveAttribute('aria-pressed', 'true');
	await expect(page.locator('li', { has: choice(page, 'Late Caller') })).toContainText(
		'Not on script'
	);
	await expect(page.locator('li', { has: choice(page, 'Fall Guy') })).not.toContainText(
		'Not on script'
	);
	await expect(page.getByTestId('count-traveller')).toHaveText('1');
	// A Stranger is one more player, leaving the other counts for 8 (Trevor, 2026-10-24;
	for (const [type, expected] of [
		['townsfolk', '/ 5'],
		['outsider', '/ 1'],
		['minion', '/ 1'],
		['demon', '/ 1']
	])
		await expect(page.getByTestId(`count-info-${type}`)).toContainText(expected);
	// Taken out, a Stranger not recommended leaves the list for its Add dialog again, while
	// a recommended one stays listed (Trevor, 2026-10-31).
	await choice(page, 'Late Caller').tap();
	await expect(choice(page, 'Late Caller')).toHaveCount(0);
	await choice(page, 'Fall Guy').tap();
	await choice(page, 'Fall Guy').tap();
	await expect(choice(page, 'Fall Guy')).toHaveAttribute('aria-pressed', 'false');
	await noSidewaysScroll(page);
});

// Trevor, 2026-10-18: Omens and Edicts on the Characters screen, closed at first; they join
// the game as rule characters, never the bag.
test('Omens and Edicts are added from their own closed sections, not to the bag', async ({
	page
}) => {
	await selectionFor(page, 8);
	for (const name of ['Omens', 'Edicts'])
		await expect(page.getByRole('button', { name, exact: true })).toHaveAttribute(
			'aria-expanded',
			'false'
		);
	await page.getByRole('button', { name: 'Add an Omen' }).tap();
	const dialog = page.getByRole('dialog', { name: 'All Omens' });
	await dialog.getByRole('searchbox').fill('Loose Headcount');
	await dialog.getByRole('button', { name: /^Loose Headcount/ }).tap();
	await page.keyboard.press('Escape');
	await expect(dialog).toBeHidden();
	// Its section opens to show it.
	await expect(page.getByRole('button', { name: 'Omens', exact: true })).toHaveAttribute(
		'aria-expanded',
		'true'
	);
	await expect(choice(page, 'Loose Headcount')).toHaveAttribute('aria-pressed', 'true');
	await expect(page.locator('li', { has: choice(page, 'Loose Headcount') })).toContainText(
		'Not on script'
	);
	// In play as a rule character, so the bag's counts don't change.
	for (const type of ['townsfolk', 'outsider', 'minion', 'demon', 'traveller'])
		await expect(page.getByTestId(`count-${type}`)).toHaveText('0');
	// A tap takes it out again, and it goes back to its Add dialog (Trevor, 2026-10-31).
	await choice(page, 'Loose Headcount').tap();
	await expect(choice(page, 'Loose Headcount')).toHaveCount(0);
	await page.getByRole('button', { name: 'Add an Omen' }).tap();
	await dialog.getByRole('searchbox').fill('Loose Headcount');
	await expect(dialog.getByRole('button', { name: /^Loose Headcount/ })).toHaveAttribute(
		'aria-pressed',
		'false'
	);
	await page.keyboard.press('Escape');
	await noSidewaysScroll(page);
});

// Trevor, 2026-10-18: stress tests need more players; character selection goes on to 40.
// Trevor, 2026-10-28: the count is character selection's only, not New game's as well.
test('character selection takes more than 20 players, and New game has no count', async ({
	page
}) => {
	await page.goto('/new-game');
	await pickScript(page, 'First Round');
	await expect(page.getByRole('button', { name: 'Create game' })).toBeVisible();
	await expect(page.getByTestId('player-count')).toHaveCount(0);

	await selectionFor(page, 20);
	// Beyond 15 the sheet's 15+ column applies.
	await expect(page.getByTestId('setup-table').locator('thead [data-current]')).toHaveText('15+');
	await setPlayers(page, 21);
	await expect(page.getByTestId('player-count')).toHaveText('21');
});

// Trevor, 2026-10-26: New game made seats for 40, Character selection lowered it to 10, and
// the board still had 40 seats. The empty extra seats go when the bag is built.
test('lowering the player count in character selection takes the extra seats away', async ({
	page
}) => {
	await selectionFor(page, 12);
	await openStep(page, 'Players');
	await page
		.getByTestId('setup-table')
		.getByRole('button', { name: '5 players', exact: true })
		.tap();
	await expect(page.getByTestId('player-count')).toHaveText('5');
	await select(page, 'Barkeep', 'Piano Player', 'Deputy', 'Apothecary', 'Outlaw');
	await buildBag(page);
	await expect(page).toHaveURL(/\/draw$/);
	await expect(page.getByRole('button', { name: /^Tile \d+$/ })).toHaveCount(5);
	await page.goto(new URL(page.url()).pathname.replace(/\/draw$/, ''));
	await expect(page.getByTestId('seat')).toHaveCount(5);
});

// Trevor, 2026-10-18: with every First Round character chosen for 20 players the bag
// holds 21 tiles (the Impostor shares a Citizen's); confirmed anyway, the last tile is drawn
// to a new seat rather than left in the bag.
test(
	'a bag with more tiles than seats draws the extra tiles to new seats',
	{ tag: '@rule-check' },
	async ({ page }) => {
		await selectionFor(page, 8);
		await setPlayers(page, 20);
		await expect(page.getByTestId('player-count')).toHaveText('20');
		const names = await page
			.locator('main [aria-pressed][data-character-id]')
			.evaluateAll((els) =>
				els
					.filter(
						(el) =>
							!el.closest('[data-type="traveller"], [data-type="fabled"], [data-type="loric"]')
					)
					.map((el) => el.getAttribute('aria-label') ?? '')
			);
		for (const name of names) await choice(page, name).tap();
		await buildBag(page);
		await page.getByRole('button', { name: 'Confirm' }).tap();
		await expect(page).toHaveURL(/\/draw$/);
		const tiles = page.getByRole('button', { name: /^Tile \d+$/ });
		await expect(tiles).toHaveCount(21);
		for (let n = 1; n <= 20; n++) {
			await page.getByRole('button', { name: `Tile ${n}`, exact: true }).tap();
			await page.getByRole('button', { name: 'Confirm' }).tap();
		}
		await page.getByRole('button', { name: 'Tile 21', exact: true }).tap();
		await page.getByRole('button', { name: 'Confirm' }).tap();
		await noSidewaysScroll(page);
	}
);

// Trevor, 2026-10-18: a button to list only the chosen characters, together with the search.
test('Show only selected lists just the chosen characters and still searches', async ({ page }) => {
	await selectionFor(page, 5);
	await select(page, 'Card Counter', 'Piano Player', 'Outlaw');
	const only = page.getByRole('button', { name: 'Show only selected' });
	await only.tap();
	await expect(only).toHaveAttribute('aria-pressed', 'true');
	await expect(choice(page, 'Barkeep')).toHaveCount(0);
	await expect(choice(page, 'Card Counter')).toBeVisible();
	const search = page.getByRole('searchbox', { name: 'Search characters' });
	await search.fill('pairs of NEIGHBOURS');
	await expect(choice(page, 'Card Counter')).toBeVisible();
	await expect(choice(page, 'Piano Player')).toHaveCount(0);
	await search.fill('');
	await only.tap();
	await expect(only).toHaveAttribute('aria-pressed', 'false');
	await expect(choice(page, 'Barkeep')).toBeVisible();
	await noSidewaysScroll(page);
});

test('Random label order mixes the bag tile labels, so colours are not always a rainbow', async ({
	page
}) => {
	await selectionFor(page, 5);
	await select(page, 'Barkeep', 'Piano Player', 'Deputy', 'Apothecary', 'Outlaw');
	await buildBag(page);
	await expect(page).toHaveURL(/\/draw$/);
	const bag = page.getByRole('list', { name: 'Bag' }).getByRole('button');
	const labels = async () =>
		(await bag.evaluateAll((els) => els.map((el) => el.getAttribute('aria-label')))).sort();
	const settings = page.getByTestId('bag-settings');
	const order = settings.getByRole('checkbox', { name: 'Random label order' });
	await (await pageAction(page, 'Bag draw')).tap();
	await settings.getByRole('combobox', { name: 'Bag tile labels' }).tap();
	await page.getByRole('option', { name: 'Colours' }).tap();
	await expect(order).not.toBeChecked();
	await page.keyboard.press('Escape');
	const rainbow = ['Tile Green', 'Tile Lime', 'Tile Orange', 'Tile Red', 'Tile Yellow'];
	expect(await labels()).toEqual(rainbow);

	// Colours come from the whole list, every tile still different, and they stay put.
	await (await pageAction(page, 'Bag draw')).tap();
	await settings.getByText('Random label order', { exact: true }).tap();
	await expect(order).toBeChecked();
	await page.keyboard.press('Escape');
	await expect.poll(labels).not.toEqual(rainbow);
	const mixed = await labels();
	expect(new Set(mixed).size).toBe(5);
	await page.reload();
	await expect.poll(labels).toEqual(mixed);

	// Numbers keep 1 to 5. Random already mixes everything, so the switch has nothing to do.
	await (await pageAction(page, 'Bag draw')).tap();
	await settings.getByRole('combobox', { name: 'Bag tile labels' }).tap();
	await page.getByRole('option', { name: 'Numbers' }).tap();
	await page.keyboard.press('Escape');
	await expect.poll(labels).toEqual(['Tile 1', 'Tile 2', 'Tile 3', 'Tile 4', 'Tile 5']);
	await (await pageAction(page, 'Bag draw')).tap();
	await settings.getByRole('combobox', { name: 'Bag tile labels' }).tap();
	await page.getByRole('option', { name: 'Random', exact: true }).tap();
	await expect(order).toBeDisabled();
});

test('bag tiles can show kanji numerals or Norse runes', async ({ page }, info) => {
	await selectionFor(page, 5);
	await select(page, 'Barkeep', 'Piano Player', 'Deputy', 'Apothecary', 'Outlaw');
	await buildBag(page);
	await expect(page).toHaveURL(/\/draw$/);
	const settings = page.getByTestId('bag-settings');
	const pick = async (option: string) => {
		await (await pageAction(page, 'Bag draw')).tap();
		await settings.getByRole('combobox', { name: 'Bag tile labels' }).tap();
		await page.getByRole('option', { name: option }).tap();
		await page.keyboard.press('Escape');
	};

	// Kanji numerals (Trevor, 2026-10-31): the tile shows the kanji and is named by it.
	await pick('Kanji numerals');
	await expect(page.getByRole('button', { name: 'Tile 一', exact: true })).toHaveText('一');
	await expect(page.getByRole('button', { name: 'Tile 五', exact: true })).toHaveText('五');
	await page.screenshot({ path: info.outputPath('kanji.png') });

	// Norse runes: the tile shows the rune and is named by the rune's name.
	await pick('Norse runes');
	await expect(page.getByRole('button', { name: 'Tile Fehu', exact: true })).toHaveText('ᚠ');
	await expect(page.getByRole('button', { name: 'Tile Raidho', exact: true })).toHaveText('ᚱ');
	await page.screenshot({ path: info.outputPath('runes.png') });
	await noSidewaysScroll(page);
});

test('bag tiles show numbers, letters, symbols, colours, emoji or a random mix, centred on the token', async ({
	page
}) => {
	await selectionFor(page, 5);
	await select(page, 'Barkeep', 'Piano Player', 'Deputy', 'Apothecary', 'Outlaw');
	await buildBag(page);
	await expect(page).toHaveURL(/\/draw$/);
	const tile = page.getByRole('button', { name: 'Tile 1', exact: true });
	await expect(tile).toHaveText('1');
	// The number's centre is the tile's centre.
	const [t, f] = await Promise.all([tile.boundingBox(), tile.locator('.face').boundingBox()]);
	expect(Math.abs(t!.x + t!.width / 2 - (f!.x + f!.width / 2))).toBeLessThan(2);
	expect(Math.abs(t!.y + t!.height / 2 - (f!.y + f!.height / 2))).toBeLessThan(2);

	// A dropdown, not a switch (Trevor, 2026-10-16).
	// One cog: Bag draw, with All settings inside (Trevor, 2026-10-24).
	await expect(page.getByRole('button', { name: 'Settings', exact: true })).toHaveCount(0);
	await (await pageAction(page, 'Bag draw')).tap();
	await page.getByTestId('bag-settings').getByRole('button', { name: 'All settings' }).tap();
	await page.getByRole('button', { name: 'Last Orders', exact: true }).tap();
	await page.getByRole('combobox', { name: 'Bag tile labels' }).tap();
	await page.getByRole('option', { name: 'Letters' }).tap();
	await page.keyboard.press('Escape');
	await expect(page.getByRole('button', { name: 'Tile A', exact: true })).toHaveText('A');
	await expect(page.getByRole('button', { name: 'Tile E', exact: true })).toHaveText('E');

	// The same setting from the draw itself (Trevor, 2026-10-17), which shows the choice made
	// in Settings. Symbols, colours, or Random mixing everything, named in words.
	await (await pageAction(page, 'Bag draw')).tap();
	const here = page.getByTestId('bag-settings');
	await expect(here.getByRole('combobox', { name: 'Bag tile labels' })).toContainText('Letters');
	await page.keyboard.press('Escape');
	async function choose(option: string) {
		await (await pageAction(page, 'Bag draw')).tap();
		await page.getByTestId('bag-settings').getByRole('combobox', { name: 'Bag tile labels' }).tap();
		await page.getByRole('option', { name: option }).tap();
		await page.keyboard.press('Escape');
	}
	const bag = page.getByRole('list', { name: 'Bag' }).getByRole('button');
	// Roman numerals (Trevor, 2026-10-19).
	await choose('Roman numerals');
	await expect(page.getByRole('button', { name: 'Tile IV', exact: true })).toHaveText('IV');
	// None: blank tiles (Trevor, 2026-10-22).
	await choose('None');
	await expect(page.getByRole('button', { name: 'Tile 1', exact: true })).toHaveText('');
	await choose('Symbols');
	await expect(page.getByRole('button', { name: 'Tile Star', exact: true })).toBeVisible();
	await expect(bag.first().locator('[data-kind="symbol"] svg')).toBeVisible();
	// The symbol sits in the middle of the token (Trevor, 2026-10-17).
	for (const button of await bag.all()) {
		const [b, g] = await Promise.all([button.boundingBox(), button.locator('svg').boundingBox()]);
		expect(Math.abs(b!.x + b!.width / 2 - (g!.x + g!.width / 2))).toBeLessThan(1);
		expect(Math.abs(b!.y + b!.height / 2 - (g!.y + g!.height / 2))).toBeLessThan(1);
	}
	await choose('Colours');
	// The colour fills the whole token (Trevor, 2026-10-17).
	const red = page.getByRole('button', { name: 'Tile Red', exact: true });
	await expect(red.locator('.face')).toHaveCSS('background-color', 'rgb(255, 0, 0)');
	const [whole, colour] = [await red.boundingBox(), await red.locator('.face').boundingBox()];
	expect(colour!.width).toBeGreaterThan(whole!.width * 0.7);
	await choose('Emoji');
	await expect(page.getByRole('button', { name: 'Tile Apple', exact: true })).toContainText('🍎');
	await choose('Random');
	const labels = await bag.evaluateAll((els) => els.map((el) => el.getAttribute('aria-label')));
	expect(new Set(labels).size).toBe(5);
	await page.reload();
	await expect
		.poll(() => bag.evaluateAll((els) => els.map((el) => el.getAttribute('aria-label'))))
		.toEqual(labels);
	await bag.first().tap();
	await expect(page.getByRole('dialog', { name: labels[0]! })).toBeVisible();
});

test('with Require a name, the token stays hidden until a name is given', async ({ page }) => {
	await selectionFor(page, 5);
	await select(page, 'Barkeep', 'Piano Player', 'Deputy', 'Apothecary', 'Outlaw');
	// One cog: Bag draw, with All settings inside (Trevor, 2026-10-24).
	await expect(page.getByRole('button', { name: 'Settings', exact: true })).toHaveCount(0);
	await openStep(page, 'Players');
	await page.getByRole('button', { name: 'Bag draw' }).tap();
	await page.getByTestId('bag-settings').getByRole('button', { name: 'All settings' }).tap();
	// Bag draw's own copy of the switch is still on the page while that dialog closes.
	const settings = page.getByRole('dialog', { name: 'Settings', exact: true });
	await settings.getByRole('button', { name: 'Last Orders', exact: true }).tap();
	await settings.getByText('Require a name before drawing', { exact: true }).tap();
	await page.keyboard.press('Escape');
	await buildBag(page);
	await page.getByRole('button', { name: 'Tile 1', exact: true }).tap();
	const reveal = page.getByTestId('reveal');
	// The names take the token's place (Trevor, 2026-12-04); with no room, only Other.
	await expect(reveal.getByTestId('reveal-names')).toBeVisible();
	await expect(reveal.getByTestId('reveal-name-choice')).toHaveCount(0);
	await expect(reveal.getByTestId('reveal-token')).toHaveCount(0);
	await expect(reveal.getByTestId('reveal-player')).toHaveText('Pick your name');
	const show = page.getByRole('button', { name: 'Reveal' });
	await expect(show).toBeDisabled();
	await reveal.getByRole('textbox', { name: 'Other name' }).fill('Ana');
	await expect(reveal.getByTestId('reveal-player').getByTestId('player-badge')).toHaveText('Ana');
	await show.tap();
	await expect(reveal.getByTestId('reveal-about')).not.toBeEmpty();
	await page.getByRole('button', { name: 'Confirm' }).tap();
	await expect(page.getByRole('button', { name: 'Tile 1, drawn' })).toBeDisabled();
});

test('with no room, the draw offers no names, even ones kept by earlier builds', async ({
	page
}) => {
	// Trevor, 2026-10-26: "all that should matter is what people names are connected to ppl
	// scanned into the room".
	await selectionFor(page, 5);
	await page.evaluate(() =>
		localStorage.setItem('grim-games:player-names:v1', JSON.stringify(['Ana', 'Alex']))
	);
	await select(page, 'Barkeep', 'Piano Player', 'Deputy', 'Apothecary', 'Outlaw');
	await buildBag(page);
	await page.getByRole('button', { name: 'Tile 1', exact: true }).tap();
	// Nothing to pick and no name needed: the token shows straight away.
	const reveal = page.getByTestId('reveal');
	await expect(reveal.getByTestId('reveal-token')).toBeVisible();
	await reveal.getByRole('button', { name: 'Change your name' }).tap();
	await expect(reveal.getByTestId('reveal-names')).toBeVisible();
	await expect(reveal.getByTestId('reveal-name-choice')).toHaveCount(0);
});

test("the player picks their name from the room's phones", async ({ page, browser }, testInfo) => {
	// Several pages to open, each slow on a busy runner.
	test.slow();
	// Trevor, 2026-10-19: on the draw, "select your name from a list"; 2026-10-26: only the
	// names of phones in the room.
	await selectionFor(page, 5);
	const setup = new URL(page.url()).pathname;
	await page.goto(setup.replace(/\/setup$/, '/room'));
	await expect(page.getByRole('status').filter({ hasText: 'Connected' })).toBeVisible();
	await expect(page.getByTestId('share-code')).toHaveText(/^\d{3} \d{3}$/);
	const code = (await page.getByTestId('share-code').textContent())!.replace(/\s/g, '');
	const phoneContext = await browser.newContext({ ...testInfo.project.use });
	const phone = await phoneContext.newPage();
	await phone.goto(`/join/${code}`);
	await openProfile(phone);
	await setPlayerName(phone, 'Alex');
	await page.goto(setup.replace(/\/setup$/, '/players'));
	// No seat yet, so a spectator (Trevor, 2026-11-03).
	await expect(page.getByRole('list', { name: 'Spectators' })).toContainText('Alex');

	await page.goto(setup);
	await select(page, 'Barkeep', 'Piano Player', 'Deputy', 'Apothecary', 'Outlaw');
	await buildBag(page);
	await page.getByRole('button', { name: 'Tile 1', exact: true }).tap();
	const reveal = page.getByTestId('reveal');
	// The room's names as seats to tap, in the token's place, before it shows (Trevor,
	// 2026-12-04); Reveal confirms the name.
	await expect.poll(() => names(reveal)).toEqual(['Alex']);
	await expect(reveal.getByTestId('reveal-token')).toHaveCount(0);
	const alex = reveal.getByRole('button', { name: 'Alex', exact: true });
	await alex.tap();
	await expect(alex).toHaveAttribute('aria-pressed', 'true');
	await expect(reveal.getByTestId('reveal-player').getByTestId('player-badge')).toHaveText('Alex');
	await page.getByRole('button', { name: 'Reveal' }).tap();
	await expect(reveal.getByTestId('reveal-token')).toBeVisible();
	await page.getByRole('button', { name: 'Confirm' }).tap();

	// Alex has a seat now, so the next player has no name to pick: the token shows.
	await page.getByRole('button', { name: 'Tile 2', exact: true }).tap();
	await expect(reveal.getByTestId('reveal-token')).toBeVisible();
	await expect(reveal.getByTestId('reveal-names')).toHaveCount(0);
	await phoneContext.close();
});

test('the draw starts with no name and offers the open seats and phones', async ({
	page,
	browser
}, testInfo) => {
	// Trevor, 2026-11-16: the draw "attempted to assign the earliest name when it shouldn't
	// have. Name should be blank", and the drop-down of names did not show.
	test.slow(); // A device joins the room: 18 s alone, over 30 s on a busy runner.
	await selectionFor(page, 5);
	const setup = new URL(page.url()).pathname;
	const board = setup.replace(/\/setup$/, '');
	await page.goto(`${board}/room`);
	await expect(page.getByRole('status').filter({ hasText: 'Connected' })).toBeVisible();
	const code = (await page.getByTestId('share-code').textContent())!.replace(/\s/g, '');
	await page.goto(board);
	await nameSeat(page, 1, 'Bea');
	await nameSeat(page, 2, 'Cal');
	const phoneContext = await browser.newContext({ ...testInfo.project.use });
	const phone = await phoneContext.newPage();
	await phone.goto(`/join/${code}`);
	await openProfile(phone);
	await setPlayerName(phone, 'Alex');
	await page.goto(`${board}/players`);
	await expect(page.getByRole('list', { name: 'Spectators' })).toContainText('Alex');

	await page.goto(setup);
	await select(page, 'Barkeep', 'Piano Player', 'Deputy', 'Apothecary', 'Outlaw');
	await buildBag(page);
	await page.getByRole('button', { name: 'Tile 1', exact: true }).tap();
	const reveal = page.getByTestId('reveal');
	await expect(reveal.getByTestId('reveal-player')).toHaveText('Pick your name');
	// Bea and Cal's seats have no phone here.
	await expect.poll(() => names(reveal)).toEqual(['Bea, No device', 'Cal, No device', 'Alex']);
	// Cal drew it, so the tile goes to Cal's seat.
	await reveal.getByRole('button', { name: 'Cal, No device' }).tap();
	await expect(reveal.getByTestId('reveal-player').getByTestId('player-badge')).toHaveText('Cal');
	await page.getByRole('button', { name: 'Reveal' }).tap();
	await page.getByRole('button', { name: 'Confirm' }).tap();

	await page.getByRole('button', { name: 'Tile 2', exact: true }).tap();
	await expect(reveal.getByTestId('reveal-player')).toHaveText('Pick your name');
	await expect.poll(() => names(reveal)).toEqual(['Bea, No device', 'Alex']);
	await phoneContext.close();
});

test('the names come before the token, marking shared names and phones with no name', async ({
	page,
	browser
}, testInfo) => {
	// Trevor, 2026-12-03: emphasise a player with no name, pick names instead of typing, show
	// the picture once picked, warn on identical names; 2026-12-04 (look G): no token until a
	// name is picked, and Reveal confirms it.
	test.slow(); // Four phones join the room.
	await selectionFor(page, 5);
	const setup = new URL(page.url()).pathname;
	const board = setup.replace(/\/setup$/, '');
	await page.goto(`${board}/room`);
	await expect(page.getByRole('status').filter({ hasText: 'Connected' })).toBeVisible();
	const code = (await page.getByTestId('share-code').textContent())!.replace(/\s/g, '');
	await page.goto(`${board}/players`);
	const spectators = page.getByRole('list', { name: 'Spectators' });
	const phones: Page[] = [];
	const join = async (name?: string, picture = false) => {
		const phone = await (await browser.newContext({ ...testInfo.project.use })).newPage();
		if (picture) {
			await phone.goto('/');
			await phone.evaluate(() => {
				const canvas = document.createElement('canvas');
				canvas.width = canvas.height = 64;
				const g = canvas.getContext('2d')!;
				g.fillStyle = 'teal';
				g.fillRect(0, 0, 64, 64);
				localStorage.setItem('grim-games:player-picture:v1', canvas.toDataURL('image/png'));
			});
		}
		await phone.goto(`/join/${code}`);
		if (name) {
			await openProfile(phone);
			await setPlayerName(phone, name);
			await expect(spectators).toContainText(name);
		}
		phones.push(phone);
	};
	await join('Maria', true);
	await join('John');
	await join('John');
	await join();

	await page.goto(setup);
	await select(page, 'Barkeep', 'Piano Player', 'Deputy', 'Apothecary', 'Outlaw');
	await buildBag(page);
	await page.getByRole('button', { name: 'Tile 1', exact: true }).tap();
	const reveal = page.getByTestId('reveal');
	await expect(reveal.getByTestId('reveal-token')).toHaveCount(0);
	await expect(reveal.getByTestId('reveal-player')).toHaveText('Pick your name');
	// The Storyteller sees the second John numbered (room-names.ts).
	await expect
		.poll(() => names(reveal))
		.toEqual([
			'Maria',
			'John, Another player has this name',
			'John 2, Another player has this name',
			'No name set on this device'
		]);
	await expect(reveal.getByRole('button', { name: 'No name set on this device' })).toBeDisabled();
	const warnings = reveal.getByTestId('reveal-name-warnings');
	await expect(warnings).toContainText('2 players are called John');
	await expect(warnings).toContainText('1 device has no name yet');
	await expect(page.getByRole('button', { name: 'Reveal' })).toBeEnabled();

	// Picked, the name and the phone's picture go in the top row; Reveal shows the token.
	await reveal.getByRole('button', { name: 'Maria', exact: true }).tap();
	const player = reveal.getByTestId('reveal-player');
	await expect(player.getByTestId('player-badge')).toHaveText('Maria');
	await expect(player.getByTestId('avatar-face')).toHaveAttribute('data-picture', 'true');
	await page.getByRole('button', { name: 'Reveal' }).tap();
	await expect(reveal.getByTestId('reveal-token')).toBeVisible();
	await expect(reveal.getByTestId('reveal-names')).toHaveCount(0);
	// The pencil goes back to the names, the pick kept, and hides the token again.
	await reveal.getByRole('button', { name: 'Change your name' }).tap();
	await expect(reveal.getByTestId('reveal-token')).toHaveCount(0);
	await expect(reveal.getByRole('button', { name: 'Maria', exact: true })).toHaveAttribute(
		'aria-pressed',
		'true'
	);
	await page.getByRole('button', { name: 'Reveal' }).tap();
	await page.getByRole('button', { name: 'Confirm' }).tap();
	await expect(page.getByRole('button', { name: 'Tile 1, drawn' })).toBeDisabled();
	for (const phone of phones) await phone.context().close();
});

test('a player whose phone sleeps stays in the names list', async ({ page, browser }, testInfo) => {
	// Bug report #3 (2026-10-27): a name left the list while the player's screen was off or the
	// app was in the background. A closed page drops its connection the same way.
	test.slow(); // Two phones join the room (about 18 s alone; a busy CI runner passed 30 s).
	await selectionFor(page, 5);
	const setup = new URL(page.url()).pathname;
	await page.goto(setup.replace(/\/setup$/, '/room'));
	await expect(page.getByRole('status').filter({ hasText: 'Connected' })).toBeVisible();
	const code = (await page.getByTestId('share-code').textContent())!.replace(/\s/g, '');
	await page.goto(setup.replace(/\/setup$/, '/players'));
	// Phones with no seat yet are spectators (Trevor, 2026-11-03).
	const players = page.getByRole('list', { name: 'Spectators' });
	// Each phone its own context, as a phone's key is kept in its storage.
	const join = async (name: string) => {
		const phone = await (await browser.newContext({ ...testInfo.project.use })).newPage();
		await phone.goto(`/join/${code}`);
		await openProfile(phone);
		await setPlayerName(phone, name);
		await expect(players).toContainText(name);
		return phone;
	};
	const alex = await join('Alex');
	await alex.context().close();
	// Ben joining after Alex left means the Storyteller has heard Alex is gone.
	const ben = await join('Ben');
	await expect(players).toContainText('Alex');

	await page.goto(setup);
	await select(page, 'Barkeep', 'Piano Player', 'Deputy', 'Apothecary', 'Outlaw');
	await buildBag(page);
	await page.getByRole('button', { name: 'Tile 1', exact: true }).tap();
	await expect.poll(() => names(page.getByTestId('reveal'))).toEqual(['Alex', 'Ben']);
	await ben.context().close();
});

test('type groups and the setup sheet close from their header and stay closed', async ({
	page
}) => {
	await selectionFor(page, 5);
	const townsfolk = page.getByRole('button', { name: 'Citizens', exact: true });
	await expect(townsfolk).toHaveAttribute('aria-expanded', 'true');
	await townsfolk.tap();
	await expect(townsfolk).toHaveAttribute('aria-expanded', 'false');
	await expect(choice(page, 'Card Counter')).toBeHidden();
	await openStep(page, 'Players');
	await page.getByRole('button', { name: 'Setup sheet', exact: true }).tap();
	await expect(page.getByTestId('setup-table')).toBeHidden();
	await page.reload();
	await openStep(page, 'Players');
	await expect(page.getByRole('button', { name: 'Setup sheet', exact: true })).toHaveAttribute(
		'aria-expanded',
		'false'
	);
	await openStep(page, 'Characters');
	await expect(page.getByRole('button', { name: 'Citizens', exact: true })).toHaveAttribute(
		'aria-expanded',
		'false'
	);
	await expect(choice(page, 'Outlaw')).toBeVisible();
});

test('a character picked by Random looks the same as one picked by hand', async ({ page }) => {
	await selectionFor(page, 5);
	await page.getByRole('button', { name: 'Random selection' }).tap();
	const picked = page.locator('.ring-row[data-chosen]');
	await expect(picked.first()).toBeVisible();
	const random = picked.first();
	const randomName = await random.locator('.main').getAttribute('data-character-id');
	// Pick one by hand: clear, then tap the same character.
	await page.getByRole('button', { name: 'Clear selection' }).tap();
	await page.getByRole('alertdialog').getByRole('button', { name: 'Confirm' }).tap();
	await page.locator(`[data-character-id="${randomName}"]`).tap();
	const manual = page.locator('.ring-row[data-chosen]').first();
	const ring = (l: typeof manual) =>
		l.evaluate((el) => {
			const after = getComputedStyle(el, '::after');
			return { ring: after.boxShadow, bg: getComputedStyle(el).backgroundColor };
		});
	// Move the pointer away so a hover can't differ either.
	await page.mouse.move(0, 0);
	const byHand = await ring(manual);
	await page.getByRole('button', { name: 'Random selection' }).tap();
	await page.mouse.move(0, 0);
	const byRandom = await ring(page.locator('.ring-row[data-chosen]').first());
	expect(byHand).toEqual(byRandom);
	expect(byHand.ring).not.toBe('none');
});

test('building a bag with errors asks the Storyteller to confirm them', async ({ page }) => {
	await selectionFor(page, 5);
	// No Beast, and one character short.
	await select(page, 'Barkeep', 'Piano Player', 'Deputy', 'Apothecary');
	await buildBag(page);
	const errors = page.getByTestId('build-errors');
	await expect(errors).toBeVisible();
	await expect(errors).toContainText('4 characters chosen for 5 players');
	await page.getByRole('button', { name: 'Cancel' }).tap();
	await expect(errors).toBeHidden();
	await expect(page).toHaveURL(/\/setup$/);
	await buildBag(page);
	await page.getByRole('button', { name: 'Confirm' }).tap();
	await expect(page).toHaveURL(/\/draw$/);
	await expect(page.getByRole('list', { name: 'Bag' }).getByRole('listitem')).toHaveCount(4);
});

test('the draw reveals tiles, keeps a held tile and lands on seats', async ({ page }) => {
	await selectionFor(page, 5);
	await select(page, 'Barkeep', 'Piano Player', 'Deputy', 'Apothecary', 'Outlaw');
	await buildBag(page);
	await expect(page).toHaveURL(/\/draw$/);
	await expect(page.getByRole('list', { name: 'Bag' }).getByRole('listitem')).toHaveCount(5);

	// Tile 1 to seat 1, with a name.
	await page.getByRole('button', { name: 'Tile 1', exact: true }).tap();
	const reveal = page.getByTestId('reveal');
	await expect(reveal).toBeVisible();
	await expect(reveal.getByTestId('reveal-about')).not.toBeEmpty();
	// The token never covers the type or the ability (Trevor, 2026-10-17).
	const token = (await reveal.getByRole('img').first().boundingBox())!;
	const caption = (await reveal.getByTestId('reveal-about').boundingBox())!;
	expect(token.y + token.height).toBeLessThanOrEqual(caption.y + 1);
	// The token says the name, so under it come only the type and the ability (Trevor, 2026-12-31).
	const name = (await reveal.getByRole('img').first().getAttribute('aria-label'))!.split(
		' token'
	)[0];
	// An ability may still name its own character, as the Outlaw's does.
	await expect(reveal.getByTestId('reveal-about').getByText(name, { exact: true })).toHaveCount(0);
	await expect(reveal.getByTestId('reveal-ability')).not.toBeEmpty();
	// A name given after the token showed: the pencil goes back to the names (Trevor, 2026-12-04).
	await reveal.getByRole('button', { name: 'Change your name' }).tap();
	await expect(reveal.getByTestId('reveal-token')).toHaveCount(0);
	await reveal.getByRole('textbox', { name: 'Other name' }).fill('Ana');
	await page.getByRole('button', { name: 'Reveal' }).tap();
	await page.getByRole('button', { name: 'Confirm' }).tap();
	await expect(page.getByRole('button', { name: 'Tile 1, drawn' })).toBeDisabled();

	// Once seen, closing the reveal finishes the draw: no "held" tile anyone could open again
	// (Trevor, 2026-10-22).
	await page.getByRole('button', { name: 'Tile 2', exact: true }).tap();
	await expect(reveal).toBeVisible();
	await page.keyboard.press('Escape');
	await expect(reveal).toBeHidden();
	await expect(page.getByRole('button', { name: 'Tile 2, drawn' })).toBeDisabled();
	await expect(page.getByText('Held')).toHaveCount(0);

	// The rest are drawn one by one; Enter in the name field reveals, it never confirms.
	for (let n = 3; n <= 5; n++) {
		await page.getByRole('button', { name: `Tile ${n}`, exact: true }).tap();
		await reveal.getByRole('button', { name: 'Change your name' }).tap();
		const name = reveal.getByRole('textbox', { name: 'Other name' });
		await expect(name).toHaveAttribute('enterkeyhint', 'done');
		await name.fill(`P${n}`);
		await name.press('Enter');
		await expect(reveal.getByTestId('reveal-token')).toBeVisible();
		await expect(reveal).toBeVisible();
		await page.getByRole('button', { name: 'Confirm' }).tap();
	}
	await expect(page.getByRole('button', { name: 'Add all' })).toHaveCount(0);
	await noSidewaysScroll(page);

	// The last step is the board's setup reminders tray, not a list in the draw.
	await page
		.getByRole('navigation', { name: 'Setup', exact: true })
		.getByRole('link', { name: 'Binder' })
		.tap();
	await expect(page).toHaveURL(/\/game\/[\w-]+(#setup-reminders)?$/);
	await expect(page.getByRole('button', { name: /^Seat 1: Ana, / })).toBeVisible();
	for (let n = 1; n <= 5; n++) {
		await expect(page.getByRole('button', { name: new RegExp(`^Seat ${n}: .+`) })).toBeVisible();
	}

	// Set up: the bag and the selection are gone from the board, and closed by address.
	await expect(page.getByRole('button', { name: 'Characters' })).toHaveCount(0);
	await expect(page.getByRole('button', { name: 'Bag draw' })).toHaveCount(0);
	const board = new URL(page.url()).pathname;
	await page.goto(`${board}/draw`);
	await expect(page).toHaveURL(new RegExp(`${board}$`));
});

test.describe('in a computer window', () => {
	test.use({ viewport: { width: 1440, height: 900 }, hasTouch: false, isMobile: false });

	test('controls sit beside the list, and the keyboard reaches search and the draw', async ({
		page
	}) => {
		await page.goto('/new-game');
		await chooseScript(page, 'First Round');
		await page.getByRole('button', { name: 'Create game' }).click();
		await expect(page).toHaveURL(/\/game\/[\w-]+\/setup$/);
		await page.getByRole('combobox', { name: 'Players', exact: true }).click();
		await page.getByRole('option', { name: '5', exact: true }).click();

		// The setup sheet is beside the characters; Build bag is in the bar at the bottom right.
		const sheet = await page.getByTestId('setup-table').boundingBox();
		const build = await page.getByRole('button', { name: 'Build bag' }).boundingBox();
		const list = await page.getByTestId('character-picker').boundingBox();
		expect(sheet!.x + sheet!.width).toBeLessThan(list!.x);
		expect(build!.x).toBeGreaterThan(list!.x + list!.width / 2);
		expect(build!.y + build!.height).toBeGreaterThan(900 - 2 * build!.height);
		expect(list!.y).toBeLessThan(sheet!.y + sheet!.height);
		await noSidewaysScroll(page);

		// "/" jumps to search; Esc clears it.
		const search = page.getByRole('searchbox', { name: 'Search characters' });
		await page.keyboard.press('/');
		await expect(search).toBeFocused();
		await page.keyboard.type('outlaw');
		await expect(choice(page, 'Card Counter')).toHaveCount(0);
		await page.keyboard.press('Escape');
		await expect(search).toHaveValue('');
		await expect(choice(page, 'Card Counter')).toBeVisible();

		for (const name of ['Barkeep', 'Piano Player', 'Deputy', 'Apothecary', 'Outlaw'])
			await choice(page, name).click();
		await page.getByRole('button', { name: 'Build bag' }).click();
		await expect(page).toHaveURL(/\/draw$/);
		await noSidewaysScroll(page);

		// Enter draws a tile; Enter again confirms it.
		await page.keyboard.press('Enter');
		const reveal = page.getByTestId('reveal');
		await expect(reveal).toBeVisible();
		await reveal.getByRole('button', { name: 'Change your name' }).click();
		await reveal.getByRole('textbox', { name: 'Other name' }).fill('Ana');
		// Enter in the name reveals again; Enter once more confirms.
		await page.keyboard.press('Enter');
		await expect(reveal.getByTestId('reveal-token')).toBeVisible();
		await page.keyboard.press('Enter');
		await expect(reveal).toBeHidden();
		// Enter takes a tile at random, so any one of them is now drawn.
		await expect(page.getByRole('button', { name: /^Tile \d, drawn$/ })).toHaveCount(1);
	});
});

// The Impostor has no token in the bag; one more
// Citizen goes in, and the Storyteller marks who is the Impostor once the tokens come back
// (Trevor, 2026-10-16).
test(
	'an Impostor game draws only Citizen tokens and offers Is The Impostor on the board',
	{ tag: '@rule-check' },
	async ({ page }) => {
		await selectionFor(page, 6);
		await select(
			page,
			'Barkeep',
			'Piano Player',
			'Deputy',
			'Card Counter',
			'Impostor',
			'Apothecary',
			'Outlaw'
		);
		await expect(page.getByTestId('warning-count')).toHaveText('0');
		await buildBag(page);
		await expect(page.getByRole('button', { name: /^Tile \d$/ })).toHaveCount(6);
		for (let n = 1; n <= 6; n++) {
			await page.getByRole('button', { name: `Tile ${n}`, exact: true }).tap();
			await expect(page.getByTestId('reveal')).not.toContainText('Impostor');
			await page.getByRole('button', { name: 'Confirm' }).tap();
		}
		await page
			.getByRole('navigation', { name: 'Setup', exact: true })
			.getByRole('link', { name: 'Binder' })
			.tap();
		await expect(page.getByText('Is The Impostor')).toBeVisible();
		// It comes first in the bank's setup reminders, before the Barkeep's, as too important to
		// miss (Trevor, 2026-10-27).
		const bank = page.getByRole('list', { name: 'Reminder bank' });
		await expect(bank.getByRole('button', { name: 'Wrong reminder' })).toHaveCount(1);
		await expect(bank.getByRole('listitem').first()).toContainText('Is The Impostor');
	}
);

// The Plague Rider's Citizen neighbours are poisoned from setup (Trevor, 2026-10-17): the board offers both tokens after the draw.
test(
	'a Plague Rider game offers its two Poisoned tokens on the board after the draw',
	{ tag: '@rule-check' },
	async ({ page }) => {
		await selectionFor(page, 5, 'Loose Talk');
		await select(page, 'Surveyor', 'Hypnotist', 'Auditor', 'Hexer', 'Plague Rider');
		await buildBag(page);
		for (let n = 1; n <= 5; n++) {
			await page.getByRole('button', { name: `Tile ${n}`, exact: true }).tap();
			await page.getByRole('button', { name: 'Confirm' }).tap();
		}
		await page
			.getByRole('navigation', { name: 'Setup', exact: true })
			.getByRole('link', { name: 'Binder' })
			.tap();
		await expect(
			page
				.getByRole('list', { name: 'Reminder bank' })
				.getByRole('button', { name: 'Poisoned reminder' })
		).toHaveCount(2);
	}
);

// Trevor, 2026-10-16: share the join code from setup, before the draw.
test("setup opens the players' join code and QR", async ({ page }) => {
	await selectionFor(page, 5);
	await page.getByRole('button', { name: 'Share' }).tap();
	const dialog = page.getByRole('dialog', { name: 'Share' });
	await expect(dialog.getByTestId('share-code')).toHaveText(/\d/);
	await expect(dialog.getByRole('img', { name: /QR/i })).toBeVisible();
});

// Factual script checks from the Ravenswood Studio review (Trevor, 2026-10-16): jinxed pairs
// in play, and a Bell Ringer whose Cattle Baron isn't on the script can't be fixed by a swap
//. Warnings only.
test(
	'the setup check lists jinxed pairs in play and says when a required character is off the script',
	{ tag: '@rule-check' },
	async ({ page }) => {
		await page.goto('/library');
		await openImport(page);
		const paste = page.getByRole('dialog', { name: 'Import', exact: true });
		await paste
			.getByLabel('Link or JSON')
			.fill(
				JSON.stringify([
					{ id: '_meta', name: 'Clash Check' },
					'bellringer',
					'cardcounter',
					'pianoplayer',
					'illusionist',
					'peepingtom',
					'outlaw'
				])
			);
		await paste.getByRole('button', { name: 'Confirm' }).tap();
		await expect(libraryItem(page, 'Clash Check')).toBeVisible();

		await page.goto('/new-game');
		await pickScript(page, 'Clash Check');
		await page.getByRole('button', { name: 'Create game' }).tap();
		await expect(page).toHaveURL(/\/game\/[\w-]+\/setup$/);
		await setPlayers(page, 5);
		await toBoard(page);
		await page.goto(`${new URL(page.url()).pathname}/setup`);

		const check = page.getByTestId('setup-check');
		await openStep(page, 'Characters');
		for (const name of ['Bell Ringer', 'Illusionist', 'Peeping Tom', 'Outlaw'])
			await page.getByRole('button', { name, exact: true }).tap();
		await expect(check).toContainText(/Illusionist\s*and\s*Peeping Tom/);
		// Each jinxed character shows its partner's icon where a star used to be (Trevor, 2026-10-19).
		const partners = (id: string) =>
			page.locator(`.ring-row:has([data-character-id="${id}"]) [data-testid="jinx-partners"]`);
		await expect(partners('illusionist').locator('[data-partner]')).toHaveAttribute(
			'data-partner',
			'peepingtom'
		);
		await expect(partners('illusionist')).toHaveAttribute('title', 'Clash with Peeping Tom');
		await expect(partners('peepingtom').locator('[data-partner]')).toHaveAttribute(
			'data-partner',
			'illusionist'
		);
		await expect(partners('bellringer').locator('[data-partner]')).toHaveCount(0);
		// No House Exceptions line: jinxes are enough (Trevor, 2026-10-17).
		await expect(check).not.toContainText('House Exceptions');
		await expect(check).toContainText(
			'Bell Ringer needs the Cattle Baron in play. It isn’t on the script.'
		);
		// The Warnings list says it once, without the swap advice it gives when the Cattle Baron is there.
		await expect(check.locator('.warn li').filter({ hasText: 'swap a Citizen' })).toHaveCount(0);
	}
);

// A script's own characters are checked before the game (M85, Trevor 2026-11-14: option A):
// Verification lists them, and each one's check shows what the app assumed, marked where it
// guessed from the ability. A change goes into this game's script; Checked is kept.
test(
	'checks and corrects a custom character before the game',
	{ tag: '@rule-check' },
	async ({ page }) => {
		await page.goto('/library');
		await openImport(page);
		const paste = page.getByRole('dialog', { name: 'Import', exact: true });
		await paste.getByLabel('Link or JSON').fill(
			JSON.stringify([
				{ id: '_meta', name: 'Custom Check' },
				{
					id: 'lampkeeper',
					name: 'Lampkeeper',
					team: 'townsfolk',
					ability: 'Each night*, choose a player: they are safe from the Beast tonight.',
					reminders: ['Lit'],
					otherNightReminder: 'The Lampkeeper chooses a player.'
				},
				'cardcounter',
				'pianoplayer',
				'peepingtom',
				'outlaw'
			])
		);
		await paste.getByRole('button', { name: 'Confirm' }).tap();
		await expect(libraryItem(page, 'Custom Check')).toBeVisible();

		await page.goto('/new-game');
		await pickScript(page, 'Custom Check');
		await page.getByRole('button', { name: 'Create game' }).tap();
		await toBoard(page);
		await page.goto(`${new URL(page.url()).pathname}/setup`);

		const check = page.getByTestId('setup-check');
		const unchecked = check.getByTestId('custom-unchecked');
		await expect(unchecked).toHaveCount(0);
		await openStep(page, 'Characters');
		await page.getByRole('button', { name: 'Lampkeeper', exact: true }).tap();
		await openStep(page, 'Players');
		await expect(unchecked).toContainText('Lampkeeper');
		const row = check.getByTestId('own-character-lampkeeper');
		await expect(row).toContainText('Not checked');

		await row.getByRole('button', { name: 'Check the Lampkeeper' }).tap();
		const sheet = page.getByTestId('own-check');
		await expect(sheet.getByTestId('own-check-first-night')).toContainText('None');
		const other = sheet.getByTestId('own-check-other-nights');
		await expect(other).toContainText('Guessed from its ability');
		await expect(sheet.getByTestId('own-check-reminders')).toContainText('Lit');
		await expect(sheet.getByTestId('own-check-placed-on')).toContainText('Any seat');

		// Its pencil opens the Character builder on the Night tab; Confirm changes this game's script.
		await other.getByRole('button', { name: 'Change Other nights' }).tap();
		const builder = page.getByTestId('character-builder-dialog');
		await expect(builder.getByRole('tab', { name: 'Night' })).toHaveAttribute(
			'aria-selected',
			'true'
		);
		await builder
			.getByTestId('night-place-other')
			.getByRole('button', { name: /^Henchmen/ })
			.tap();
		const stage = page.getByRole('dialog', { name: 'Henchmen' });
		await stage.getByRole('button', { name: 'Start of the stage' }).tap();
		await expect(stage).toBeHidden();
		await page
			.getByRole('dialog', { name: 'Edit character' })
			.getByRole('button', { name: 'Confirm' })
			.tap();
		await expect(builder).toBeHidden();
		await expect(other).toContainText('From its rules');

		await sheet.getByRole('button', { name: 'Checked' }).tap();
		await expect(sheet).toBeHidden();
		await expect(row).toContainText('Checked');
		await expect(row).not.toContainText('Not checked');
		await expect(unchecked).toHaveCount(0);

		// The check is kept on this device.
		await page.reload();
		await expect(page.getByTestId('own-character-lampkeeper')).toContainText('Checked');
	}
);

// Check sections showing None start closed, and open as soon as something appears (Trevor,
// 2026-10-18).
test('empty setup check sections are closed and open when something appears', async ({ page }) => {
	await selectionFor(page, 8);
	const check = page.getByTestId('setup-check');
	await openStep(page, 'Players');
	const jinxes = check.getByRole('button', { name: 'Clashes' });
	await expect(jinxes).toHaveAttribute('aria-expanded', 'false');
	const warnings = check.getByRole('button', { name: 'Warnings' });
	await expect(warnings).toHaveAttribute('aria-expanded', 'false');
	await openStep(page, 'Characters');
	await page.getByRole('button', { name: 'Outlaw', exact: true }).tap();
	await openStep(page, 'Players');
	await expect(warnings).toHaveAttribute('aria-expanded', 'true');
	await expect(check.locator('.warn li').first()).toBeVisible();
});

// The icon opens the character's page; the rest of the row still chooses it (Trevor,
// 2026-10-18).
test("tapping a character's icon opens its page without choosing it", async ({ page }) => {
	await selectionFor(page, 8);
	await page.getByRole('button', { name: 'About the Outlaw' }).tap();
	const dialog = page.getByRole('dialog', { name: 'Outlaw' });
	await expect(dialog).toBeVisible();
	await page.keyboard.press('Escape');
	await expect(dialog).toBeHidden();
	await expect(page.getByRole('button', { name: 'Outlaw', exact: true })).toHaveAttribute(
		'aria-pressed',
		'false'
	);
	await page.getByRole('button', { name: 'Outlaw', exact: true }).tap();
	await expect(page.getByRole('button', { name: 'Outlaw', exact: true })).toHaveAttribute(
		'aria-pressed',
		'true'
	);
});

test('the Bluffs step fills the Beast’s set from the good characters not in play', async ({
	page
}) => {
	// Trevor, 2026-12-22: "Steps". A Beast bluff is a good character not in play
	//.
	await selectionFor(page, 8);
	const tab = page.getByRole('tab', { name: /^Bluffs/ });
	await expect(tab).toHaveText('Bluffs 0/3');
	await select(page, 'Piano Player', 'Outlaw');
	// The main button names the step after this one until the bluffs are chosen.
	await expect(page.getByTestId('setup-next')).toHaveText('Bluffs');
	await page.getByTestId('setup-next').tap();
	await expect(tab).toHaveAttribute('aria-selected', 'true');
	await expect(page.getByTestId('setup-next')).toHaveText('Build bag');
	const demon = bluffSet(page, 0);
	await expect(demon.getByRole('heading')).toHaveText(/Bluffs for\s*Outlaw/);
	const picker = page.getByTestId('character-picker').filter({ visible: true });
	await expect(picker.getByRole('button', { name: 'Card Counter', exact: true })).toBeVisible();
	for (const name of ['Piano Player', 'Outlaw', 'Apothecary'])
		await expect(picker.getByRole('button', { name, exact: true })).toHaveCount(0);
	// Three places wait at the top, so choosing never pushes the list.
	const height = async () => (await demon.boundingBox())!.height;
	const before = await height();
	for (const name of ['Card Counter', 'Sheriff', 'Folk Hero']) {
		await choice(page, name).tap();
		await expect(demon).toContainText(name);
	}
	expect(await height()).toBeCloseTo(before, 0);
	await expect(tab).toHaveText('Bluffs 3/3');
	// A fourth is refused; one of the three can come out, from its place or the list.
	await choice(page, 'Deputy').tap();
	await expect(choice(page, 'Deputy')).toHaveAttribute('aria-pressed', 'false');
	await demon.getByRole('button', { name: 'Remove Sheriff' }).tap();
	await expect(choice(page, 'Sheriff')).toHaveAttribute('aria-pressed', 'false');
	await choice(page, 'Sheriff').tap();
	await noSidewaysScroll(page);
	// Each is tagged on the Characters step, and stays out of the bag. Chosen for the bag too, it
	// is flagged, not dropped (warn, don't lock).
	await openStep(page, 'Characters');
	await expect(page.getByTestId('bluff-tag').filter({ visible: true })).toHaveCount(3);
	await expect(choice(page, 'Sheriff')).toHaveAccessibleDescription('Beast bluff');
	await expect(choice(page, 'Sheriff')).toHaveAttribute('aria-pressed', 'false');
	await expect(page.getByTestId('setup-next')).toHaveText('Build bag');
	await choice(page, 'Sheriff').tap();
	await expect(choice(page, 'Sheriff')).toHaveAccessibleDescription('Beast bluff, in play');
	await expect(page.getByTestId('setup-check')).toContainText(
		/Sheriff\s*is a Beast bluff and in play/
	);
	await openStep(page, 'Bluffs');
	await expect(demon.locator('[data-in-play]')).toContainText('Sheriff');
	// The Draw screen has none.
	await buildBag(page);
	await page.getByRole('alertdialog').getByRole('button', { name: 'Confirm' }).tap();
	await expect(page.getByRole('heading', { name: 'Pick a tile', level: 1 })).toBeVisible();
	await expect(page.getByTestId('setup-bluffs')).toHaveCount(0);
});

test('the Pretender has their own bluff set, and more can be added, named and deleted', async ({
	page
}) => {
	// Trevor, 2026-11-03 and 2026-12-22 ("what about alternate bluff sets?"). The Pretender's "can
	// even be characters that are in play".
	await selectionFor(page, 8, 'Bad Blood');
	await select(page, 'Riverboat Captain', 'Pretender', 'Revenant');
	await openStep(page, 'Bluffs');
	const tab = page.getByRole('tab', { name: /^Bluffs/ });
	await expect(tab).toHaveText('Bluffs 0/6');
	await bluffSet(page, 1).tap();
	await expect(bluffSet(page, 1).getByRole('heading')).toHaveText(/Bluffs for\s*Pretender/);
	await expect(choice(page, 'Pretender')).toHaveCount(0);
	for (const name of ['Riverboat Captain, In play', 'Doctor', 'Turncoat'])
		await choice(page, name).tap();
	// In play is no warning in the Pretender's set.
	await expect(bluffSet(page, 1).locator('[data-in-play]')).toHaveCount(0);
	await expect(tab).toHaveText('Bluffs 3/6');

	await page.getByRole('button', { name: 'Add a set' }).tap();
	await expect(bluffSet(page, 2).getByRole('heading')).toHaveText('Set 3');
	await bluffSet(page, 2).getByRole('button', { name: 'Name or delete this set' }).tap();
	const dialog = page.getByRole('dialog', { name: 'Set name' });
	await dialog.getByRole('textbox', { name: 'Set name' }).fill('Backup');
	await dialog.getByRole('button', { name: 'Confirm' }).tap();
	await expect(bluffSet(page, 2).getByRole('heading')).toHaveText('Backup');
	await choice(page, 'Rodeo Clown').tap();
	await expect(bluffSet(page, 2)).toContainText('Rodeo Clown');
	await noSidewaysScroll(page);
	await bluffSet(page, 2).getByRole('button', { name: 'Name or delete this set' }).tap();
	await dialog.getByRole('button', { name: 'Delete the Backup bluffs' }).tap();
	await page.getByRole('alertdialog').getByRole('button', { name: 'Confirm' }).tap();
	await expect(bluffSet(page, 2)).toHaveCount(0);

	// Taking the Pretender out takes their set along.
	await openStep(page, 'Characters');
	await choice(page, 'Pretender').tap();
	await openStep(page, 'Bluffs');
	await expect(page.getByTestId('setup-bluff-set')).toHaveCount(1);
	await expect(tab).toHaveText('Bluffs 0/3');
});

test('In play lines up at the end of every bluff row’s band', async ({ page }) => {
	// Trevor, 2026-12-23: "In play placed weird": it sat midway between each name and the end.
	await selectionFor(page, 8);
	const inPlay = ['Card Counter', 'Private Eye', 'Barkeep', 'Bookkeeper'];
	await select(page, ...inPlay);
	await openStep(page, 'Bluffs');
	await page.getByRole('button', { name: 'Add a set' }).tap();
	const ends: number[] = [];
	for (const name of inPlay) {
		const row = choice(page, `${name}, In play`);
		await expect(row).toBeVisible();
		ends.push(
			await row.evaluate((el) => {
				const band = el.querySelector('.band')!;
				const rem = parseFloat(getComputedStyle(document.documentElement).fontSize);
				const note = band.querySelector('.note')!.getBoundingClientRect();
				return (band.getBoundingClientRect().right - note.right) / rem;
			})
		);
	}
	// Only the check's own place comes after it.
	for (const end of ends) {
		expect(end).toBeCloseTo(ends[0], 1);
		expect(end).toBeLessThan(3);
	}
});

test('Characters and Bluffs have the same buttons, each changing only its own list', async ({
	page
}) => {
	// Trevor, 2026-12-26: "Random in build the bag should only randomize that portion", and
	// "Characters and bluffs should have identical button controls".
	await selectionFor(page, 8, 'Bad Blood');
	await select(page, 'Pretender');
	await page.getByRole('button', { name: 'Lock Pretender' }).tap();
	const tab = page.getByRole('tab', { name: /^Bluffs/ });
	const random = page.getByRole('button', { name: 'Random selection' });
	const onlySelected = page.getByRole('button', { name: 'Show only selected' });
	const clear = page.getByRole('button', { name: 'Clear selection' });
	const inBag = () =>
		page
			.locator('.ring-row[data-chosen] .main')
			.evaluateAll((rows) => rows.map((r) => r.getAttribute('data-character-id')).sort());
	const held = (set: number) =>
		bluffSet(page, set)
			.locator('button[data-character-id]')
			.evaluateAll((places) => places.map((p) => p.getAttribute('data-character-id')));

	// The characters' Random leaves the bluffs alone.
	await random.tap();
	await expect(tab).toHaveText('Bluffs 0/6');
	const characters = await inBag();

	// The bluffs' Random fills the open set alone.
	await openStep(page, 'Bluffs');
	await expect(clear).toBeDisabled();
	await random.tap();
	await expect(tab).toHaveText('Bluffs 3/6');
	await expect(bluffSet(page, 0).locator('[data-in-play]')).toHaveCount(0);
	const [kept] = await held(0);

	// A locked bluff holds against Random, taps and Clear, as a locked character does.
	// The Characters step's list stays on the page, hidden, so only what shows.
	const main = page.locator(`.main[data-character-id="${kept}"]:visible`);
	const lock = page.locator('.ring-row:visible', { has: main }).getByTestId('lock-character');
	await lock.tap();
	await expect(lock).toHaveAttribute('aria-pressed', 'true');
	for (let i = 0; i < 3; i++) {
		await random.tap();
		await expect(bluffSet(page, 0).locator(`[data-character-id="${kept}"]`)).toHaveCount(1);
		await expect(tab).toHaveText('Bluffs 3/6');
	}
	await main.tap();
	await expect(page.getByText('Unlock this character to remove it.')).toBeVisible();
	await clear.tap();
	const confirm = page.getByRole('alertdialog', { name: 'Clear the selection?' });
	await expect(confirm).toContainText('This removes 2 characters. Locked characters will stay.');
	await confirm.getByRole('button', { name: 'Confirm' }).tap();
	await expect(tab).toHaveText('Bluffs 1/6');
	await expect(clear).toBeDisabled();

	// Show only selected keeps to the open set.
	await onlySelected.tap();
	await expect(page.locator('.ring-row:visible')).toHaveCount(1);
	await onlySelected.tap();

	// The Pretender's set: never their own token.
	await bluffSet(page, 1).tap();
	await random.tap();
	await expect(bluffSet(page, 1).locator('button[data-character-id]')).toHaveCount(3);
	await expect(bluffSet(page, 1).locator('[data-character-id="pretender"].place')).toHaveCount(0);

	// The characters are as they were, and another Random leaves every bluff where it was,
	// never putting a Beast bluff in the bag.
	await openStep(page, 'Characters');
	expect(await inBag()).toEqual(characters);
	await openStep(page, 'Bluffs');
	// The Pretender's set is still the open one.
	const lunatics = await held(1);
	expect(lunatics).toHaveLength(3);
	await openStep(page, 'Characters');
	for (let i = 0; i < 3; i++) {
		await random.tap();
		await expect(page.getByTestId('setup-check')).not.toContainText('is a Beast bluff');
	}
	await openStep(page, 'Bluffs');
	expect(await held(1)).toEqual(lunatics);
	await bluffSet(page, 0).tap();
	expect(await held(0)).toEqual([kept]);
	await noSidewaysScroll(page);
});

test(
	'the Bluffs step says why nobody is shown any, and the main button skips it',
	{ tag: '@rule-check' },
	async ({ page }) => {
		// Beast Info needs 7 or more players.
		await selectionFor(page, 6);
		await select(page, 'Outlaw');
		await expect(page.getByTestId('setup-next')).toHaveText('Build bag');
		await openStep(page, 'Bluffs');
		await expect(page.getByTestId('bluffs-none')).toHaveText('None under 7 players');
		await expect(page.getByRole('button', { name: 'Random selection' })).toBeDisabled();
		await setPlayers(page, 7);
		await expect(page.getByTestId('setup-next')).toHaveText('Bluffs');
		await openStep(page, 'Bluffs');
		await expect(page.getByTestId('bluffs-none')).toHaveCount(0);
	}
);

test('Show only selected leaves the bluffs to their own step', async ({ page }) => {
	// Trevor, 2026-10-29.
	await selectionFor(page, 8);
	await openStep(page, 'Bluffs');
	await choice(page, 'Sheriff').tap();
	await openStep(page, 'Characters');
	await expect(choice(page, 'Sheriff')).toHaveCount(1);
	await page.getByRole('button', { name: 'Show only selected' }).tap();
	await expect(choice(page, 'Sheriff')).toHaveCount(0);
	await expect(choice(page, 'Barkeep')).toHaveCount(0);
});

test('the keyboard focus ring on a character token is round, around the token', async ({
	page
}) => {
	// Trevor (2026-10-23): it was a square around the token's button.
	await selectionFor(page, 5);
	const info = page.getByRole('button', { name: 'About the Card Counter' });
	await info.tap();
	// The character's page downloads the first time one opens; Escape closes it once it shows.
	await expect(page.getByRole('dialog', { name: 'Card Counter' })).toBeVisible();
	await page.keyboard.press('Escape');
	await expect(info).toBeFocused();
	// The token is the script's ring (Trevor, 2026-10-28): the button is the round ring itself.
	const ring = await info.evaluate((el) => {
		const style = getComputedStyle(el);
		return { outline: style.outlineStyle, radius: style.borderRadius };
	});
	expect(ring).toEqual({ outline: 'solid', radius: '50%' });
});

// Trevor, 2026-10-19: the bag's cog and Share sit on the Draw heading's line, at the right.
test('Draw keeps its buttons on the heading line', async ({ page }) => {
	await selectionFor(page, 5);
	await select(page, 'Barkeep', 'Piano Player', 'Deputy', 'Apothecary', 'Outlaw');
	await buildBag(page);
	const heading = page.getByRole('heading', { name: 'Pick a tile', level: 1 });
	await expect(heading).toBeVisible();
	const title = (await heading.boundingBox())!;
	const buttons = page.locator('main header').getByRole('button');
	await expect(buttons.first()).toBeVisible();
	for (const button of await buttons.all()) {
		const box = (await button.boundingBox())!;
		const middle = box.y + box.height / 2;
		expect(middle).toBeGreaterThan(title.y);
		expect(middle).toBeLessThan(title.y + title.height);
		// The hamburger comes before the title (no app header); Deal, Lock and ⋯ after it.
		if ((await button.getAttribute('aria-label')) === 'Menu') expect(box.x).toBeLessThan(title.x);
		else expect(box.x).toBeGreaterThan(title.x);
	}
	await noSidewaysScroll(page);
});

// Teensyville scripts are for 5 or 6 players:
// larger counts are greyed out on New game and setup but stay pickable (Trevor, 2026-10-19).
test('a Teensyville script greys out player counts above 6 but still allows them', async ({
	page
}) => {
	await page.goto('/library');
	await openImport(page);
	const paste = page.getByRole('dialog', { name: 'Import', exact: true });
	await paste
		.getByLabel('Link or JSON')
		.fill(
			JSON.stringify([
				{ id: '_meta', name: 'Tiny Town' },
				...['barkeep', 'cardcounter', 'pianoplayer', 'deputy', 'sheriff', 'saloonowner'],
				...['impostor', 'folkhero', 'apothecary', 'peepingtom', 'outlaw', 'plaguerider']
			])
		);
	await paste.getByRole('button', { name: 'Confirm' }).tap();
	await expect(libraryItem(page, 'Tiny Town')).toBeVisible();

	await page.goto('/new-game');
	await pickScript(page, 'Tiny Town');
	await page.getByRole('button', { name: 'Create game' }).tap();
	await expect(page).toHaveURL(/\/game\/[\w-]+\/setup$/);
	const table = page.getByTestId('setup-table');
	await expect(table.locator('thead th[data-too-many]')).toHaveCount(9);
	await expect(table.locator('thead th[scope="col"]').nth(1)).not.toHaveAttribute('data-too-many');
	// A script made for 6 starts at 6, not the usual 8 (Trevor, 2026-10-28).
	await expect(page.getByTestId('player-count')).toHaveText('6');
	await toBoard(page);
	await expect(page.getByTestId('seat')).toHaveCount(6);
	await page.goto(`${new URL(page.url()).pathname}/setup`);
	await expect(table.locator('thead th[data-too-many]')).toHaveCount(9);
	await setPlayers(page, 7);
	await expect(page.getByTestId('player-count')).toHaveText('7');
	await openStep(page, 'Players');
	await expect(page.getByText('This script is made for at most 6 players.')).toBeVisible();
	await expect(page.getByTestId('setup-check')).toContainText('Teensyville');
});

// Trevor, 2026-10-19: the locked pass-the-phone draw. A Storyteller PIN keeps players from
// leaving the draw, the token shows only while held, and a reload stays locked.
async function lockDraw(page: Page, pin = '2468') {
	await page.getByTestId('draw-lock').tap();
	const dialog = page.getByRole('dialog', { name: 'Lock the draw' });
	await dialog.getByLabel('PIN', { exact: true }).fill(pin);
	await dialog.getByLabel('PIN again').fill(pin);
	await expect(page.getByTestId('draw-lock')).toHaveAttribute('aria-pressed', 'true');
}

async function lockedDraw(page: Page) {
	await selectionFor(page, 5);
	await select(page, 'Barkeep', 'Piano Player', 'Deputy', 'Apothecary', 'Outlaw');
	await buildBag(page);
	await expect(page.getByRole('heading', { name: 'Pick a tile', level: 1 })).toBeVisible();
	await lockDraw(page);
}

// Trevor (2026-10-25, Pixel): the keyboard's action key did nothing, and the keyboard hid
// Confirm. Typed with the keyboard alone: the 4th digit moves on, the 8th locks.
test('the PIN sheet is typed with the keyboard alone and stays above it', async ({ page }) => {
	await selectionFor(page, 5);
	await select(page, 'Barkeep', 'Piano Player', 'Deputy', 'Apothecary', 'Outlaw');
	await buildBag(page);
	await page.getByTestId('draw-lock').tap();
	const dialog = page.getByRole('dialog', { name: 'Lock the draw' });
	const first = dialog.getByLabel('PIN', { exact: true });
	await expect(first).toHaveAttribute('enterkeyhint', 'next');
	await takenFocus(dialog);
	await first.focus();
	await page.keyboard.type('1357');
	await expect(dialog.getByLabel('PIN again')).toBeFocused();
	await expect(dialog.getByLabel('PIN again')).toHaveAttribute('enterkeyhint', 'done');
	// A keyboard over the lower 45% of the screen: the sheet and its Confirm sit above it.
	const height = page.viewportSize()!.height;
	await page.evaluate(
		(inset) => document.documentElement.style.setProperty('--keyboard-inset', `${inset}px`),
		Math.round(height * 0.45)
	);
	const confirm = await dialog.getByRole('button', { name: 'Confirm' }).boundingBox();
	expect(confirm!.y + confirm!.height).toBeLessThanOrEqual(height * 0.55 + 1);
	// The last digit of PIN again locks, with no Enter (Trevor, 2026-11-02: "like a phone").
	await page.keyboard.type('1357');
	await expect(page.getByTestId('draw-lock')).toHaveAttribute('aria-pressed', 'true');
	// Unlocking: the 4th digit checks the PIN on its own too.
	await page.getByTestId('draw-lock').tap();
	const pin = page.getByRole('dialog', { name: 'Enter the Storyteller PIN' });
	await expect(pin.getByLabel('PIN', { exact: true })).toHaveAttribute('enterkeyhint', 'done');
	await takenFocus(pin);
	await pin.getByLabel('PIN', { exact: true }).focus();
	await page.keyboard.type('1357');
	await expect(page.getByTestId('draw-lock')).toHaveAttribute('aria-pressed', 'false');
});

// Trevor (2026-10-20, Pixel): the page's end was cut off under the Draw page's bottom bar.
test("the page's end clears the bottom bar on the setup steps", async ({ page }) => {
	await selectionFor(page, 5);
	await select(page, 'Barkeep', 'Piano Player', 'Deputy', 'Apothecary', 'Outlaw');
	await buildBag(page);
	await expect(page.getByRole('heading', { name: 'Pick a tile', level: 1 })).toBeVisible();
	await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
	const end = await page.locator('.app-body').boundingBox();
	const bar = await page.locator('.setup-nav').boundingBox();
	expect(end && bar && end.y + end.height).toBeLessThanOrEqual(bar!.y + 1);
});

// Trevor (2026-10-25, Pixel): a back swipe on the locked draw previewed Characters, which
// shows who is in the bag. The locked draw keeps an entry of its own on top, so Back (and the
// swipe's preview) lands on the draw again and asks for the PIN.
test('Back on a locked draw stays on the draw and asks for the PIN', async ({ page }) => {
	await lockedDraw(page);
	const draw = page.url();
	await page.goBack();
	expect(page.url()).toBe(draw);
	const pin = page.getByRole('dialog', { name: 'Enter the Storyteller PIN' });
	await expect(pin).toBeVisible();
	await expect(page.getByTestId('draw-lock')).toHaveAttribute('aria-pressed', 'true');
	// Back again while asking still stays.
	await pin.getByRole('button', { name: 'Cancel' }).tap();
	await page.goBack();
	expect(page.url()).toBe(draw);
	await expect(pin).toBeVisible();
	// The right PIN unlocks and stays on the draw.
	await pin.getByLabel('PIN', { exact: true }).fill('2468');
	await expect(page.getByTestId('draw-lock')).toHaveAttribute('aria-pressed', 'false');
	expect(page.url()).toBe(draw);
});

// Trevor (2026-10-25, Pixel): the back swipe's preview showed the Lock the draw sheet with the
// PIN still typed in. The swipe shows the screen as it was when the draw's entry went on, so
// that entry goes on only once the sheet has gone, and the PIN is blank as it closes.
test('the locked draw goes into history only after the PIN sheet has gone', async ({ page }) => {
	await page.addInitScript(() => {
		const seen: { dialog: boolean; digits: string }[] = [];
		(window as unknown as { pushes: typeof seen }).pushes = seen;
		const push = history.pushState.bind(history);
		history.pushState = (...args: Parameters<History['pushState']>) => {
			const fields = [
				...document.querySelectorAll<HTMLInputElement>('[data-testid="pin-dialog"] input')
			];
			seen.push({
				dialog: !!document.querySelector('[data-scope="dialog"][data-part="content"]'),
				digits: fields.map((f) => f.value).join('')
			});
			push(...args);
		};
	});
	await selectionFor(page, 5);
	await select(page, 'Barkeep', 'Piano Player', 'Deputy', 'Apothecary', 'Outlaw');
	await buildBag(page);
	await expect(page.getByRole('heading', { name: 'Pick a tile', level: 1 })).toBeVisible();
	// Cancelled, Lock the draw leaves no entry of its own behind.
	await page.getByTestId('draw-lock').tap();
	await page
		.getByRole('dialog', { name: 'Lock the draw' })
		.getByRole('button', { name: 'Cancel' })
		.tap();
	await expect
		.poll(() => page.evaluate(() => JSON.stringify(history.state).includes('drawLocked')))
		.toBe(false);
	const before = await page.evaluate(
		() => (window as unknown as { pushes: unknown[] }).pushes.length
	);
	await page.getByTestId('draw-lock').tap();
	const dialog = page.getByRole('dialog', { name: 'Lock the draw' });
	await dialog.getByLabel('PIN', { exact: true }).fill('2468');
	await dialog.getByLabel('PIN again').fill('2468');
	await expect(page.getByTestId('draw-lock')).toHaveAttribute('aria-pressed', 'true');
	await expect
		.poll(() => page.evaluate(() => (window as unknown as { pushes: unknown[] }).pushes.length))
		.toBeGreaterThan(before);
	const pushes = await page.evaluate(
		(from) =>
			(window as unknown as { pushes: { dialog: boolean; digits: string }[] }).pushes.slice(from),
		before
	);
	for (const push of pushes) expect(push).toEqual({ dialog: false, digits: '' });
});

// Trevor (2026-10-26, playtest): one PIN per game. Set on the first lock, it stays after
// unlocking, so locking again is one tap; Forgot PIN removes it, and the next lock sets one.
test('the game keeps its PIN: locking again needs no new one', async ({ page }) => {
	await lockedDraw(page);
	const lock = page.getByTestId('draw-lock');
	const pin = page.getByRole('dialog', { name: 'Enter the Storyteller PIN' });
	await lock.tap();
	await pin.getByLabel('PIN', { exact: true }).fill('2468');
	await expect(lock).toHaveAttribute('aria-pressed', 'false');
	// One tap locks again, with no Lock the draw sheet.
	await lock.tap();
	await expect(lock).toHaveAttribute('aria-pressed', 'true');
	await expect(page.getByRole('dialog', { name: 'Lock the draw' })).toHaveCount(0);
	// The same PIN unlocks it.
	await lock.tap();
	await pin.getByLabel('PIN', { exact: true }).fill('2468');
	await expect(lock).toHaveAttribute('aria-pressed', 'false');
});

test('a locked draw asks for the PIN to unlock and shows tokens only while held', async ({
	page
}) => {
	await lockedDraw(page);
	await expect(page.getByRole('button', { name: 'Bag draw' })).toHaveCount(0);
	// Locked: the script's name in place of "Draw", and no Characters or Grimoire.
	const title = page.getByRole('heading', { level: 1 });
	await expect(title).toHaveText('First Round');
	await expect(page.locator('.setup-nav')).toHaveCount(0);
	// No menu to leave by while the phone is passed round.
	await expect(menuButton(page)).toHaveCount(0);
	await expect(page.getByRole('navigation', { name: 'Menu', exact: true })).toHaveCount(0);

	// Hold to see character is off by default, locked or not (Trevor, 2026-10-20).
	await page.getByRole('button', { name: /^Tile 1/ }).tap();
	const reveal = page.getByRole('dialog', { name: /^Tile/ });
	await expect(reveal.getByTestId('reveal-hold')).toHaveCount(0);
	await expect(reveal.getByTestId('reveal-about')).not.toBeEmpty();
	// No long-press buzz on the shown token or its text either (Trevor, 2026-10-25).
	for (const id of ['reveal-token', 'reveal-about']) {
		const buzzless = await reveal.getByTestId(id).evaluate((el) => {
			const touch = new TouchEvent('touchstart', { cancelable: true, bubbles: true });
			el.dispatchEvent(touch);
			return touch.defaultPrevented;
		});
		expect(buzzless).toBe(true);
	}
	await reveal.getByRole('button', { name: 'Confirm' }).tap();

	// A reload is still locked.
	await page.reload();
	await expect(page.getByTestId('draw-lock')).toHaveAttribute('aria-pressed', 'true');

	// Unlocking asks for the PIN; a wrong one keeps the draw locked.
	await page.getByTestId('draw-lock').tap();
	const pin = page.getByRole('dialog', { name: 'Enter the Storyteller PIN' });
	await pin.getByLabel('PIN', { exact: true }).fill('1111');
	await expect(pin.getByTestId('pin-message')).toHaveText('Wrong PIN.');
	await expect(page.getByTestId('draw-lock')).toHaveAttribute('aria-pressed', 'true');
	await pin.getByLabel('PIN', { exact: true }).fill('2468');
	await expect(title).toHaveText('Pick a tile');
	await page.locator('.setup-nav').getByRole('link', { name: 'Characters' }).tap();
	// Unlocked, tiles still in the bag ask the usual question.
	await page
		.getByRole('alertdialog', { name: 'Leave the draw?' })
		.getByRole('button', { name: 'Confirm' })
		.tap();
	await expect(page.getByRole('heading', { name: 'Build the bag', level: 1 })).toBeVisible();
	// Unlocked, the menu button is back, as on every step of setup (Trevor, 2026-12-24).
	await expect(menuButton(page)).toBeVisible();
	await noSidewaysScroll(page);
});

test('three wrong PINs make entry wait', async ({ page }) => {
	await lockedDraw(page);
	await page.getByTestId('draw-lock').tap();
	const pin = page.getByRole('dialog', { name: 'Enter the Storyteller PIN' });
	for (let n = 0; n < 3; n++) {
		await pin.getByLabel('PIN', { exact: true }).fill('0000');
		await expect(pin.getByLabel('PIN', { exact: true })).toHaveValue('');
	}
	await expect(pin.getByTestId('pin-message')).toHaveText(/^Try again in (30|29) seconds\.$/);
	await pin.getByLabel('PIN', { exact: true }).fill('2468');
	await expect(pin.getByRole('button', { name: 'Confirm' })).toBeDisabled();
	// Forgot PIN sits behind ⋯, so Cancel and Confirm share one line (Trevor, 2026-10-25).
	const cancel = await pin.getByRole('button', { name: 'Cancel' }).boundingBox();
	const confirm = await pin.getByRole('button', { name: 'Confirm' }).boundingBox();
	expect(Math.abs(cancel!.y - confirm!.y)).toBeLessThan(2);
	// Forgot PIN counts down where everyone can see it, and can be stopped.
	await pin.getByRole('button', { name: 'PIN options' }).tap();
	await page.getByRole('menuitem', { name: 'Forgot PIN' }).tap();
	await expect(pin.getByTestId('pin-message')).toHaveText(/^Unlocking in (60|59) seconds\.$/);
	await pin.getByRole('button', { name: 'PIN options' }).tap();
	await page.getByRole('menuitem', { name: 'Keep locked' }).tap();
	await expect(pin.getByTestId('pin-message')).toHaveText(/^Try again in/);
});

test(
	'locked characters stay in play through Random and are remembered',
	{ tag: '@rule-check' },
	async ({ page }) => {
		await selectionFor(page, 9);
		const choice = (id: string) => page.locator(`.main[data-character-id="${id}"]`);
		const row = (id: string) => page.locator('.ring-row', { has: choice(id) });
		const lock = (id: string) => row(id).getByTestId('lock-character');
		// Unselected: the lock is in place, unlocked (tapping it chooses the character too).
		await expect(lock('railroadtycoon')).toHaveAttribute('aria-pressed', 'false');
		for (const id of ['railroadtycoon', 'impostor']) {
			await choice(id).tap();
			await lock(id).tap();
			await expect(lock(id)).toHaveAttribute('aria-pressed', 'true');
		}
		for (let i = 0; i < 5; i++) {
			await page.getByRole('button', { name: 'Random selection' }).tap();
			for (const id of ['railroadtycoon', 'impostor']) {
				await expect(row(id)).toHaveAttribute('data-chosen', '');
				await expect(lock(id)).toHaveAttribute('aria-pressed', 'true');
			}
		}
		await page.reload();
		await expect(lock('impostor')).toHaveAttribute('aria-pressed', 'true');
		// A lock holds against taps and Clear too (Trevor, 2026-10-22); unlocking lets it go.
		await choice('railroadtycoon').tap();
		await expect(choice('railroadtycoon')).toHaveAttribute('aria-pressed', 'true');
		await expect(page.getByText('Unlock this character to remove it.')).toBeVisible();
		await page.getByRole('button', { name: 'Clear selection' }).tap();
		await page.getByRole('alertdialog').getByRole('button', { name: 'Confirm' }).tap();
		for (const id of ['railroadtycoon', 'impostor'])
			await expect(row(id)).toHaveAttribute('data-chosen', '');
		await expect(page.getByTestId('count-townsfolk')).toHaveText('0');
		await lock('railroadtycoon').tap();
		await expect(lock('railroadtycoon')).toHaveAttribute('aria-pressed', 'false');
		await choice('railroadtycoon').tap();
		await expect(choice('railroadtycoon')).toHaveAttribute('aria-pressed', 'false');
	}
);

for (const width of [undefined, 1400]) {
	test(`the counts stay above the characters, each type's heading pinned under them${width ? ' on a computer window' : ''}`, async ({
		page
	}) => {
		// Trevor (2026-10-22): a computer window works as phones do.
		if (width) await page.setViewportSize({ width, height: 900 });
		await selectionFor(page, 8);
		const band = page.getByTestId('selection-band');
		const heading = page.locator('.collapsible > .head', { hasText: 'Citizens' });
		// Scroll the heading's group past the band's bottom edge.
		await heading.evaluate((h) => window.scrollBy(0, h.getBoundingClientRect().top + 200));
		await page.evaluate(() => new Promise(requestAnimationFrame));
		const [b, h] = await Promise.all([band.boundingBox(), heading.boundingBox()]);
		// The band is in view, and the heading sits just under it.
		expect(b!.y).toBeGreaterThanOrEqual(0);
		expect(h!.y).toBeGreaterThanOrEqual(b!.y + b!.height - 2);
		expect(h!.y).toBeLessThan(b!.y + b!.height + 20);
		// The band is at least as wide as the type bands passing under it, so their ends never
		// show beside it (Trevor, 2026-11-03).
		expect(b!.x).toBeLessThanOrEqual(h!.x + 0.5);
		expect(b!.x + b!.width).toBeGreaterThanOrEqual(h!.x + h!.width - 0.5);
		// Search and its tools sit over the characters, not in the side column.
		const search = await page.getByRole('searchbox').boundingBox();
		const list = await page.locator('.main[data-character-id="outlaw"]').boundingBox();
		expect(search!.x + search!.width).toBeGreaterThan(list!.x);
	});
}

test('the board stays locked while the draw is, until the Storyteller PIN', async ({ page }) => {
	// Trevor (2026-10-19): with the phone passed round, opening the game's grimoire (by its
	// address, or a reload there) shows a lock screen, never the board.
	await lockedDraw(page);
	const draw = page.url();
	await page.goto(draw.replace(/\/draw$/, ''));
	const locked = page.getByTestId('board-locked');
	await expect(locked).toContainText('The binder is locked');
	await expect(page.getByTestId('seat')).toHaveCount(0);

	// Back to the draw is always there; the PIN opens the board.
	await expect(locked.getByRole('link', { name: 'Back to the draw' })).toBeVisible();
	await locked.getByRole('button', { name: 'Unlock the draw' }).tap();
	const pin = page.getByRole('dialog', { name: 'Enter the Storyteller PIN' });
	await pin.getByLabel('PIN', { exact: true }).fill('2468');
	await expect(locked).toHaveCount(0);
	await expect(page.getByTestId('seat')).toHaveCount(5);
});

// Trevor, 2026-10-19: the setup check folds into one Verification section, and a chosen
// character whose token stays out of the bag (the Impostor) is tagged by its check.
test('Verification folds the setup check away, and the Impostor is tagged not in bag', async ({
	page
}) => {
	await selectionFor(page, 7);
	const check = page.getByTestId('setup-check');
	await openStep(page, 'Players');
	const verification = check.getByRole('button', { name: 'Verification' });
	await expect(check.getByRole('button', { name: 'Warnings' })).toBeVisible();
	await verification.tap();
	await expect(check.getByRole('button', { name: 'Warnings' })).toBeHidden();
	await verification.tap();
	await expect(check.getByRole('button', { name: 'Clashes' })).toBeVisible();

	const row = (id: string) =>
		page.locator('.ring-row', { has: page.locator(`.main[data-character-id="${id}"]`) });
	await openStep(page, 'Characters');
	await page.locator('.main[data-character-id="impostor"]').tap();
	await page.locator('.main[data-character-id="pianoplayer"]').tap();
	await expect(row('impostor').getByTestId('not-in-bag')).toHaveText('Not in bag');
	await expect(row('pianoplayer').getByTestId('not-in-bag')).toHaveCount(0);
	// Every part has its count, and Verification's is their total (Trevor, 2026-10-20).
	const parts = ['warning-count', 'shown-instead-count', 'setup-change-count', 'jinx-count'];
	let sum = 0;
	for (const id of parts) sum += Number(await check.getByTestId(id).textContent());
	await expect(check.getByTestId('verification-count')).toHaveText(String(sum));
	await page.locator('.main[data-character-id="impostor"]').tap();
	await expect(row('impostor').getByTestId('not-in-bag')).toHaveCount(0);
});

test('Hold to see character, a Bag draw setting, shows the token only while held', async ({
	page
}) => {
	await selectionFor(page, 5);
	await select(page, 'Barkeep', 'Piano Player', 'Deputy', 'Apothecary', 'Outlaw');
	await buildBag(page);
	// Character selection has its own Bag draw button: wait for the draw's ⋯ before opening it.
	await expect(page).toHaveURL(/\/draw$/);
	await (await pageAction(page, 'Bag draw')).tap();
	await page.getByTestId('bag-settings').getByText('Hold to see character', { exact: true }).tap();
	await page.keyboard.press('Escape');

	await page.getByRole('button', { name: /^Tile 1/ }).tap();
	const reveal = page.getByRole('dialog', { name: /^Tile/ });
	const hold = reveal.getByTestId('reveal-hold');
	await expect(reveal.getByTestId('reveal-about')).toBeEmpty();
	// No long-press buzz half a second in (Trevor, 2026-10-25): the touch's default is cancelled.
	const buzzless = await hold.evaluate((el) => {
		const touch = new TouchEvent('touchstart', { cancelable: true, bubbles: true });
		el.dispatchEvent(touch);
		return touch.defaultPrevented;
	});
	expect(buzzless).toBe(true);
	// Closed before the character was seen, the tile stays held for that seat.
	await page.keyboard.press('Escape');
	await page.getByRole('button', { name: 'Tile 1, held by Seat 1' }).tap();
	await expect(reveal.getByRole('button', { name: 'Confirm' })).toBeDisabled();
	// The icon is fetched and decoded while the token is still hidden, so the first hold shows
	// it at once rather than a blank token for a moment (Trevor, 2026-11-01).
	await expect(hold).toHaveAttribute('data-preloaded', '');
	// The token keeps its place when the character's row fills in under it (Trevor, 2026-11-02).
	const before = (await hold.boundingBox())!;
	const drawnAtOnce = await hold.evaluate(async (el) => {
		el.dispatchEvent(
			new PointerEvent('pointerdown', { pointerId: 1, isPrimary: true, bubbles: true })
		);
		await new Promise(requestAnimationFrame);
		const img = el.querySelector('img');
		return !!img && img.complete && img.naturalWidth > 0;
	});
	expect(drawnAtOnce).toBe(true);
	await expect(reveal.getByTestId('reveal-about')).not.toBeEmpty();
	const held = (await hold.boundingBox())!;
	expect(Math.abs(held.y + held.height / 2 - (before.y + before.height / 2))).toBeLessThan(1);
	await hold.dispatchEvent('pointerup', { pointerId: 1, isPrimary: true });
	await expect(reveal.getByTestId('reveal-about')).toBeEmpty();
	await expect(reveal.getByRole('button', { name: 'Confirm' })).toBeEnabled();
	// Seen, closing it finishes the draw (Trevor, 2026-10-22: no "held" once seen).
	await page.keyboard.press('Escape');
	await expect(page.getByRole('button', { name: 'Tile 1, drawn' })).toBeDisabled();
});

test("Slot machine reveal, a Bag draw setting, spins the token before it stops on the player's", async ({
	page
}) => {
	// The spin is an animation.
	await withMotion(page);
	// Trevor (2026-10-22): a Bag draw setting, off by default.
	await selectionFor(page, 5);
	await select(page, 'Barkeep', 'Piano Player', 'Deputy', 'Apothecary', 'Outlaw');
	await buildBag(page);
	// Character selection has its own Bag draw button: wait for the draw's ⋯ before opening it.
	await expect(page).toHaveURL(/\/draw$/);
	await (await pageAction(page, 'Bag draw')).tap();
	const setting = page
		.getByTestId('bag-settings')
		.getByText('Slot machine reveal', { exact: true });
	await setting.tap();
	await page.keyboard.press('Escape');

	await page.getByRole('button', { name: 'Tile 1', exact: true }).tap();
	const reveal = page.getByTestId('reveal');
	const token = reveal.getByTestId('reveal-token');
	// Spinning: the name and Confirm wait for the reel to stop.
	await expect(token).toHaveAttribute('data-spinning', '');
	await expect(reveal.getByTestId('reveal-about')).toBeEmpty();
	await expect(page.getByRole('button', { name: 'Confirm' })).toBeDisabled();
	// Closed while it spins, the character wasn't seen: the tile stays held for that seat.
	await page.keyboard.press('Escape');
	await page.getByRole('button', { name: 'Tile 1, held by Seat 1' }).tap();
	await expect(token).not.toHaveAttribute('data-spinning');
	await expect(reveal.getByTestId('reveal-about')).not.toBeEmpty();
	await expect(page.getByRole('button', { name: 'Confirm' })).toBeEnabled();
});

test('selecting a character moves nothing, and its lock picks it when not yet chosen', async ({
	page
}) => {
	// Trevor (2026-10-20): selecting moved the ability text down; the lock did nothing until chosen.
	await selectionFor(page, 8);
	const main = (id: string) => page.locator(`.main[data-character-id="${id}"]`);
	const row = (id: string) => page.locator('.ring-row', { has: main(id) });
	for (const id of ['barkeep', 'impostor', 'outlaw']) {
		// Measured within the row: the page above may grow as the selection changes.
		const place = () =>
			row(id).evaluate((r) => {
				const a = r.querySelector('.ring-ability')!.getBoundingClientRect();
				const box = r.getBoundingClientRect();
				return { top: a.top - box.top, height: a.height, width: a.width, row: box.height };
			});
		const before = await place();
		await main(id).tap();
		await expect(main(id)).toHaveAttribute('aria-pressed', 'true');
		expect(await place()).toEqual(before);
	}
	const lock = row('railroadtycoon').getByTestId('lock-character');
	await expect(main('railroadtycoon')).toHaveAttribute('aria-pressed', 'false');
	await lock.tap();
	await expect(main('railroadtycoon')).toHaveAttribute('aria-pressed', 'true');
	await expect(lock).toHaveAttribute('aria-pressed', 'true');
});

// Trevor, backlog L25: a custom script can leave out how its own characters go in the bag
// (Blood on Hope's Peak's Ultimate Imposter thinks it is another character, like the
// Impostor). The ⋯ on Characters sets it for the game.
test('Bag draw sets how a custom script’s own character goes in the bag', async ({ page }) => {
	await page.addInitScript(() => {
		localStorage.setItem(
			'grim-games:scripts:quick-play',
			JSON.stringify({
				schemaVersion: 1,
				scriptId: 'quick-play',
				name: 'Imposter Test',
				json: [
					{ id: '_meta', name: 'Imposter Test' },
					'barkeep',
					'pianoplayer',
					'deputy',
					'cardcounter',
					{
						id: 'imposter',
						name: 'Imposter',
						team: 'outsider',
						ability: 'You think you are a different character, but you are not.',
						setup: true,
						remindersGlobal: ['Is Imposter']
					},
					'apothecary',
					'outlaw'
				],
				source: { kind: 'paste' },
				addedAt: 1,
				lastUsedAt: 1,
				revision: 1
			})
		);
	});
	await selectionFor(page, 6, 'Imposter Test');
	await select(page, 'Barkeep', 'Piano Player', 'Deputy', 'Imposter', 'Apothecary', 'Outlaw');
	const check = page.getByTestId('setup-check');
	await expect(check).not.toContainText(/Imposter\s*: \+1 Citizen in the bag/);

	// In the Bag draw sheet, not a ⋯ on the title row (Trevor, 2026-10-26).
	await expect(page.getByRole('button', { name: 'Script characters in the bag' })).toHaveCount(0);
	await openStep(page, 'Players');
	await page.getByRole('button', { name: 'Bag draw' }).tap();
	await page
		.getByTestId('bag-settings')
		.getByRole('button', { name: 'Script characters in the bag' })
		.tap();
	const dialog = page.getByRole('dialog', { name: 'Script characters in the bag' });
	const role = dialog.getByRole('combobox', { name: 'Imposter' });
	await expect(role).toHaveText('Dealt as itself');
	await noSidewaysScroll(page);
	await role.tap();
	await page.getByRole('option', { name: 'Thinks they are another character' }).tap();
	await expect(role).toHaveText('Thinks they are another character');
	await page.keyboard.press('Escape');
	await expect(dialog).toBeHidden();
	// Now it is handled like the Impostor: one more Citizen in the bag instead of its own token.
	await expect(check).toContainText(/Imposter\s*: \+1 Citizen in the bag/);
});

test('tiles side by side are the same height, their lock buttons too', async ({ page }) => {
	await selectionFor(page, 8);
	// Side by side on the tablet; on a phone the column is one tile wide, so nothing to match.
	const rows = await page.locator('.ring-row').evaluateAll((els) =>
		els.map((el) => {
			const box = el.getBoundingClientRect();
			const end = el.querySelector('.end')?.getBoundingClientRect();
			// The tile's content edge: the buttons sit inside its padding.
			const inner = box.bottom - parseFloat(getComputedStyle(el).paddingBottom);
			return { top: Math.round(box.top), bottom: box.bottom, inner, endBottom: end?.bottom };
		})
	);
	const byTop = Map.groupBy(rows, (r) => r.top);
	for (const line of byTop.values()) {
		const bottoms = line.map((r) => r.bottom);
		expect(Math.max(...bottoms) - Math.min(...bottoms)).toBeLessThan(1);
		// The lock buttons grow to the tile's bottom (Trevor, 2026-10-29).
		for (const r of line)
			if (r.endBottom !== undefined) expect(r.inner - r.endBottom).toBeLessThan(1);
	}
	expect(
		[...byTop.values()].some((line) => line.length > 1) || test.info().project.name === 'phone'
	).toBe(true);
});

// Trevor, 2026-10-31: past 15 players the extra players are Strangers
//, so the section opens by itself, and a script
// listing none still offers every Stranger (the wiki never limits them to the script). Random fills them too.
test(
	'past 15 players the Strangers open, and a script without any still offers them',
	{ tag: '@rule-check' },
	async ({ page }) => {
		await selectionFor(page, 15);
		const header = page.getByRole('button', { name: 'Strangers', exact: true });
		await expect(header).toHaveAttribute('aria-expanded', 'false');
		await setPlayers(page, 16);
		await expect(header).toHaveAttribute('aria-expanded', 'true');
		await expect(choice(page, 'Fall Guy')).toBeVisible();
		await expect(choice(page, 'Late Caller')).toHaveCount(0);

		await page.goto('/library');
		await openImport(page);
		const paste = page.getByRole('dialog', { name: 'Import', exact: true });
		await paste
			.getByLabel('Link or JSON')
			.fill(
				JSON.stringify([
					{ id: '_meta', name: 'No Strangers' },
					...['barkeep', 'bookkeeper', 'privateeye', 'cardcounter', 'pianoplayer', 'cardreader'],
					...[
						'coroner',
						'deputy',
						'telegraphoperator',
						'newlywed',
						'gunfighter',
						'sheriff',
						'saloonowner'
					],
					...['hiredhand', 'loner', 'folkhero', 'apothecary', 'peepingtom', 'righthand', 'outlaw']
				])
			);
		await paste.getByRole('button', { name: 'Confirm' }).tap();
		await expect(libraryItem(page, 'No Strangers')).toBeVisible();
		await selectionFor(page, 16, 'No Strangers');
		await expect(header).toHaveAttribute('aria-expanded', 'true');
		await expect(page.locator('li', { has: choice(page, 'Late Caller') })).toContainText(
			'Not on script'
		);
		await page.getByRole('button', { name: 'Random selection', exact: true }).tap();
		await expect(page.getByTestId('count-traveller')).toHaveText('1');
		await expect(
			page.locator('[data-testid="setup-counts"] [data-type="traveller"]')
		).toHaveAttribute('data-ok', '');
	}
);

// Trevor (2026-12-17): "we need to better delineate when multiples can be in play, and how to
// remove them, we have a plus, but no minus". He picked − and + on the band.
test('a character that may repeat shows its count between − and +, and a tap takes every copy out', async ({
	page
}) => {
	await addGameFiles(page, 'werewolf');
	await page.goto('/new-game');
	await chooseGame(page, 'Werewolf');
	await chooseCollection(page, 'Werewolf');
	await chooseScript(page, 'Classic Werewolf');
	await page.getByRole('button', { name: 'Create game' }).tap();
	await expect(page).toHaveURL(/\/game\/[\w-]+\/setup$/);
	await openStep(page, 'Characters');
	const add = page.getByRole('button', { name: 'Add another Villager', exact: true });
	const remove = page.getByRole('button', { name: 'Remove one Villager', exact: true });
	const villager = page.locator('.ring-row').filter({ has: add });
	const card = villager.locator('button.ring-main');
	const count = villager.getByTestId('copies');
	// Before it is chosen the count shows, so which characters may repeat is plain.
	await expect(count).toHaveText('0');
	await expect(remove).toBeDisabled();
	// The Seer may not repeat: no count, no − or +.
	const seer = page.locator('.ring-row').filter({
		has: page.getByRole('button', { name: 'Seer', exact: true })
	});
	await expect(seer.getByTestId('copies')).toHaveCount(0);
	await expect(seer.getByTestId('add-copy')).toHaveCount(0);

	// + chooses it, then adds copies; − takes one away.
	await add.tap();
	await expect(card).toHaveAttribute('aria-pressed', 'true');
	await add.tap();
	await add.tap();
	await expect(count).toHaveText('3');
	await expect(card).toHaveAccessibleName('Villager, 3 copies');
	await remove.tap();
	await expect(count).toHaveText('2');
	await expect(card).toHaveAttribute('aria-pressed', 'true');

	// A tap on the card takes it out, every copy with it; another chooses one.
	await card.tap();
	await expect(count).toHaveText('0');
	await expect(card).toHaveAttribute('aria-pressed', 'false');
	await expect(remove).toBeDisabled();
	await card.tap();
	await expect(count).toHaveText('1');
	await remove.tap();
	await expect(count).toHaveText('0');
	await expect(card).toHaveAttribute('aria-pressed', 'false');
});

test('building the bag opens on Players, and each step says how much of it is done', async ({
	page
}) => {
	// Trevor, 2026-12-22: "Steps"; a computer window has the players beside the rest.
	await page.goto('/new-game');
	await pickScript(page, 'First Round');
	await page.getByRole('button', { name: 'Create game' }).tap();
	const tabs = page.getByRole('tablist', { name: 'Setup steps' }).getByRole('tab');
	await expect(tabs).toHaveText(['Players 8', 'Characters 0/8', 'Bluffs 0/3']);
	await expect(tabs.nth(0)).toHaveAttribute('aria-selected', 'true');
	await expect(page.getByRole('combobox', { name: 'Players', exact: true })).toBeVisible();
	await page.getByTestId('setup-next').tap();
	await expect(tabs.nth(1)).toHaveAttribute('aria-selected', 'true');
	await expect(page.getByTestId('setup-table')).toBeHidden();
	await select(page, 'Outlaw', 'Card Counter');
	await expect(tabs.nth(1)).toHaveText('Characters 2/8');
	await noSidewaysScroll(page);
	// Coming back to a bag being chosen opens on its characters.
	await page.reload();
	await expect(tabs.nth(1)).toHaveAttribute('aria-selected', 'true');
	await page.setViewportSize({ width: 1400, height: 900 });
	await expect(tabs).toHaveText(['Characters 2/8', 'Bluffs 0/3']);
	await expect(page.getByTestId('setup-table')).toBeVisible();
});
