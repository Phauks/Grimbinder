import { expect, test, type Page } from '@playwright/test';
import { toBoard, chooseScript } from './new-game.ts';
import { openProfile, setPlayerName } from './player-name.ts';
import { closePane, openPane, storytellerPane } from './players.ts';
import { messageStoryteller, words } from './storyteller-chat.ts';

// The Storyteller's Game notes and Players beside the board (plan M86, Trevor 2026-11-15: "I
// really like seeing the notes right next to the game grim"; "we should show on a player icon
// when there is a message they have sent that they want us to see").

async function nameSeat(page: Page, number: number, name: string) {
	await page.getByRole('button', { name: new RegExp(`^Seat ${number}:`) }).tap();
	const sheet = page.locator('[data-scope="drawer"][data-part="content"]');
	await sheet.getByRole('button', { name: 'Edit player name' }).tap();
	await sheet.getByRole('textbox', { name: 'Player name' }).fill(name);
	await sheet.getByRole('textbox', { name: 'Player name' }).press('Enter');
	await page.keyboard.press('Escape');
	await expect(sheet).toBeHidden();
}

test("a seated player's message marks their seat, and the mark opens their chat", async ({
	page,
	browser
}, testInfo) => {
	await page.goto('/new');
	await chooseScript(page, 'Trouble Brewing');
	await page.getByRole('button', { name: 'Create game' }).tap();
	await toBoard(page);
	const board = new URL(page.url()).pathname;
	await page.goto(`${board}/room`);
	await expect(page.getByRole('status').filter({ hasText: 'Connected' })).toBeVisible();
	const code = (await page.getByTestId('share-code').textContent())!.replace(/\s/g, '');
	await page.getByRole('link', { name: 'Grimoire' }).tap();
	await expect(page.getByTestId('cover-button')).toBeVisible();

	const phoneContext = await browser.newContext({ ...testInfo.project.use });
	const phone = await phoneContext.newPage();
	await phone.goto(`/join/${code}`);
	await openProfile(phone);
	await setPlayerName(phone, 'Alex');
	await phone.keyboard.press('Escape');
	// Naming a seat with the phone's name seats it.
	await nameSeat(page, 3, 'Alex');
	await expect(phone.getByTestId('player-status-row')).toHaveAttribute('data-seat', '3');

	const seat = page.getByTestId('seat').nth(2);
	await expect(seat.getByTestId('note-mark')).toHaveCount(0);

	// Alex asks to talk.
	await messageStoryteller(phone, 'Can we talk about my info?', { consult: true });

	// The seat's note mark, lower right (the one free place on the rim), shows the messages
	// icon in the accent colour for a consult.
	const mark = seat.getByTestId('note-mark');
	await expect(mark).toHaveAttribute('data-messages', 'urgent');
	await expect(mark).toHaveAttribute('title', 'New message');
	await expect(page.getByRole('button', { name: /^Seat 3: Alex.*new message/ })).toBeVisible();
	await page.screenshot({ path: `test-results/board-pane-mark-${testInfo.project.name}.png` });

	// Tapping it opens Alex's chat with the Storyteller, in the pane (Trevor, 2026-12-17: chat
	// takes over messaging).
	await mark.tap();
	const pane = storytellerPane(page);
	await expect(pane).toBeVisible();
	await expect(
		pane.getByRole('tablist', { name: 'Players views' }).getByRole('tab', { name: /^Chat/ })
	).toHaveAttribute('aria-selected', 'true');
	const thread = pane.getByTestId('chat-thread');
	await expect(words(thread, 'Can we talk about my info?')).toBeVisible();
	await page.screenshot({ path: `test-results/board-pane-chat-${testInfo.project.name}.png` });

	// Read, the mark goes, as the seat has no notes of its own.
	await expect(mark).toHaveCount(0);
	await closePane(page);
	await phoneContext.close();
});

test('beside the board, the pane ends above the on-screen keyboard', async ({ page }) => {
	await page.goto('/new');
	await chooseScript(page, 'Trouble Brewing');
	await page.getByRole('button', { name: 'Create game' }).tap();
	await toBoard(page);
	const pane = await openPane(page, 'Notes');
	// A phone shows the pane as a full-screen sheet, which already lifts above the keyboard.
	const beside = page.getByTestId('beside-pane');
	test.skip(!(await beside.isVisible()), 'the pane is a sheet on this screen');
	await expect(pane).toBeVisible();
	const height = page.viewportSize()!.height;
	// The keyboard as keyboard-inset.ts measures it (Trevor, 2026-11-16: notes in the Storyteller's
	// pane must work with the keyboard up).
	const keyboard = Math.round(height * 0.35);
	await page.evaluate(
		(inset) => document.documentElement.style.setProperty('--keyboard-inset', `${inset}px`),
		keyboard
	);
	await expect
		.poll(async () => {
			const box = (await beside.boundingBox())!;
			return box.y + box.height;
		})
		.toBeLessThanOrEqual(height - keyboard + 1);
	await expect(beside).toBeInViewport();
});
