import type { Locator, Page } from '@playwright/test';
import { openPane, paneButton, paneIsSheet } from './players.ts';

/** Seating's own top bar: a phone's, while its board is up for moving seats. */
function seatingBar(page: Page): Locator {
	return page.locator('[role="toolbar"][aria-label="Binder"].seating');
}

/**
 * Seating's controls: the top bar's on a phone, the pane's Seats beside the board (Trevor,
 * 2026-11-19: "move those into the right side near the other controls"), where they always show
 * (2026-12-23: "we can always show the functionality under seating").
 */
export function seatingTools(page: Page): Locator {
	return seatingBar(page).or(page.getByTestId('pane-seats'));
}

/** Seats ready to drag: the pane's Seats beside the board, or on a phone its Move seats. */
export async function enterSeating(page: Page): Promise<void> {
	if (!(await paneIsSheet(page))) await openPane(page, 'Seats');
	else if (!(await seatingBar(page).count()))
		await paneButton(page, 'Seats', 'Move seats on the board');
}

/** Seating's Done: a phone's, or beside the board only when setup or the draw opened Seating. */
export async function leaveSeating(page: Page): Promise<void> {
	const done = seatingTools(page).getByRole('button', { name: 'Done' });
	if (await done.count()) await done.tap();
}

/** Lets players move their own seat, or stops them: a switch beside the board, a phone's padlock. */
export async function letPlayersMove(page: Page, on: boolean): Promise<void> {
	const padlock = seatingBar(page).getByRole('button', {
		name: on ? 'Unlock seating' : 'Lock seating',
		exact: true
	});
	if (await seatingBar(page).count()) return padlock.tap();
	await page
		.getByTestId('pane-seats')
		.getByText('Players can move their own seat', { exact: true })
		.tap();
}

/**
 * Adds a seat from Seating, placed at the spot named `place` ("Place between ..."), then leaves
 * Seating unless `stay`.
 */
export async function addSeat(
	page: Page,
	place: string | RegExp,
	{ stay = false }: { stay?: boolean } = {}
): Promise<void> {
	await enterSeating(page);
	await seatingTools(page).getByRole('button', { name: 'Add seat' }).tap();
	await page.getByRole('button', { name: place }).tap();
	if (!stay) await leaveSeating(page);
}

/**
 * Seating's Distribute: in the pane's Seats beside the board, or on a phone in the Room map
 * sheet from Seating's bar (with the furniture, so the bar fits across a phone).
 */
export async function distributeButton(page: Page): Promise<Locator> {
	const inPane = seatingTools(page).getByRole('button', { name: 'Distribute' });
	if (await inPane.count()) return inPane;
	await seatingTools(page).getByRole('button', { name: 'Space map' }).tap();
	return page
		.getByRole('dialog', { name: 'Space map' })
		.getByRole('button', { name: 'Distribute' });
}
