import { expect, type Locator } from '@playwright/test';

/**
 * Waits until a dialog that just opened has taken the focus. It shows a moment before
 * it does, and until then it misses an Escape and takes the focus from a field a test chose,
 * so tests that go on with the keyboard timed out on a busy CI machine (2026-12-22).
 */
export async function takenFocus(overlay: Locator): Promise<void> {
	await expect
		.poll(() => overlay.evaluate((el) => el.contains(document.activeElement)), {
			message: 'the overlay takes the focus'
		})
		.toBe(true);
}

/**
 * Closes a sheet that just opened with Escape. A sheet never takes the focus (BottomSheet), so
 * nothing shows when it starts to hear the key: an Escape that came too soon is pressed again.
 */
export async function escapeFrom(overlay: Locator): Promise<void> {
	await expect(async () => {
		if (await overlay.isVisible()) await overlay.page().keyboard.press('Escape');
		await expect(overlay).toBeHidden({ timeout: 1_000 });
	}).toPass();
}
