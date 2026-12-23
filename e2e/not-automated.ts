import type { Page } from '@playwright/test';

/** The page's next visits look driven by a person: a driven browser sends no counts (counts.ts). */
export async function notAutomated(page: Page): Promise<void> {
	await page.addInitScript(() =>
		Object.defineProperty(Navigator.prototype, 'webdriver', { get: () => false })
	);
}
