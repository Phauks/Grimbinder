import { expect, test, type Page } from '@playwright/test';
import { buildBag, setPlayers } from './bag-steps.ts';
import { dealToEveryone } from './deal.ts';
import { join } from './demo-room.ts';
import { addMafiaWithStats } from './game-files.ts';
import { chooseCollection, chooseGame, chooseScript, pickOption } from './new-game.ts';
import { pickNumber } from './number-select.ts';
import { nameSeat } from './seat-name.ts';
import { readJson } from './table-designer.ts';

/**
 * Numbers a game keeps for each player, such as lives and money (Trevor, 2026-12-24: "stat values
 * like money, lives, mana"), under each name on the board; "Sometimes this info will be public,
 * other times it would not be".
 */

const at = { start: 3, most: 9, atZero: 'nothing' };
const STATS = [
	{ ...at, id: 'lives', name: 'Lives', icon: '❤️', seen: 'everyone', atZero: 'die' },
	{ ...at, id: 'money', name: 'Money', icon: '🪙', seen: 'player' },
	{ ...at, id: 'secret', name: 'Suspicion', icon: '🔮', seen: 'host' }
];

const seat = (page: Page, number: number) =>
	page
		.getByTestId('seat')
		.filter({ has: page.getByTestId('seat-stats') })
		.nth(number - 1);
const board = (page: Page, number: number, stat: string) =>
	seat(page, number).locator(`[data-stat="${stat}"]`);
const town = (page: Page, number: number, stat: string) =>
	page
		.getByTestId('grim-seat')
		.nth(number - 1)
		.locator(`[data-stat="${stat}"]`);

async function change(page: Page, number: number, stat: string, value: number) {
	await seat(page, number).getByTestId('seat-stats').tap();
	const open = page.getByTestId('stats-popover');
	await expect(open).toBeVisible();
	await pickNumber(open, stat, value);
	await page.keyboard.press('Escape');
	await expect(open).toBeHidden();
}

test('the Storyteller changes players’ stats, and each device gets only what its player may see', async ({
	page,
	browser
}, info) => {
	test.slow();
	await addMafiaWithStats(page, STATS);
	await page.goto('/new');
	await chooseGame(page, 'Mafia (Custom)');
	await chooseCollection(page, 'Mafia');
	await chooseScript(page, 'Classic Mafia');
	await page.getByRole('button', { name: 'Create game' }).tap();
	await expect(page).toHaveURL(/\/game\/[\w-]+\/setup$/);
	const game = new URL(page.url()).pathname.replace(/\/setup$/, '');
	await page.goto(`${game}/room`);
	const share = page.getByTestId('share-code');
	await expect(share).toHaveText(/^\d{3} \d{3}$/);
	const code = (await share.textContent())!.replace(/\s/g, '');
	await page.goto(`${game}/setup`);
	await setPlayers(page, 6);
	for (const name of [
		...['Mafioso', 'Add another Mafioso', 'Detective', 'Doctor'],
		...['Villager', 'Add another Villager']
	])
		await page.getByRole('button', { name, exact: true }).tap();
	await buildBag(page);
	await expect(page).toHaveURL(`${game}/draw`);
	await dealToEveryone(page);
	await page.goto(game);

	const ann = await join(browser, info.project.use, code, 'Ann', { trust: true });
	const received: string[] = [];
	ann.on('websocket', (ws) =>
		ws.on('framereceived', ({ payload }) => received.push(String(payload)))
	);
	await nameSeat(page, 2, 'Ann');
	// Every message the room sends from the start, this seat's own included.
	await ann.reload();
	await expect(ann.getByTestId('player-status-row')).toHaveAttribute('data-seat', '2');

	await expect(board(page, 1, 'lives')).toContainText('3');
	await change(page, 1, 'Lives', 1);
	await change(page, 1, 'Money', 7);
	await change(page, 2, 'Money', 5);
	await change(page, 2, 'Suspicion', 8);
	await expect(board(page, 2, 'secret')).toContainText('8');

	// Everyone's lives, their own money, and nothing of the rest.
	const grim = ann.getByRole('tab', { name: 'Grim', exact: true });
	if (await grim.isVisible()) await grim.tap();
	await expect(town(ann, 1, 'lives')).toBeVisible();
	await expect(town(ann, 1, 'lives')).toContainText('1');
	await expect(town(ann, 2, 'money')).toContainText('5');
	await expect(ann.locator('[data-stat="money"]')).toHaveCount(1);
	await expect(ann.locator('[data-stat="secret"]')).toHaveCount(0);
	const values = received.join('\n');
	expect(values).toContain('"lives":1');
	expect(values).toContain('"money":5');
	expect(values).not.toContain('"money":7');
	expect(values).not.toContain('"secret":');

	// Everyone loses a life, and whoever has none left dies.
	await seat(page, 1).getByTestId('seat-stats').tap();
	await page.getByRole('button', { name: 'Change for everyone' }).tap();
	const all = page.getByRole('alertdialog', { name: 'Change for everyone' });
	await pickNumber(all, 'Change by', '−1');
	await all.getByRole('button', { name: 'Confirm' }).tap();
	await expect(board(page, 1, 'lives')).toContainText('0');
	await expect(board(page, 2, 'lives')).toContainText('2');
	await expect(page.getByRole('button', { name: /^Seat 1:.*dead/i })).toBeVisible();
	await expect(town(ann, 1, 'lives')).toContainText('0');
	await expect(town(ann, 2, 'lives')).toContainText('2');
	await ann.context().close();
});

test('a stat is added to a game in the Game designer', async ({ page }) => {
	await page.goto('/build-game');
	const builder = page.getByTestId('game-designer');
	await builder.getByRole('textbox', { name: /^Id/ }).fill('my-game');
	await builder.getByRole('textbox', { name: /^Name/ }).first().fill('My Game');
	const stats = page.locator('[data-part="playerStats"]');
	await stats.getByRole('button', { name: 'Add a stat' }).tap();
	await stats.getByRole('button', { name: 'Add a stat' }).tap();
	const money = page.getByTestId('stat-card').nth(1);
	await money.getByRole('textbox', { name: 'Name' }).fill('Gold');
	await money.getByRole('button', { name: 'Icon for Gold' }).tap();
	await page.getByRole('dialog', { name: 'Icon' }).getByText('💎').tap();
	await pickNumber(money, 'Starts at', 2);
	await pickNumber(money, 'Each day', '+1');
	await pickOption(page, money.getByRole('combobox', { name: 'Who sees it' }), 'Everyone');
	const json = await readJson(page);
	const { playerStats } = JSON.parse(json).game;
	expect(playerStats).toHaveLength(2);
	expect(playerStats[1]).toMatchObject({
		...{ name: 'Gold', icon: '💎', start: 2, eachDay: 1, seen: 'everyone' }
	});
});
