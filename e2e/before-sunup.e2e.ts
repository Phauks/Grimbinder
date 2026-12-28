import { expect, test, type Page } from '@playwright/test';
import beforeSunup from '../src/lib/core/testing/games/before-sunup.game.json' with { type: 'json' };
import { addPlayers, chooseGame } from './new-game.ts';
import { addGameFiles } from './game-files.ts';
import { hostRoom, phoneJoins, toCall, toTable, vote } from './table-rooms.ts';

/**
 * Before Sunup on one phone passed round (Trevor, 2026-12-18): New game only picks the game, its
 * own screen sets it up, then every player takes a turn in each of the night's two rounds, the
 * table votes and the phone shows every card.
 */
const GAME_KEY = 'grim-games:wildheart-before-sunup-game:v1';

const { game: parts, id, name, version } = beforeSunup;
/** The file a game keeps from its start. */
const RULES = { ...parts, id, name, version };

async function turn(page: Page, name: string) {
	await expect(page.getByTestId('wildheart-before-sunup')).toContainText(
		new RegExp(`Pass the device to\\s*${name}`)
	);
	await page.getByTestId('show-turn').tap();
}

test.beforeEach(({ page }) => addGameFiles(page, 'before-sunup'));

test('New game picks Before Sunup, and its own screen sets it up and deals', async ({ page }) => {
	await page.goto('/new-game');
	await chooseGame(page, 'Before Sunup');
	// Nothing else to decide on New game.
	await expect(page.getByTestId('word-game-players')).toHaveCount(0);
	await page.getByRole('button', { name: 'Create game' }).tap();
	await expect(page).toHaveURL(/\/one-night\/wildheart-before-sunup$/);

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
	await page.getByRole('button', { name: 'Add another Settler' }).tap();
	await expect(page.getByTestId('card-count')).toHaveText('7 of 6');
	await expect(page.getByRole('button', { name: 'Deal the cards' })).toBeDisabled();
	await page.getByRole('button', { name: 'Remove one Settler' }).tap();

	await page.getByTestId('clock-minutes').fill('2');
	await page.getByRole('button', { name: 'Deal the cards' }).tap();
	await expect(page.getByTestId('wildheart-before-sunup')).toHaveAttribute('data-phase', 'night');
	const saved = await page.evaluate((key) => JSON.parse(localStorage.getItem(key)!), GAME_KEY);
	expect(saved.dealt).toHaveLength(6);
	expect(saved.clock).toEqual({ left: 2 * 60_000 });
});

