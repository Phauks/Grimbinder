import type { Page } from '@playwright/test';

/**
 * Turns the device's Reduce motion off for a test that checks an animation: every other test
 * runs with it on (playwright.config.ts), so the app's animations are off there.
 */
export async function withMotion(page: Page): Promise<void> {
	await page.emulateMedia({ reducedMotion: 'no-preference' });
}
