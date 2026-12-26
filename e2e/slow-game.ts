import type { Page } from '@playwright/test';

// New game doesn't offer slow games yet (plan M198), so a test marks its game slow in storage.

const SLOW = { slow: { days: 2, nights: 1 }, requireName: false };

/** Marks the game at `board` slow, its room now its own, as New game will. */
export async function makeSlow(page: Page, board: string): Promise<void> {
	await page.evaluate(
		([id, settings]) => {
			localStorage.setItem(`grim-games:game-settings:v1:${id}`, settings!);
			const room = localStorage.getItem('grim-games-room-host')!;
			localStorage.setItem(`grim-games:slow-room:v1:${id}`, room);
			localStorage.removeItem('grim-games-room-host');
		},
		[board.split('/').pop()!, JSON.stringify(SLOW)]
	);
}
