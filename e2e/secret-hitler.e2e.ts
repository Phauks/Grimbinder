import { expect, test, type Page } from '@playwright/test';
import { chooseGame } from './new-game.ts';

/**
 * Secret Hitler on one device passed round the table (Trevor, 2026-12-18: tracks "on the
 * board", and several ways to play): New game only picks the game, the players come on its own
 * screen, each player holds to see their role, and a government is elected and passes its
 * cards behind the gate that names who holds the device.
 */
const PLAYERS = ['Ana', 'Ben', 'Cara', 'Dev', 'Eli'];

interface Saved {
	game: { roles: string[]; leader: number; phase: string; enacted: Record<string, number> };
}
const saved = (page: Page): Promise<Saved> =>
	page.evaluate(() => JSON.parse(localStorage.getItem('grim-games:secret-hitler-shared:v1')!));

/** On a phone the pane is behind the bar's Game tab; beside the board it always shows. */
async function openGame(page: Page): Promise<void> {
	const bar = page.getByTestId('election-screen-bar');
	if (await bar.isVisible()) await bar.getByRole('tab', { name: 'Game' }).tap();
}

/**
 * The device goes to whoever must act, who says it is them; a player who acts again straight
 * away (a President voting first) keeps it, with no gate. `then` is the control they use next.
 */
async function takeTurn(page: Page, then: string): Promise<void> {
	const ready = page.getByTestId('election-ready');
	await expect(ready.or(page.getByTestId(then))).toBeVisible();
	if (await ready.isVisible()) await ready.tap();
}

test('New game picks Secret Hitler, then a government is elected and enacts a card', async ({
	page
}) => {
	await page.goto('/new');
	await chooseGame(page, 'Secret Hitler (Beta)');
	// Nothing but the game on New game (Trevor, 2026-12-18).
	await expect(page.getByTestId('script-collection')).toHaveCount(0);
	await expect(page.getByTestId('word-game-players')).toHaveCount(0);
	await page.getByTestId('election-create').tap();
	await expect(page).toHaveURL(/\/secret-hitler$/);

	const create = page.getByRole('button', { name: 'Create game' });
	await expect(create).toBeDisabled();
	const names = page.getByTestId('word-game-players').getByRole('textbox');
	for (const [i, name] of PLAYERS.entries()) {
		if ((await names.count()) <= i) await page.getByRole('button', { name: 'Add player' }).tap();
		await names.nth(i).fill(name);
	}
	await create.tap();

	// The board: every seat round the ring, and both tracks empty.
	await expect(
		page.getByTestId('election-board').locator('[data-testid^="election-seat-"]')
	).toHaveCount(5);
	await expect(page.getByTestId('election-track-fascist')).toContainText('Policy peek');
	await openGame(page);
	await expect(page.getByTestId('election-counts')).toContainText('Liberal 0/5');

	// Each player sees their role in turn; Hitler knows the Fascist at 5 players.
	const { game } = await saved(page);
	for (const [seat, role] of game.roles.entries()) {
		const hold = page.getByTestId('election-role');
		await hold.dispatchEvent('pointerdown', { pointerId: 1, isPrimary: true });
		const card = page.getByTestId('election-role-card');
		await expect(card).toContainText(
			role === 'hitler' ? 'Hitler' : role === 'fascist' ? 'Fascist' : 'Liberal'
		);
		if (role === 'hitler')
			await expect(card).toContainText(PLAYERS[game.roles.indexOf('fascist')]!);
		await hold.dispatchEvent('pointerup', { pointerId: 1, isPrimary: true });
		await page.getByTestId('election-seen').tap();
		if (seat < 4)
			await expect(page.getByTestId('election-your-turn')).toContainText(PLAYERS[seat + 1]!);
	}

	// The President nominates, behind the gate.
	await expect(page.getByTestId('election-your-turn')).toContainText(`I'm ${PLAYERS[game.leader]}`);
	await takeTurn(page, 'election-nominate');
	const nominee = (game.leader + 1) % 5;
	await page.getByTestId(`election-nominee-${nominee}`).tap();
	await page.getByTestId('election-nominate').tap();

	// Everyone votes in secret; the vote shows only once all are in.
	for (let i = 0; i < 5; i++) {
		await takeTurn(page, 'election-yes');
		await page.getByTestId('election-yes').tap();
	}

	// The President discards one of three, the Chancellor enacts one of two.
	await takeTurn(page, 'election-discard');
	await expect(page.getByTestId('election-hand').getByRole('button')).toHaveCount(3);
	await page.getByTestId('election-card-0').tap();
	await page.getByTestId('election-discard').tap();
	await takeTurn(page, 'election-enact');
	await expect(page.getByTestId('election-hand').getByRole('button')).toHaveCount(2);
	await page.getByTestId('election-card-0').tap();
	await page.getByTestId('election-enact').tap();

	const after = await saved(page);
	const enacted = after.game.enacted.liberal === 1 ? 'Liberal 1/5' : 'Fascist 1/6';
	await expect(page.getByTestId('election-counts')).toContainText(enacted);
	await page.getByRole('tab', { name: 'History' }).tap();
	await expect(page.getByTestId('election-history').locator('li')).toHaveCount(2);
	await expect(page.getByTestId('election-history')).toContainText('Ja!');
});
