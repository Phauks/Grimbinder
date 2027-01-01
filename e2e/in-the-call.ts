import {
	expect,
	type Browser,
	type BrowserContext,
	type Page,
	type TestInfo
} from '@playwright/test';
import { openProfile, setPlayerName, sitInSeat } from './player-name.ts';
import { closePane, openPane } from './players.ts';
import { openTab } from './tabs.ts';

// A game's call with players in it: the tests of private talks and of places share these.

/** Voice on in the room of the game on the board; its code. */
export async function hostCall(page: Page): Promise<string> {
	const board = new URL(page.url()).pathname;
	await page.goto(`${board}/room`);
	await expect(page.getByRole('status').filter({ hasText: 'Connected' })).toBeVisible();
	const code = (await page.getByTestId('share-code').textContent())!.replace(/\s/g, '');
	await page.goto(board);
	const session = await openPane(page, 'Call');
	await session.getByText('Voice', { exact: true }).tap();
	await expect(session.getByRole('checkbox', { name: 'Voice', exact: true })).toBeChecked();
	await closePane(page);
	return code;
}

/** A phone in the room, named and in this seat (from 1), or watching the game with none. */
export async function sit(
	browser: Browser,
	testInfo: TestInfo,
	code: string,
	name: string,
	seat?: number
): Promise<{ phone: Page; context: BrowserContext }> {
	const context = await browser.newContext({ ...testInfo.project.use });
	const phone = await context.newPage();
	await phone.goto(`/join/${code}`);
	await openProfile(phone);
	await setPlayerName(phone, name);
	await phone.keyboard.press('Escape');
	await openTab(phone, 'Grim');
	if (seat !== undefined) {
		await sitInSeat(phone, seat);
		await expect(phone.getByRole('alertdialog')).toHaveCount(0);
		// Until the phone hears it sits here, tapping any other open seat asks to sit there.
		await expect(seatOf(phone, seat)).toHaveAttribute(
			'aria-label',
			new RegExp(`^Seat ${seat}: ${name}`)
		);
	}
	await expect(phone.getByTestId('call-controls')).toBeVisible();
	return { phone, context };
}

export const seatOf = (phone: Page, seat: number) => phone.getByTestId('grim-seat').nth(seat - 1);
