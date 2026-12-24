import { expect, type Page } from '@playwright/test';
import { openPane } from './players.ts';

/** Someone waiting outside a room with no name on their device gives one. */
export async function giveName(guest: Page, name: string): Promise<void> {
	const modal = guest.getByRole('dialog', { name: 'Your name' });
	await modal.getByRole('textbox', { name: 'Your name' }).fill(name);
	await modal.getByRole('button', { name: 'Save' }).tap();
	await expect(modal).toBeHidden();
}

/**
 * A listed game has a waiting room until its Storyteller turns it off (M165): `guest`, with no
 * name yet, gives `name`, and the Storyteller lets them in from the board's Players.
 */
export async function letIn(host: Page, guest: Page, name: string): Promise<void> {
	await giveName(guest, name);
	const waiting = (await openPane(host, 'Players'))
		.getByTestId('waiting-person')
		.filter({ hasText: name });
	await waiting.getByRole('button', { name: 'Let in' }).tap();
	await expect(waiting).toHaveCount(0);
}
