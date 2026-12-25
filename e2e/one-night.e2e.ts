import { expect, test, type Page } from '@playwright/test';
import { addPlayers, chooseGame } from './new-game.ts';
import { hostRoom, phoneJoins, toCall, toTable, vote } from './table-rooms.ts';

/**
 * One Night on one phone passed round (Trevor, 2026-12-18): New game only picks the game, its
 * own screen sets it up, then every player takes a turn in each of the night's two rounds, the
 * table votes and the phone shows every card.
 */
const GAME_KEY = 'grim-games:one-night-game:v1';

async function turn(page: Page, name: string) {
	await expect(page.getByTestId('one-night')).toContainText(
		new RegExp(`Pass the device to\\s*${name}`)
	);
	await page.getByTestId('show-turn').tap();
}

test('New game picks One Night, and its own screen sets it up and deals', async ({ page }) => {
	await page.goto('/new');
	await chooseGame(page, 'One Night (Beta)');
	// Nothing else to decide on New game.
	await expect(page.getByTestId('word-game-players')).toHaveCount(0);
	await page.getByRole('button', { name: 'Create game' }).tap();
	await expect(page).toHaveURL(/\/one-night$/);

	await addPlayers(page, ['Alex', 'Bea', 'Cal']);
	await expect(page.getByTestId('card-count')).toHaveText('6 of 6');
	// Online play is listed, switched off until it's built.
	await page.getByTestId('played-on').tap();
	await expect(page.getByRole('option', { name: /Online, on a call/ })).toHaveAttribute(
		'data-disabled',
		''
	);
	await page.keyboard.press('Escape');

	// One card too many: the deal waits.
	await page.getByRole('button', { name: 'Add another Villager' }).tap();
	await expect(page.getByTestId('card-count')).toHaveText('7 of 6');
	await expect(page.getByRole('button', { name: 'Deal the cards' })).toBeDisabled();
	await page.getByRole('button', { name: 'Remove one Villager' }).tap();

	await page.getByTestId('clock-minutes').fill('2');
	await page.getByRole('button', { name: 'Deal the cards' }).tap();
	await expect(page.getByTestId('one-night')).toHaveAttribute('data-phase', 'night');
	const saved = await page.evaluate((key) => JSON.parse(localStorage.getItem(key)!), GAME_KEY);
	expect(saved.dealt).toHaveLength(6);
	expect(saved.clock).toEqual({ left: 2 * 60_000 });
});

test('the Robber takes the Werewolf, and the village kills them', async ({ page }) => {
	await page.goto('/');
	await page.evaluate((key) => {
		localStorage.setItem(
			key,
			JSON.stringify({
				format: 2,
				game: 'one-night',
				players: ['Alex', 'Bea', 'Cal'],
				dealt: [
					{ role: 'robber' },
					{ role: 'seer' },
					{ role: 'werewolf' },
					{ role: 'troublemaker' },
					{ role: 'villager' },
					{ role: 'villager' }
				],
				choices: [{}, {}, {}],
				phase: 'night',
				done: [false, false, false],
				clock: { left: 60_000 }
			})
		);
	}, GAME_KEY);
	await page.goto('/one-night');

	// First round: Alex robs Cal; Bea and Cal have nothing to do yet.
	await turn(page, 'Alex');
	await expect(page.getByTestId('role-card')).toHaveAttribute('data-role', 'robber');
	await expect(page.getByTestId('table-seat-0')).toBeDisabled();
	await page.getByTestId('table-seat-2').tap();
	await page.getByTestId('swap').tap();
	await turn(page, 'Bea');
	await page.getByTestId('turn-done').tap();
	await turn(page, 'Cal');
	await expect(page.getByTestId('role-card')).toHaveAttribute('data-role', 'werewolf');
	await page.getByRole('button', { name: 'Done, start the second round' }).tap();

	// Second round: what each learned.
	await turn(page, 'Alex');
	await expect(page.getByTestId('learned')).toHaveText(
		/You took Cal’s card\. You are now the Werewolf\./
	);
	await page.getByTestId('turn-done').tap();
	await turn(page, 'Bea');
	// A player or two centre cards, never both: a tap on one undoes the other.
	await page.getByRole('button', { name: 'Centre 2' }).tap();
	await page.getByTestId('table-seat-0').tap();
	await expect(page.getByRole('button', { name: 'Centre 2' })).toHaveAttribute(
		'aria-pressed',
		'false'
	);
	await page.getByTestId('look').tap();
	// The Seer looks before the Robber moves cards.
	await expect(page.getByTestId('learned')).toHaveText(/Alex is the Robber\./);
	await page.getByTestId('turn-done').tap();
	await turn(page, 'Cal');
	await expect(page.getByTestId('learned')).toHaveText(/You are the only Werewolf\./);
	await page.getByRole('button', { name: 'Centre 1' }).tap();
	await page.getByTestId('look').tap();
	await expect(page.getByTestId('learned')).toContainText('Centre 1 is the Troublemaker.');
	await page.getByRole('button', { name: 'Done, start the day' }).tap();

	// The day: the clock the host set, then the vote.
	await expect(page.getByTestId('day-clock')).toHaveText('1:00');
	await page.getByText('No one got 2', { exact: true }).tap();
	await page.getByTestId('table-seat-0').tap();
	// Pausing the clock changes nothing already tapped.
	await page.getByRole('button', { name: 'Pause' }).tap();
	await expect(page.getByTestId('table-seat-0')).toHaveAttribute('aria-pressed', 'true');
	await page.getByTestId('vote-done').tap();
	await expect(page.getByTestId('died')).toHaveText('Died: Alex.');
	await expect(page.getByTestId('sides')).toHaveText('The village wins.');
	const rows = page.getByTestId('every-card').locator('tbody tr');
	await expect(rows).toHaveCount(6);
	await expect(rows.nth(0)).toContainText('Werewolf');
	await expect(rows.nth(1).getByTestId('winner')).toBeVisible();
	await expect(rows.nth(2).getByTestId('winner')).toBeVisible();
	await expect(rows.nth(0).getByTestId('winner')).toHaveCount(0);
});

