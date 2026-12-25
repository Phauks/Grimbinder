import { expect, type Page } from '@playwright/test';

/**
 * The phone is in its room with nothing to report: the status box shows the game (or Your
 * character, or Select seat), not Joining, Offline, Choosing or Game over (playerStatus).
 */
export async function expectInRoom(page: Page): Promise<void> {
	await expect(page.getByTestId('player-status-row')).toHaveAttribute(
		'data-status',
		/^(phase|none|character|selectSeat)$/
	);
}

/**
 * The room closed under this device (2026-12-25: its form was squeezed into the toolbar of a board
 * that stayed open): Join game says why, whole, with nothing of the game left behind it.
 */
export async function expectRoomClosed(phone: Page, code: string): Promise<void> {
	await expect(phone.getByRole('alert')).toHaveText('The Storyteller closed this room.');
	await expect(phone).toHaveURL(new RegExp(`/join/${code}$`));
	await expect(phone.getByRole('tab', { name: 'Grim' })).toHaveCount(0);
	await expect(phone.getByRole('heading', { name: 'Trouble Brewing', level: 1 })).toHaveCount(0);
	for (const part of [
		phone.getByRole('alert'),
		phone.getByRole('textbox', { name: 'Room Code' }),
		phone.getByRole('button', { name: 'Join as player' })
	])
		await expect(part).toBeInViewport({ ratio: 1 });
}
