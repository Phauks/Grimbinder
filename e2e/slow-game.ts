import { expect, type Page } from '@playwright/test';

// New game doesn't offer slow games yet (plan M198), so a test marks its game slow in storage.

/**
 * Marks the game at `board` slow, its room now its own, as New game will; with `standIn`, someone
 * may be chosen to run it while its Storyteller is away.
 */
export async function makeSlow(
	page: Page,
	board: string,
	{ standIn }: { standIn?: true } = {}
): Promise<void> {
	const slow = { days: 2, nights: 1, ...(standIn && { standIn }) };
	await page.evaluate(
		([id, settings]) => {
			localStorage.setItem(`grim-games:game-settings:v1:${id}`, settings!);
			const room = localStorage.getItem('grim-games-room-host')!;
			localStorage.setItem(`grim-games:slow-room:v1:${id}`, room);
			localStorage.removeItem('grim-games-room-host');
		},
		[board.split('/').pop()!, JSON.stringify({ slow, requireName: false })]
	);
}

/** What a slow game says it keeps, to someone new to it, and their yes. */
export async function agreeToSlow(phone: Page): Promise<void> {
	const sheet = phone.getByRole('dialog', { name: 'Slow game' });
	// Several devices new to the app download it at once in these tests, and the sheet with it.
	await expect(sheet).toContainText('Its messages, private ones too, are kept', {
		timeout: 30_000
	});
	await sheet.getByRole('button', { name: 'Agree and join' }).tap();
	await expect(sheet).toBeHidden();
}