test('the Pickpocket takes the Outlaw, and the town votes out them', async ({ page }) => {
	await page.goto('/');
	await page.evaluate(
		([key, rules]) => {
			localStorage.setItem(
				key,
				JSON.stringify({
					format: 2,
					game: 'wildheart-before-sunup',
					rules,
					players: ['Alex', 'Bea', 'Cal'],
					dealt: [
						{ role: 'pickpocket' },
						{ role: 'tracker' },
						{ role: 'outlaw' },
						{ role: 'card-sharp' },
						{ role: 'settler' },
						{ role: 'settler' }
					],
					choices: [{}, {}, {}],
					phase: 'night',
					done: [false, false, false],
					clock: { left: 60_000 }
				})
			);
		},
		[GAME_KEY, RULES] as const
	);
	await page.goto('/one-night/wildheart-before-sunup');

	// First round: Alex picks from Cal; Bea and Cal have nothing to do yet.
	await turn(page, 'Alex');
	await expect(page.getByTestId('role-card')).toHaveAttribute('data-role', 'pickpocket');
	await expect(page.getByTestId('table-seat-0')).toBeDisabled();
	await page.getByTestId('table-seat-2').tap();
	await page.getByTestId('swap').tap();
	await turn(page, 'Bea');
	await page.getByTestId('turn-done').tap();
	await turn(page, 'Cal');
	await expect(page.getByTestId('role-card')).toHaveAttribute('data-role', 'outlaw');
	await page.getByRole('button', { name: 'Done, start the second round' }).tap();

	// Second round: what each learned.
	await turn(page, 'Alex');
	await expect(page.getByTestId('learned')).toHaveText(
		/You took Cal’s card\. You are now the Outlaw\./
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
	// The Tracker looks before the Pickpocket moves cards.
	await expect(page.getByTestId('learned')).toHaveText(/Alex is the Pickpocket\./);
	await page.getByTestId('turn-done').tap();
	await turn(page, 'Cal');
	await expect(page.getByTestId('learned')).toHaveText(/You are the only Outlaw\./);
	await page.getByRole('button', { name: 'Centre 1' }).tap();
	await page.getByTestId('look').tap();
	await expect(page.getByTestId('learned')).toContainText('Centre 1 is the Card Sharp.');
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
	await expect(page.getByTestId('sides')).toHaveText('The town wins.');
	const rows = page.getByTestId('every-card').locator('tbody tr');
	await expect(rows).toHaveCount(6);
	await expect(rows.nth(0)).toContainText('Outlaw');
	await expect(rows.nth(1).getByTestId('winner')).toBeVisible();
	await expect(rows.nth(2).getByTestId('winner')).toBeVisible();
	await expect(rows.nth(0).getByTestId('winner')).toHaveCount(0);
});

test('a dead Quick Draw takes who they were pointing at', async ({ page }) => {
	await page.goto('/');
	await page.evaluate(
		([key, rules]) => {
			const roles = ['quick-draw', 'outlaw', 'settler', 'tracker', 'pickpocket', 'barfly'];
			localStorage.setItem(
				key,
				JSON.stringify({
					format: 2,
					game: 'wildheart-before-sunup',
					rules,
					players: ['Alex', 'Bea', 'Cal'],
					dealt: roles.map((role) => ({ role })),
					choices: [{}, {}, {}],
					phase: 'day',
					done: [false, false, false]
				})
			);
		},
		[GAME_KEY, RULES] as const
	);
	await page.goto('/one-night/wildheart-before-sunup');
	await page.getByTestId('table-seat-0').tap();
	await page.getByTestId('vote-done').tap();
	await expect(page.getByTestId('wildheart-before-sunup')).toHaveAttribute('data-phase', 'takes');
	await expect(page.getByTestId('wildheart-before-sunup')).toContainText(
		'Alex was the Quick Draw.'
	);
	await expect(page.getByTestId('table-seat-0')).toBeDisabled();
	await page.getByTestId('table-seat-1').tap();
	await page.getByTestId('take-them').tap();
	await expect(page.getByTestId('died')).toHaveText('Died: Alex, Bea.');
	await expect(page.getByTestId('sides')).toHaveText('The town wins.');
});

test('each player plays on their own device: the night at once, then everyone votes', async ({
	page,
	browser
}, testInfo) => {
	test.setTimeout(90_000);
	const code = await hostRoom(page, 'Before Sunup', 'one-night/wildheart-before-sunup');
	const phones = [
		page,
		await phoneJoins(browser, testInfo, 'one-night/wildheart-before-sunup', code, 'Bea'),
		await phoneJoins(browser, testInfo, 'one-night/wildheart-before-sunup', code, 'Cal')
	];
	// Cards with no swap or look but a lone Outlaw's, so any deal plays the same way.
	await expect(page.getByTestId('card-count')).toHaveText('6 of 6');
	for (const role of ['Tracker', 'Pickpocket', 'Card Sharp', 'Accomplice'])
		await page.getByRole('button', { name: new RegExp(`^${role}\\b`) }).tap();
	await page.getByRole('button', { name: 'Add another Settler' }).tap();
	await page.getByRole('button', { name: 'Add another Settler' }).tap();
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
		const table = phone.getByTestId('wildheart-before-sunup');
		for (const button of ['call-mic', 'call-camera'])
			await expect(table.getByTestId(button)).toBeInViewport({ ratio: 1 });
	}

	// Everyone sees their own card at once, and finishes the first round on their own phone.
	for (const phone of phones) {
		await expect(phone.getByTestId('wildheart-before-sunup')).toHaveAttribute(
			'data-phase',
			'night'
		);
		await expect(phone.getByTestId('role-card')).toHaveCount(1);
	}
	await phones[0].getByTestId('turn-done').tap();
	await expect(phones[0].getByTestId('waiting')).toHaveText('Waiting for everyone: 1 of 3 ready.');
	for (const phone of phones.slice(1)) await phone.getByTestId('turn-done').tap();

	// The second round: what each learned, a lone Outlaw's look skipped.
	for (const phone of phones) {
		await expect(phone.getByTestId('wildheart-before-sunup')).toHaveAttribute(
			'data-phase',
			'learn'
		);
		const skip = phone.getByRole('button', { name: 'Don’t look' });
		if (await skip.isVisible()) await skip.tap();
		await expect(phone.getByTestId('learned')).not.toHaveText('');
		await phone.getByTestId('turn-done').tap();
	}

	// The day: the clock runs, and each votes for another player on their own phone.
	await expect(page.getByTestId('day-clock')).toBeVisible();
	await expect(phones[1].getByRole('button', { name: 'Pause' })).toHaveCount(0);
	await vote(phones[0], 'one-night/wildheart-before-sunup', 'Bea');
	await expect(phones[2].getByTestId('votes-in')).toHaveText('1 of 3 have voted.');
	// A seat tapped on one phone stays tapped while another player votes.
	const cals = phones[2].getByTestId('table-seat-0');
	await cals.tap();
	await vote(phones[1], 'one-night/wildheart-before-sunup', 'Alex');
	await expect(phones[2].getByTestId('votes-in')).toHaveText('2 of 3 have voted.');
	await expect(cals).toHaveAttribute('aria-pressed', 'true');
	await phones[2].getByTestId('vote').tap();

	for (const phone of phones) {
		await expect(phone.getByTestId('wildheart-before-sunup')).toHaveAttribute(
			'data-phase',
			/done|takes/
		);
		await expect(phone.getByTestId('died')).toHaveText('Died: Alex.');
		await expect(phone.getByTestId('every-card').locator('tbody tr')).toHaveCount(6);
	}
	await expect(page.getByTestId('every-card').locator('tbody tr').nth(1)).toContainText('Alex');
	// The host deals again from the lobby.
	await page.getByTestId('play-again').tap();
	await expect(page.getByRole('button', { name: 'Start', exact: true })).toBeVisible();
});
