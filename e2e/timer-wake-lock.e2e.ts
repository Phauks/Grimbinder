import { expect, test } from '@playwright/test';
import { toBoard, chooseScript } from './new-game.ts';

// The screen stays on while the day timer runs, so a phone doesn't lock mid-day (Trevor,
// 2026-10-19). The Screen Wake Lock API is stubbed to count what is held.

test('the day timer keeps the screen on while it runs, by a switch', async ({ page }) => {
	await page.addInitScript(() => {
		const w = window as unknown as { held: number };
		w.held = 0;
		Object.defineProperty(navigator, 'wakeLock', {
			configurable: true,
			value: {
				request: async () => {
					w.held++;
					const lock = new EventTarget() as EventTarget & { release(): Promise<void> };
					lock.release = async () => {
						w.held--;
						lock.dispatchEvent(new Event('release'));
					};
					return lock;
				}
			}
		});
	});
	const held = () => page.evaluate(() => (window as unknown as { held: number }).held);
	await page.goto('/new');
	await chooseScript(page, 'Trouble Brewing');
	await page.getByRole('button', { name: 'Create game' }).tap();
	await toBoard(page);
	// The board's timer, the only one since the Day moved beside the board (Trevor, 2026-11-16).
	const board = page.locator('.toolbar-timer').getByTestId('day-timer');
	await board.getByRole('button', { name: /open its controls$/ }).tap();
	const sheet = page.getByRole('dialog', { name: 'Day timer' });
	expect(await held()).toBe(0);
	await sheet.getByRole('button', { name: 'Start timer' }).tap();
	await expect.poll(held).toBe(1);
	await sheet.getByRole('button', { name: 'Pause timer' }).tap();
	await expect.poll(held).toBe(0);

	// The switch sits beside the timer's other choices, and takes effect while it runs.
	await sheet.getByRole('button', { name: 'Start timer' }).tap();
	await expect.poll(held).toBe(1);
	await sheet.getByRole('button', { name: 'Timer settings' }).tap();
	const settings = page.getByRole('dialog', { name: 'Timer settings' });
	const keepOn = settings.getByRole('checkbox', { name: 'Keep screen on' });
	await expect(keepOn).toBeChecked();
	await settings.getByText('Keep screen on', { exact: true }).tap();
	await expect(keepOn).not.toBeChecked();
	await expect.poll(held).toBe(0);
	await settings.getByText('Keep screen on', { exact: true }).tap();
	await expect.poll(held).toBe(1);
});
