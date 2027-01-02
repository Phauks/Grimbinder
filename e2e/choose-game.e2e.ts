import { expect, test, type Page } from '@playwright/test';
import { addGameFiles } from './game-files.ts';
import { openGameTab, showGames } from './new-game.ts';
import { joins, openRoom } from './room-people.ts';
import { goTo } from './shell.ts';
import { closesForEveryone } from './table-rooms.ts';

// New game as a list beside the chosen game's page (plan M272; Trevor, 2027-01-02, picked "A: List
// beside the game": the screen had "gotten quite verbose in what it does and can do").

const list = (page: Page) => page.getByTestId('new-game-list');
const game = (page: Page) => page.getByTestId('game-page');
const line = (page: Page, name: string) =>
	page.getByTestId('new-game-games').getByText(name, { exact: true });
/** The list and the page fit side by side. */
const wide = (page: Page) => page.viewportSize()!.width > 700;
const vote = (page: Page) => page.getByTestId('new-game-vote');
const create = (page: Page) => page.getByTestId('create-game');

test('New game lists the games, and one pressed opens its page', async ({ page }) => {
	await addGameFiles(page, 'werewolf', 'imposter');
	await page.goto('/new-game');
	await expect(line(page, 'Last Orders')).toBeVisible();
	// Two ways to decide, at the foot whatever is open (Trevor: "improve the placement of the
	// room vote button"): vote at the start, create at the end.
	const places = async () => [await vote(page).boundingBox(), await create(page).boundingBox()];
	const [left, right] = await places();
	expect(left!.x + left!.width).toBeLessThan(right!.x);

	await line(page, 'Werewolf').tap();
	await expect(game(page).getByRole('heading', { level: 2 }).first()).toHaveText('Werewolf');
	await expect(list(page)).toBeVisible({ visible: wide(page) });
	for (const tab of ['Settings', 'Script', 'Modes and rules', 'About'] as const) {
		await openGameTab(page, tab);
		await expect(game(page).getByRole('tabpanel')).toHaveCount(1);
		await expect(vote(page)).toBeInViewport({ ratio: 1 });
		await expect(create(page)).toBeInViewport({ ratio: 1 });
	}
	expect(await places()).toEqual([left, right]);
	// One with no script, modes or rules has no tabs for them.
	await showGames(page);
	await line(page, 'Imposter').tap();
	await expect(game(page).getByRole('tab')).toHaveText(['About', 'Settings']);
	await expect(page.getByTestId('about-tab')).toBeVisible();
	await create(page).tap();
	await expect(page).toHaveURL(/\/word-games\/wildheart-imposter$/);
});

test('a game’s page leads to the games like it, each with the same facts', async ({ page }) => {
	await addGameFiles(page, 'werewolf');
	await page.goto('/new-game');
	await openGameTab(page, 'About');
	const about = page.getByTestId('game-about');
	for (const fact of ['Players', 'Run by', 'To win'])
		await expect(about.getByText(fact, { exact: true })).toBeVisible();
	await page
		.getByTestId('games-like')
		.getByRole('button', { name: /Werewolf/ })
		.tap();
	await expect(page.getByTestId('new-game-game')).toHaveText('Werewolf');
	await expect(about).toContainText('Werewolves kill a villager each night');
	await expect(
		page.getByTestId('games-like').getByRole('button', { name: /Last Orders/ })
	).toBeVisible();
});

test('a tab stays chosen from one game to the next, to compare them', async ({ page }) => {
	test.skip(!wide(page), 'a phone goes back to the list between them');
	await addGameFiles(page, 'werewolf', 'imposter');
	await page.goto('/new-game#script');
	await expect(page.getByTestId('script-tab')).toBeVisible();
	await line(page, 'Werewolf').tap();
	await expect(page.getByTestId('script-tab')).toBeVisible();
	await expect(page.getByTestId('script-choice')).toHaveText('Classic Werewolf');
	// A game with no script shows what it is, and the next one with a script its script again.
	await line(page, 'Imposter').tap();
	await expect(page.getByTestId('about-tab')).toBeVisible();
	await line(page, 'Last Orders').tap();
	await expect(page.getByTestId('script-tab')).toBeVisible();
});

// The Room's bar (M274) is held at the foot of every other page, over what filled the screen.
test('from the Room, New game ends above the Room bar', async ({ page, browser }, testInfo) => {
	test.slow();
	const code = await openRoom(page, 'Ann');
	const bob = await joins(browser, testInfo, code, 'Bob');
	await expect(page.getByTestId('room-status')).toHaveText('2 people');
	// As Play on a script goes there: within the app, so the device stays in the Room.
	await page.evaluate(() => {
		const link = Object.assign(document.createElement('a'), { href: '/new-game' });
		document.body.append(link);
		link.click();
		link.remove();
	});
	await expect(page).toHaveURL(/\/new-game$/);
	const bar = page.getByTestId('room-bar');
	await expect(bar).toContainText('2 people');
	const foot = async () => {
		const box = (await create(page).boundingBox())!;
		return (await bar.boundingBox())!.y - (box.y + box.height);
	};
	await expect.poll(foot).toBeGreaterThanOrEqual(0);
	await goTo(page, 'Play', 'Room');
	await closesForEveryone(page, [bob]);
});
