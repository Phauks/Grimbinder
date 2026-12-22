import type { Locator } from '@playwright/test';
import { pickOption } from './new-game.ts';

/** Answers Publish's AI use, which it needs before it can publish; kept when it is already so. */
export async function sayNoAi(dialog: Locator): Promise<void> {
	await pickOption(dialog.page(), dialog.getByRole('combobox', { name: 'AI use' }), 'No AI used');
}
