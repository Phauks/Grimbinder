import { expect, test, type Page } from '@playwright/test';
import { addGameFiles } from './game-files.ts';
import { addPlayers, chooseGame } from './new-game.ts';
import { playElectionShared } from './table-rooms.ts';

/**
 * Dry County on one device passed round, on the election game's screen (Crooked Council's rounds,
 * with a track of deliveries on the board): the Boss picks a truck that may hold themselves, the
 * table votes on it, and each seat on it plays a card behind the gate, a Bootlegger's Busted
 * greyed out. What the deliveries decide is checked in src/lib/core/data/ruleset/dry-county.tests.json.
 */
const PLAYERS = ['Ana', 'Ben', 'Cara', 'Dev', 'Eli'];

interface Saved {
	game: { roles: string[]; leader: number };
}
const saved = (page: Page): Promise<Saved> =>
	page.evaluate(() =>
		JSON.parse(localStorage.getItem('grim-games:wildheart-dry-county-shared:v1')!)
	);

/** The device goes to whoever must act, who says it is them, unless they hold it already. */
async function takeTurn(page: Page, then: string): Promise<void> {
	const ready = page.getByTestId('election-ready');
	await expect(ready.or(page.getByTestId(then))).toBeVisible();
	if (await ready.isVisible()) await ready.tap();
}

test.beforeEach(({ page }) => addGameFiles(page, 'dry-county'));

test('Dry County: a truck is voted for and plays its cards, a Bootlegger only Delivered', async ({
	page
}) => {
	await page.goto('/new-game');
	await chooseGame(page, 'Dry County');
	await page.getByTestId('create-game').tap();
	await expect(page).toHaveURL(/\/elections\/wildheart-dry-county$/);
	await playElectionShared(page);
	await addPlayers(page, PLAYERS);
	await page.getByRole('button', { name: 'Create game' }).tap();

	// The track: five deliveries sized for five players.
	await expect(page.getByTestId('election-quests')).toBeVisible();
	await expect(page.getByTestId('election-quest-0')).toHaveText('2');
	await expect(page.getByTestId('election-quest-2')).toHaveText('2');

	// The Lookout sees the Informants as such, not as which role.
	const { game } = await saved(page);
	for (const role of game.roles) {
		const hold = page.getByTestId('election-role');
		await hold.dispatchEvent('pointerdown', { pointerId: 1, isPrimary: true });
		const card = page.getByTestId('election-role-card');
		if (role === 'lookout') {
			await expect(card).toContainText('The Lookout');
			await expect(card).toContainText('Informants');
			await expect(card).not.toContainText('The Marshal');
		}
		await hold.dispatchEvent('pointerup', { pointerId: 1, isPrimary: true });
		await page.getByTestId('election-seen').tap();
	}

	// The leader picks two, themselves and a Bootlegger; Nominate waits for both.
	await takeTurn(page, 'election-nominate');
	const good = game.roles.findIndex((r, seat) => r === 'bootlegger' && seat !== game.leader);
	const team = [game.leader, good];
	await page.getByTestId(`table-seat-${team[0]}`).tap();
	await expect(page.getByTestId('election-nominate')).toBeDisabled();
	await page.getByTestId(`table-seat-${team[1]}`).tap();
	await page.getByTestId('election-nominate').tap();
	for (let i = 0; i < 5; i++) {
		await takeTurn(page, 'election-yes');
		await page.getByTestId('election-yes').tap();
		await page.getByTestId('election-vote').tap();
	}

	// Each seat on the team plays face down; the Bootlegger can't play Busted.
	for (let i = 0; i < 2; i++) {
		await takeTurn(page, 'election-play');
		// The leader plays first (seat order), then the Bootlegger.
		const seat = team[i]!;
		if (game.roles[seat] !== 'marshal' && game.roles[seat] !== 'informant')
			await expect(page.getByTestId('election-card-1')).toBeDisabled();
		await page.getByTestId('election-card-0').tap();
		await page.getByTestId('election-play').tap();
	}

	await expect(page.getByTestId('election-quest-0')).toHaveText('Delivered');
	await page.getByRole('tab', { name: 'History' }).tap();
	await expect(page.getByTestId('election-history')).toContainText('Delivery 1');
	await expect(page.getByTestId('election-history')).toContainText('0 Busted');
});
