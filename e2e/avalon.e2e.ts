import { expect, test, type Page } from '@playwright/test';
import { chooseGame } from './new-game.ts';

/**
 * Avalon on one device passed round, on the election game's screen (Secret Hitler's rounds,
 * with a quest track on the board): the leader picks a team that may hold themselves, the
 * table approves it, and each seat on it plays a quest card behind the gate, a good seat's Fail
 * greyed out. What the quests decide is checked in src/lib/core/elections/avalon.test.ts.
 */
const PLAYERS = ['Ana', 'Ben', 'Cara', 'Dev', 'Eli'];

interface Saved {
	game: { roles: string[]; leader: number };
}
const saved = (page: Page): Promise<Saved> =>
	page.evaluate(() => JSON.parse(localStorage.getItem('grim-games:avalon-shared:v1')!));

async function openGame(page: Page): Promise<void> {
	const bar = page.getByTestId('election-screen-bar');
	if (await bar.isVisible()) await bar.getByRole('tab', { name: 'Game' }).tap();
}

/** The device goes to whoever must act, who says it is them, unless they hold it already. */
async function takeTurn(page: Page, then: string): Promise<void> {
	const ready = page.getByTestId('election-ready');
	await expect(ready.or(page.getByTestId(then))).toBeVisible();
	if (await ready.isVisible()) await ready.tap();
}

test('Avalon: a team is approved and plays its quest cards, a good seat only Success', async ({
	page
}) => {
	await page.goto('/new');
	await chooseGame(page, 'Avalon (Beta)');
	await page.getByTestId('election-create').tap();
	await expect(page).toHaveURL(/\/avalon$/);
	await page.getByTestId('election-play-on').getByText('This device, passed round').tap();
	const names = page.getByTestId('word-game-players').getByRole('textbox');
	for (const [i, name] of PLAYERS.entries()) {
		if ((await names.count()) <= i) await page.getByRole('button', { name: 'Add player' }).tap();
		await names.nth(i).fill(name);
	}
	await page.getByRole('button', { name: 'Create game' }).tap();

	// The quest track: five quests sized for five players.
	await expect(page.getByTestId('election-quests')).toBeVisible();
	await expect(page.getByTestId('election-quest-0')).toHaveText('2');
	await expect(page.getByTestId('election-quest-2')).toHaveText('2');
	await openGame(page);
	await expect(page.getByTestId('election-counts')).toContainText('Success 0/3');
	await expect(page.getByTestId('election-counts')).toContainText('Rejected 0/5');

	// Merlin sees the evil seats as Evil, not as which role.
	const { game } = await saved(page);
	for (const role of game.roles) {
		const hold = page.getByTestId('election-role');
		await hold.dispatchEvent('pointerdown', { pointerId: 1, isPrimary: true });
		const card = page.getByTestId('election-role-card');
		if (role === 'merlin') {
			await expect(card).toContainText('Merlin');
			await expect(card).toContainText('Evil');
			await expect(card).not.toContainText('Assassin');
		}
		await hold.dispatchEvent('pointerup', { pointerId: 1, isPrimary: true });
		await page.getByTestId('election-seen').tap();
	}

	// The leader picks two, themselves and a good seat; Nominate waits for both.
	await takeTurn(page, 'election-nominate');
	const good = game.roles.findIndex((r, seat) => r === 'servant' && seat !== game.leader);
	const team = [game.leader, good];
	await page.getByTestId(`election-nominee-${team[0]}`).tap();
	await expect(page.getByTestId('election-nominate')).toBeDisabled();
	await page.getByTestId(`election-nominee-${team[1]}`).tap();
	await page.getByTestId('election-nominate').tap();
	for (let i = 0; i < 5; i++) {
		await takeTurn(page, 'election-yes');
		await page.getByTestId('election-yes').tap();
	}

	// Each seat on the team plays face down; the good one can't play Fail.
	for (let i = 0; i < 2; i++) {
		await takeTurn(page, 'election-play');
		// The leader plays first (seat order), then the good seat.
		const seat = team[i]!;
		if (game.roles[seat] !== 'assassin' && game.roles[seat] !== 'minion')
			await expect(page.getByTestId('election-card-1')).toBeDisabled();
		await page.getByTestId('election-card-0').tap();
		await page.getByTestId('election-play').tap();
	}

	await expect(page.getByTestId('election-quest-0')).toHaveText('Success');
	await expect(page.getByTestId('election-counts')).toContainText('Success 1/3');
	await page.getByRole('tab', { name: 'History' }).tap();
	await expect(page.getByTestId('election-history')).toContainText('Quest 1');
	await expect(page.getByTestId('election-history')).toContainText('0 Fail');
});
