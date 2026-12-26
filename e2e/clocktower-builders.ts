import type { Page } from '@playwright/test';

/**
 * The Script builder and the Info tokens page as they were left on Blood on the Clocktower, for
 * tests of its characters and cards: both open on Last Orders on a new device.
 */
export async function leaveBuildersOnClocktower(page: Page): Promise<void> {
	await page.addInitScript(() => {
		const left: Record<string, string> = {
			// A stored script that names no game is Blood on the Clocktower's.
			'grim-games:script-builder': JSON.stringify({ version: 3, ids: [] }),
			'grim-games:info-tokens:game:v1': 'botc'
		};
		for (const [key, value] of Object.entries(left))
			if (localStorage.getItem(key) === null) localStorage.setItem(key, value);
	});
}
