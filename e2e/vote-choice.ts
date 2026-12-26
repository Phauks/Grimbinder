import { expect, type Locator, type Page } from '@playwright/test';
import { chooseScript, pickOption } from './new-game.ts';

/** A room vote choice's parts, as its dialog sets them; `script: null` switches it off. */
interface ChoiceParts {
	/** The Game drop-down (Trevor, 2026-12-17), first, which picks that game's first script. */
	game?: string;
	script?: string | null;
	mode?: string;
	rules?: string[];
}

/**
 * Adds a choice to the room vote (plan M33): "+ New choice", its parts, then Confirm. With no
 * parts it is Trouble Brewing alone. A new choice starts on Last Orders, so one that names no
 * game is put on Blood on the Clocktower's.
 */
export async function addChoice(page: Page, parts: ChoiceParts = {}) {
	await page.getByTestId('vote-new-choice').tap();
	const dialog = page.getByRole('dialog', { name: /^Choice \d+$/ });
	await setChoice(page, dialog, { game: 'Blood on the Clocktower', ...parts });
	await dialog.getByRole('button', { name: 'Confirm', exact: true }).tap();
	await expect(dialog).toHaveCount(0);
}

/** Changes the parts in an open choice dialog. */
export async function setChoice(page: Page, dialog: Locator, parts: ChoiceParts) {
	const flip = (name: string) =>
		dialog
			.locator('[data-scope="switch"][data-part="root"]')
			.filter({ has: page.getByText(name, { exact: true }) })
			.locator('[data-part="control"]')
			.tap();
	if (parts.game) await pickOption(page, dialog.getByTestId('vote-choice-game'), parts.game);
	if (parts.script === null) await flip('Script');
	else if (parts.script) {
		await chooseScript(page, parts.script, dialog);
	}
	if (parts.mode) {
		await dialog.getByRole('combobox', { name: 'Game mode' }).tap();
		// Every mode but Standard is marked Beta (Trevor, 2026-12-16).
		await page.getByRole('option', { name: `${parts.mode} (Beta)`, exact: true }).tap();
	}
	for (const rule of parts.rules ?? []) await flip(rule);
}
