import { expect, type Locator, type Page } from '@playwright/test';

/** What Show characters says first, when some players won't see theirs on a phone. */
export const notEveryone = (page: Page) =>
	page.getByRole('alertdialog', {
		name: /^(Players with no device|Not every player will see a character)$/
	});

/** Its switch: whether players with no phone see theirs on this device, on the draw. */
export const onThisDevice = (warning: Locator) =>
	warning.getByRole('checkbox', { name: 'Show theirs on this device' });

/** Closes the check of the deal with nobody shown their character, which it asks about first. */
export async function closeCheck(page: Page): Promise<void> {
	await page.getByTestId('deal-check').getByRole('button', { name: 'Close' }).tap();
	const ask = page.getByRole('alertdialog', { name: 'Close without showing characters?' });
	await ask.getByRole('button', { name: 'Confirm' }).tap();
}

/**
 * Deal to everyone, from the draw: the board opens with the deal to check, which nobody sees
 * until Show characters (Trevor, 2026-12-22). `show` shows them, past the warning that not every
 * player has a phone: players with none then see theirs on the draw, or with `phones` nobody does
 * and the board stays open. Without `show` the check is closed, nobody shown anything.
 */
export async function dealToEveryone(
	page: Page,
	{ show = false }: { show?: boolean | 'phones' } = {}
): Promise<void> {
	await page.getByRole('button', { name: 'Deal to everyone' }).tap();
	const check = page.getByTestId('deal-check');
	await expect(check).toBeVisible();
	if (show) {
		await page.getByRole('button', { name: 'Show characters', exact: true }).tap();
		const warning = notEveryone(page);
		if (show === 'phones') await onThisDevice(warning).uncheck({ force: true });
		await warning.getByRole('button', { name: 'Confirm' }).tap();
	} else await closeCheck(page);
	await expect(check).toBeHidden();
}
