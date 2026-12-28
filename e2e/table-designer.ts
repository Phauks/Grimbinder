import { expect, type Page } from '@playwright/test';
import { pickOption } from './new-game.ts';

/** A new game played one of the app's own ways, started from one of its plain games. */
export async function openDesigner(page: Page, way: string, startFrom: string): Promise<void> {
	await page.goto('/game-designer');
	const builder = page.getByTestId('game-designer');
	await builder.getByRole('combobox', { name: 'Game', exact: true }).tap();
	await page.getByRole('option', { name: /^None, a new game/ }).tap();
	await builder.getByRole('textbox', { name: /^Name/ }).first().fill('My Game');
	const start = page.getByTestId('designer-start');
	await expect(start).toBeDisabled();
	await page.getByTestId('designer-played').getByText(way, { exact: true }).tap();
	await expect(start).toBeEnabled();
	if ((await start.textContent())?.trim() !== startFrom) await pickOption(page, start, startFrom);
}

/**
 * Adds one of a step's rules on the Game designer, from the step's own list (Trevor, 2026-12-24:
 * "only what the game uses").
 */
export async function addRule(page: Page, step: string, rule: string): Promise<void> {
	await page.getByRole('button', { name: new RegExp(`^(Add to|Change) ${step}$`) }).tap();
	const list = page.getByTestId('step-cards');
	await list
		.getByRole('button')
		.filter({ has: page.getByText(rule, { exact: true }) })
		.tap();
	await expect(list).toHaveCount(0);
}

/** The Output tab's problems and JSON, back on the settings after. */
export async function readJson(page: Page): Promise<string> {
	const output = page.getByRole('tab', { name: /^Output/ });
	await output.tap();
	const text = (await page.getByTestId('game-designer-json').textContent()) ?? '';
	await expect(page.getByTestId('game-designer-problems')).toHaveText('No problems');
	// Narrow screens have the settings under a tab of their own.
	const settings = page.getByRole('tab', { name: 'Settings', exact: true });
	if (await settings.isVisible()) await settings.tap();
	return text;
}
