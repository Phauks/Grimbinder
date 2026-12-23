import { expect, test, type Page } from '@playwright/test';
import { chooseScript, nameStoryteller, toBoard } from './new-game.ts';

// The game's info on one line under the reminder bank (Trevor, 2026-12-23: "should we consider
// better placement of game info stuff? For example, it could go next to reminder bank?", then
// his pick "A line under the reminder bank"). It was cut off beside the seats.

const line = (page: Page) => page.getByTestId('script-title');

async function startGame(page: Page) {
	await page.goto('/new');
	await chooseScript(page, 'Trouble Brewing');
	await page.getByRole('button', { name: 'Create game' }).tap();
	await toBoard(page);
	await expect(line(page)).toBeVisible();
}

/** The words of the line on show and whole, out of those `testid` or `text` name. */
async function shown(page: Page, words: Record<string, string>): Promise<string[]> {
	const box = (await line(page).boundingBox())!;
	const out: string[] = [];
	for (const [name, text] of Object.entries(words)) {
		const one = (await line(page).getByText(text, { exact: true }).boundingBox())!;
		if (one.y + one.height <= box.y + box.height + 1) out.push(name);
	}
	return out;
}

test('the game info is one line under the reminder bank, its join code whole', async ({
	page
}, testInfo) => {
	await startGame(page);
	await nameStoryteller(page, 'Sam');
	const box = (await line(page).boundingBox())!;
	const bank = (await page.locator('[data-tray]').first().boundingBox())!;
	expect(box.y).toBeGreaterThanOrEqual(bank.y + bank.height - 1);
	expect(box.y + box.height).toBeLessThanOrEqual(page.viewportSize()!.height);

	// The join code, the night or day and Game time are never cut off, and nothing covers them.
	for (const id of ['board-room-code', 'board-phase', 'board-game-clock']) {
		const words = line(page).getByTestId(id);
		await expect(words).toBeInViewport({ ratio: 1 });
		const { x, width } = (await words.boundingBox())!;
		expect(x + width).toBeLessThanOrEqual(box.x + box.width + 1);
	}
	// What doesn't fit is left out whole, the game's name first and the Storyteller last.
	const words = {
		storyteller: 'Storyteller: Sam',
		author: 'by The Pandemonium Institute',
		game: 'Blood on the Clocktower'
	};
	const order = Object.keys(words);
	const fits = await shown(page, words);
	expect(fits).toEqual(order.slice(0, fits.length));
	if (testInfo.project.name === 'phone') expect(fits).not.toContain('author');
	else expect(fits).toContain('storyteller');

	// The name opens Game info, as it did in the corner.
	await line(page).getByTestId('mode-menu').tap();
	await expect(page.getByRole('dialog', { name: 'Game info', exact: true })).toBeVisible();
});

test('on a laptop the line shows everything', async ({ page }, testInfo) => {
	// Its own screen size, so once is enough.
	test.skip(testInfo.project.name !== 'phone');
	await page.setViewportSize({ width: 1440, height: 800 });
	await startGame(page);
	await nameStoryteller(page, 'Sam');
	expect(
		await shown(page, {
			storyteller: 'Storyteller: Sam',
			author: 'by The Pandemonium Institute',
			game: 'Blood on the Clocktower'
		})
	).toEqual(['storyteller', 'author', 'game']);
});

test('on a small phone with the largest text the join code stays whole', async ({
	page
}, testInfo) => {
	test.skip(testInfo.project.name !== 'phone');
	await page.setViewportSize({ width: 320, height: 700 });
	await page.goto('/');
	await page.evaluate(() =>
		localStorage.setItem('grim-games:preferences:v1', JSON.stringify({ textScale: 1.5 }))
	);
	await startGame(page);
	const box = (await line(page).boundingBox())!;
	const code = (await line(page).getByTestId('board-room-code').boundingBox())!;
	expect(code.x).toBeGreaterThanOrEqual(box.x);
	expect(code.x + code.width).toBeLessThanOrEqual(box.x + box.width + 1);
	expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(320);
});