test('a dead Hunter takes who they were pointing at', async ({ page }) => {
	await page.goto('/');
	await page.evaluate((key) => {
		const roles = ['hunter', 'werewolf', 'villager', 'seer', 'robber', 'drunk'];
		localStorage.setItem(
			key,
			JSON.stringify({
				format: 2,
				game: 'one-night',
				players: ['Alex', 'Bea', 'Cal'],
				dealt: roles.map((role) => ({ role })),
				choices: [{}, {}, {}],
				phase: 'day',
				done: [false, false, false]
			})
		);
	}, GAME_KEY);
	await page.goto('/one-night');
	await page.getByTestId('table-seat-0').tap();
	await page.getByTestId('vote-done').tap();
	await expect(page.getByTestId('one-night')).toHaveAttribute('data-phase', 'takes');
	await expect(page.getByTestId('one-night')).toContainText('Alex was the Hunter.');
	await expect(page.getByTestId('table-seat-0')).toBeDisabled();
	await page.getByTestId('table-seat-1').tap();
	await page.getByTestId('take-them').tap();
	await expect(page.getByTestId('died')).toHaveText('Died: Alex, Bea.');
	await expect(page.getByTestId('sides')).toHaveText('The village wins.');
});

test('each player plays on their own device: the night at once, then everyone votes', async ({
	page,
	browser
}, testInfo) => {
	test.setTimeout(90_000);
	const code = await hostRoom(page, 'One Night (Beta)', 'one-night');
	const phones = [
		page,
		await phoneJoins(browser, testInfo, 'one-night', code, 'Bea'),
		await phoneJoins(browser, testInfo, 'one-night', code, 'Cal')
	];
	// Cards with no swap or look but a lone Werewolf's, so any deal plays the same way.
	await expect(page.getByTestId('card-count')).toHaveText('6 of 6');
	for (const role of ['Seer', 'Robber', 'Troublemaker', 'Minion'])
		await page.getByRole('button', { name: new RegExp(`^${role}\\b`) }).tap();
	await page.getByRole('button', { name: 'Add another Villager' }).tap();
	await page.getByRole('button', { name: 'Add another Villager' }).tap();
	await expect(page.getByTestId('card-count')).toHaveText('6 of 6');
	// The room's call goes on in the game (Trevor, 2026-12-22: "We want video and Audio for all
	// games"). CI has no call service, so nobody's camera shows.
	await expect(page.getByTestId('call-mic')).toHaveCount(0);
	const calls = await toCall(page);
	await calls.getByText('Voice', { exact: true }).tap();
	await calls.getByText('Video', { exact: true }).tap();
	await toTable(page);
	await page.getByRole('button', { name: 'Start', exact: true }).tap();
	for (const phone of phones) {
		// In the bottom bar on a phone, and in the top bar where the pane is beside the table.
		const table = phone.getByTestId('one-night');
		for (const button of ['call-mic', 'call-camera'])
			await expect(table.getByTestId(button)).toBeInViewport({ ratio: 1 });
	}

	// Everyone sees their own card at once, and finishes the first round on their own phone.
	for (const phone of phones) {
		await expect(phone.getByTestId('one-night')).toHaveAttribute('data-phase', 'night');
		await expect(phone.getByTestId('role-card')).toHaveCount(1);
	}
	await phones[0].getByTestId('turn-done').tap();
	await expect(phones[0].getByTestId('waiting')).toHaveText('Waiting for everyone: 1 of 3 ready.');
	for (const phone of phones.slice(1)) await phone.getByTestId('turn-done').tap();

	// The second round: what each learned, a lone Werewolf's look skipped.
	for (const phone of phones) {
		await expect(phone.getByTestId('one-night')).toHaveAttribute('data-phase', 'learn');
		const skip = phone.getByRole('button', { name: 'Don’t look' });
		if (await skip.isVisible()) await skip.tap();
		await expect(phone.getByTestId('learned')).not.toHaveText('');
		await phone.getByTestId('turn-done').tap();
	}

	// The day: the clock runs, and each votes for another player on their own phone.
	await expect(page.getByTestId('day-clock')).toBeVisible();
	await expect(phones[1].getByRole('button', { name: 'Pause' })).toHaveCount(0);
	await vote(phones[0], 'one-night', 'Bea');
	await expect(phones[2].getByTestId('votes-in')).toHaveText('1 of 3 have voted.');
	// A seat tapped on one phone stays tapped while another player votes.
	const cals = phones[2].getByTestId('table-seat-0');
	await cals.tap();
	await vote(phones[1], 'one-night', 'Alex');
	await expect(phones[2].getByTestId('votes-in')).toHaveText('2 of 3 have voted.');
	await expect(cals).toHaveAttribute('aria-pressed', 'true');
	await phones[2].getByTestId('vote').tap();

	for (const phone of phones) {
		await expect(phone.getByTestId('one-night')).toHaveAttribute('data-phase', /done|takes/);
		await expect(phone.getByTestId('died')).toHaveText('Died: Alex.');
		await expect(phone.getByTestId('every-card').locator('tbody tr')).toHaveCount(6);
	}
	await expect(page.getByTestId('every-card').locator('tbody tr').nth(1)).toContainText('Alex');
	// The host deals again from the lobby.
	await page.getByTestId('play-again').tap();
	await expect(page.getByRole('button', { name: 'Start', exact: true })).toBeVisible();
});
