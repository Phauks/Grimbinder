import { expect, test, type Page } from '@playwright/test';
import { chooseGame } from './new-game.ts';

/**
 * Cheese Thief on one phone passed round (Trevor, 2026-12-18): New game only picks the game,
 * its own screen sets it up; each player sees their role and die, makes their choice, then
 * learns who was awake with them; the table votes and the phone says who won.
 */
const GAME_KEY = 'grim-games:cheese-thief-game:v1';

async function turn(page: Page, name: string) {
	await expect(page.getByTestId('cheese-thief')).toContainText(
		new RegExp(`Pass the phone to\\s*${name}`)
	);
	await page.getByTestId('show-turn').tap();
}

test('New game picks Cheese Thief, and its own screen sets it up and deals', async ({ page }) => {
	await page.goto('/new');
	await chooseGame(page, 'Cheese Thief (Beta)');
	await page.getByRole('button', { name: 'Create game' }).tap();
	await expect(page).toHaveURL(/\/cheese-thief$/);
	await page.getByRole('button', { name: 'Add player' }).tap();
	const names = page.getByTestId('word-game-players').getByRole('textbox');
	for (const [i, name] of ['Alex', 'Bea', 'Cal', 'Dee', 'Eli'].entries())
		await names.nth(i).fill(name);
	await expect(page.getByTestId('cheese-followers')).toHaveText('The Thief gains one Follower.');
	// The Fall Mouse needs six players.
	await expect(
		page.getByRole('checkbox', { name: /Fall Mouse/, includeHidden: true })
	).toBeDisabled();
	await page.getByRole('button', { name: 'Deal the cards' }).tap();
	await expect(page.getByTestId('cheese-thief')).toHaveAttribute('data-phase', 'night');
});

test('a lone Sleepyhead peeks at the Thief, who the table finds', async ({ page }) => {
	await page.goto('/');
	await page.evaluate((key) => {
		localStorage.setItem(
			key,
			JSON.stringify({
				format: 1,
				players: ['Alex', 'Bea', 'Cal', 'Dee', 'Eli'],
				roles: ['thief', 'sleepyhead', 'sleepyhead', 'sleepyhead', 'sleepyhead'],
				dice: [[3], [3], [5], [2], [4]],
				choices: [{}, {}, {}, {}, {}],
				phase: 'night',
				done: [false, false, false, false, false]
			})
		);
	}, GAME_KEY);
	await page.goto('/cheese-thief');

	await turn(page, 'Alex');
	await expect(page.getByTestId('role-card')).toHaveAttribute('data-role', 'thief');
	await page.getByTestId('turn-done').tap();
	for (const name of ['Bea', 'Cal']) {
		await turn(page, name);
		await page.getByTestId('turn-done').tap();
	}
	await turn(page, 'Dee');
	await page.getByRole('radiogroup').getByText('Alex', { exact: true }).tap();
	await page.getByTestId('turn-done').tap();
	await turn(page, 'Eli');
	await page.getByRole('button', { name: 'Done, start the second round' }).tap();

	await turn(page, 'Alex');
	await expect(page.getByTestId('learned')).toContainText('Your Followers: Bea.');
	await page.getByTestId('turn-done').tap();
	await turn(page, 'Bea');
	await expect(page.getByTestId('learned')).toContainText('Alex took the cheese.');
	await expect(page.getByTestId('learned')).toContainText('You are now a Follower.');
	await page.getByTestId('turn-done').tap();
	await turn(page, 'Cal');
	await page.getByTestId('turn-done').tap();
	await turn(page, 'Dee');
	await expect(page.getByTestId('learned')).toContainText('Alex’s die shows 3.');
	await page.getByTestId('turn-done').tap();
	await turn(page, 'Eli');
	await page.getByRole('button', { name: 'Done, start the day' }).tap();

	await page.getByTestId('most-votes').getByRole('button', { name: 'Alex' }).tap();
	await page.getByTestId('vote-done').tap();
	await expect(page.getByTestId('sides')).toHaveText('The Sleepyheads win.');
	const rows = page.getByTestId('every-card').locator('tbody tr');
	await expect(rows.nth(1)).toContainText('Follower');
	await expect(rows.nth(3).getByTestId('winner')).toBeVisible();
	await expect(rows.nth(1).getByTestId('winner')).toHaveCount(0);
});
