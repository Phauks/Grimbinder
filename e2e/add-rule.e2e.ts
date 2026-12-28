import { expect, test, type Page } from '@playwright/test';
import { pickScript, toBoard } from './new-game.ts';
import { paneButton } from './players.ts';
import { addSpecialRules } from './special-rules.ts';

// The app's special rules are in the Workshop (Trevor, 2026-12-23); these play them.
test.beforeEach(({ page }) => addSpecialRules(page));

/**
 * One Add rule for every rule mid-game (M103, Trevor 2026-12-19 picked one Add rule picker): the
 * game's Omens and Edicts, then its special rules as switches, on while in play, so the same list
 * adds and removes them.
 */

async function openAddRule(page: Page) {
	await paneButton(page, 'Session', 'Add rule');
	const adding = page.getByRole('dialog', { name: 'Add rule' });
	await expect(adding).toBeVisible();
	return adding;
}

test('Add rule lists Omens and special rules, and switches a rule on and off mid-game', async ({
	page
}) => {
	await page.goto('/new-game');
	await pickScript(page, 'First Round');
	await page.getByRole('button', { name: 'Create game' }).tap();
	await toBoard(page);

	const adding = await openAddRule(page);
	// Omens first, as before.
	await expect(adding.getByRole('button', { name: 'Street Prophet', exact: true })).toBeVisible();
	const rules = adding.getByTestId('in-game-special-rules');
	// A rule that only deals characters says so: the game has been dealt.
	await expect(rules.getByText(/Setup only/).first()).toBeVisible();
	const warrens = rules.getByRole('checkbox', { name: 'The Warrens', includeHidden: true });
	await expect(warrens).not.toBeChecked();
	await rules.getByText('The Warrens', { exact: true }).tap();
	await expect(warrens).toBeChecked();
	// Switching a rule on keeps the picker open, so several can change at once.
	await expect(adding).toBeVisible();
	await adding.getByRole('button', { name: 'Close' }).tap();
	await expect(adding).toBeHidden();

	// The game keeps it: open again, it is on, and the same switch takes it off.
	await openAddRule(page);
	await expect(warrens).toBeChecked();
	await rules.getByText('The Warrens', { exact: true }).tap();
	await expect(warrens).not.toBeChecked();
});
