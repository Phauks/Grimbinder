import { readdirSync, readFileSync } from 'node:fs';
import type { Page } from '@playwright/test';

const DIR = 'src/lib/core/testing/special-rules/';

/**
 * Puts our Workshop special rules on the page's device, as downloading them does: the app has
 * none of its own (Trevor, 2026-12-23). Call it before the page opens the app.
 */
export async function addSpecialRules(page: Page): Promise<void> {
	const rules = readdirSync(DIR)
		.filter((name) => name.endsWith('.json'))
		.map((name) => JSON.parse(readFileSync(DIR + name, 'utf8')) as unknown);
	await page.addInitScript((files) => {
		const key = 'grim-games:custom-rules:v1';
		if (!localStorage.getItem(key)) localStorage.setItem(key, JSON.stringify(files));
	}, rules);
}
