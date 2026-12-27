import { expect, test, type Page } from '@playwright/test';
import pieThief from '../src/lib/core/testing/games/pie-thief.game.json' with { type: 'json' };
import { addPlayers, chooseGame } from './new-game.ts';
import { addGameFiles } from './game-files.ts';
import { hostRoom, phoneJoins, vote } from './table-rooms.ts';

/**
 * The Pie Vote Snatcher on one phone passed round (Trevor, 2026-12-18): New game only picks the game,
 * its own screen sets it up; each player sees their role and die, makes their choice, then
 * learns who was awake with them; the table votes and the phone says who won.
 */
const GAME_KEY = 'grim-games:wildheart-pie-thief-game:v1';

const { game: parts, id, name, version } = pieThief;
/** The file a game keeps from its start. */
const RULES = { ...parts, id, name, version };

async function turn(page: Page, name: string) {
	await expect(page.getByTestId('wildheart-pie-thief')).toContainText(
		new RegExp(`Pass the device to\\s*${name}`)
	);
	await page.getByTestId('show-turn').tap();
}

test.beforeEach(({ page }) => addGameFiles(page, 'pie-thief'));

test('New game picks The Pie Vote Snatcher, and its own screen sets it up and deals', async ({
	page
}) => {
	await page.goto('/new');
	await chooseGame(page, 'The Pie Vote Snatcher');
	await page.getByRole('button', { name: 'Create game' }).tap();
	await expect(page).toHaveURL(/\/one-night\/wildheart-pie-thief$/);
	await addPlayers(page, ['Alex', 'Bea', 'Cal', 'Dee', 'Eli']);
	await expect(page.getByTestId('followers')).toHaveText('The Pie Vote Snatcher gains 1 Helper.');
	// The Patsy needs six players.
	await expect(page.getByRole('checkbox', { name: /Patsy/, includeHidden: true })).toBeDisabled();
	await page.getByRole('button', { name: 'Deal the cards' }).tap();
	await expect(page.getByTestId('wildheart-pie-thief')).toHaveAttribute('data-phase', 'night');
});

test('a lone Farmhand peeks at the Pie Vote Snatcher, who the table finds', async ({ page }) => {
	await page.goto('/');
	await page.evaluate(
		([key, rules]) => {
			localStorage.setItem(
				key,
				JSON.stringify({
					format: 2,
					game: 'wildheart-pie-thief',
					rules,
					players: ['Alex', 'Bea', 'Cal', 'Dee', 'Eli'],
					roles: ['votesnatcher', 'farmhand', 'farmhand', 'farmhand', 'farmhand'],
					dice: [[3], [3], [5], [2], [4]],
					choices: [{}, {}, {}, {}, {}],
					phase: 'night',
					done: [false, false, false, false, false]
				})
			);
		},
		[GAME_KEY, RULES] as const
	);
	await page.goto('/one-night/wildheart-pie-thief');

	await turn(page, 'Alex');
	await expect(page.getByTestId('role-card')).toHaveAttribute('data-role', 'votesnatcher');
	await page.getByTestId('turn-done').tap();
	for (const name of ['Bea', 'Cal']) {
		await turn(page, name);
		await page.getByTestId('turn-done').tap();
	}
	await turn(page, 'Dee');
	await page.getByTestId('table-seat-0').tap();
	await page.getByTestId('turn-done').tap();
	await turn(page, 'Eli');
	await page.getByRole('button', { name: 'Done, start the second round' }).tap();

	await turn(page, 'Alex');
	await expect(page.getByTestId('learned')).toContainText('Your Helper: Bea.');
	await page.getByTestId('turn-done').tap();
	await turn(page, 'Bea');
	await expect(page.getByTestId('learned')).toContainText('Alex took the pie.');
	await expect(page.getByTestId('learned')).toContainText('You are now a Helper.');
	await page.getByTestId('turn-done').tap();
	await turn(page, 'Cal');
	await page.getByTestId('turn-done').tap();
	await turn(page, 'Dee');
	await expect(page.getByTestId('learned')).toContainText('Alex’s die shows 3.');
	await page.getByTestId('turn-done').tap();
	await turn(page, 'Eli');
	await page.getByRole('button', { name: 'Done, start the day' }).tap();

	await page.getByTestId('table-seat-0').tap();
	await page.getByTestId('vote-done').tap();
	await expect(page.getByTestId('sides')).toHaveText('The Farmhands win.');
	const rows = page.getByTestId('every-card').locator('tbody tr');
	await expect(rows.nth(1)).toContainText('Helper');
	await expect(rows.nth(3).getByTestId('winner')).toBeVisible();
	await expect(rows.nth(1).getByTestId('winner')).toHaveCount(0);
});

test('each player plays on their own device: the hours chosen at once, then everyone votes', async ({
	page,
	browser
}, testInfo) => {
	test.setTimeout(90_000);
	const code = await hostRoom(page, 'The Pie Vote Snatcher', 'one-night/wildheart-pie-thief');
	const phones = [page];
	for (const name of ['Bea', 'Cal', 'Dee'])
		phones.push(await phoneJoins(browser, testInfo, 'one-night/wildheart-pie-thief', code, name));
	await expect(page.getByTestId('followers')).toHaveText('The Pie Vote Snatcher gains no Helpers.');
	await expect(page.getByText('At 4 players everyone rolls two dice.')).toBeVisible();
	await page.getByRole('button', { name: 'Start', exact: true }).tap();

	// Each sees their own role and two dice; a Farmhand picks the hour they wake at.
	for (const phone of phones) {
		await expect(phone.getByTestId('wildheart-pie-thief')).toHaveAttribute('data-phase', 'night');
		await expect(phone.getByTestId('dice').locator('strong')).toHaveCount(2);
		const hours = phone.getByRole('radiogroup');
		if (await hours.isVisible()) await hours.getByText('o’clock').first().tap();
		await phone.getByTestId('turn-done').tap();
	}
	for (const phone of phones) {
		await expect(phone.getByTestId('wildheart-pie-thief')).toHaveAttribute('data-phase', 'learn');
		await expect(phone.getByTestId('learned')).toContainText('o’clock');
		await phone.getByTestId('turn-done').tap();
	}

	await vote(phones[0], 'one-night/wildheart-pie-thief', 'Bea');
	await vote(phones[1], 'one-night/wildheart-pie-thief', 'Alex');
	await vote(phones[2], 'one-night/wildheart-pie-thief', 'Bea');
	await vote(phones[3], 'one-night/wildheart-pie-thief', 'Bea');
	for (const phone of phones) {
		await expect(phone.getByTestId('wildheart-pie-thief')).toHaveAttribute('data-phase', 'done');
		await expect(phone.getByTestId('most-voted')).toHaveText('Most votes: Bea.');
		await expect(phone.getByTestId('every-card').locator('tbody tr')).toHaveCount(4);
	}
});
