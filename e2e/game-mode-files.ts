import { readdirSync, readFileSync } from 'node:fs';
import type { Page } from '@playwright/test';

const DIR = 'src/lib/core/testing/game-modes/';

/**
 * Puts our Workshop game modes on the page's device, as downloading them does: the app has
 * none of its own but Standard (Trevor, 2026-12-25). Call it before the page opens the app.
 */
export async function addGameModes(page: Page): Promise<void> {
	const modes = readdirSync(DIR)
		.filter((name) => name.endsWith('.json'))
		.map((name) => JSON.parse(readFileSync(DIR + name, 'utf8')) as unknown);
	await page.addInitScript((files) => {
		const key = 'grim-games:custom-modes:v1';
		if (!localStorage.getItem(key)) localStorage.setItem(key, JSON.stringify(files));
	}, modes);
}
