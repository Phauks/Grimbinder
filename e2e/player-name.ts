import { expect, type Locator, type Page } from '@playwright/test';
import { menuAt } from './shell.ts';
import { openTab, playerFrame } from './tabs.ts';

/**
 * Opens the one Settings from the player screen: on a script's page its cog opens the Theme
 * sheet (the board's looks, Trevor 2026-11-18), whose own cog opens Settings at its list of
 * sections; in the game screen, the cog on More > Theme.
 */
export async function openCogSettings(phone: Page, within: Page | Locator = phone) {
	const settings = phone.getByRole('dialog', { name: 'Settings' });
	// A room's script turns a script's page into the game screen as it arrives, taking the
	// cog's sheet with it, so a try the switch interrupts goes again from the new screen.
	await expect(async () => {
		if (await settings.isVisible()) return;
		// The switch can put Share where the cog was, mid-press.
		if (await phone.getByRole('dialog', { name: 'Share' }).isVisible())
			await phone.keyboard.press('Escape');
		await expect(within.getByTestId('you-button').or(playerFrame(within)).first()).toBeVisible();
		if (await within.getByTestId('you-button').count()) {
			await within.getByTestId('you-button').tap({ timeout: 2000 });
			const theme = phone.getByRole('dialog', { name: 'Theme', exact: true });
			await theme.getByTestId('theme-sheet-settings').tap({ timeout: 2000 });
		} else {
			await openTab(within, 'Theme');
			await within.getByTestId('pane-settings').tap({ timeout: 2000 });
		}
		await expect(settings).toBeVisible({ timeout: 2000 });
	}).toPass();
	await expect(settings).toBeVisible();
	return settings;
}

/** Opens Settings > Player from the player screen's cog. In a room, it starts with this phone's name. */
export async function openPlayerSettings(phone: Page) {
	const settings = await openCogSettings(phone);
	await settings
		.getByRole('navigation', { name: 'Settings sections' })
		.getByRole('button', { name: 'Player', exact: true })
		.tap();
	await expect(settings.getByRole('heading', { name: 'Player', level: 2 })).toBeVisible();
	return settings;
}

/**
 * Opens this device's Profile (name, picture, laurel) from You in the menu, on a game's screen:
 * its own dialog there, over the game (Trevor, 2027-01-01: not in Settings). Elsewhere the same
 * row goes to the Profile's page.
 */
export async function openProfile(phone: Page) {
	const profile = phone.getByRole('dialog', { name: 'Profile', exact: true });
	// A room's script turns a script's page into the game screen as it arrives, so a try the
	// switch interrupts goes again.
	await expect(async () => {
		if (await profile.isVisible()) return;
		const menu = await menuAt(phone, 'You');
		await menu.getByRole('link', { name: 'Profile', exact: true }).tap({ timeout: 2000 });
		// Long enough for a slow device to load it: arriving after this, it covers the menu the
		// next try presses, which then waits until the test runs out.
		await expect(profile).toBeVisible({ timeout: 8000 });
	}).toPass();
	return profile;
}

/**
 * Sets this phone's name from its Profile, over its room or on its page: the name row's pencil
 * opens its own modal with Save (Trevor, 2026-10-27), which closes back onto the Profile.
 */
export async function setPlayerName(phone: Page, name: string) {
	const profile = phone.getByTestId('profile');
	await profile.getByRole('button', { name: 'Edit your name' }).tap();
	const modal = phone.getByRole('dialog', { name: 'Your name' });
	await modal.getByRole('textbox', { name: 'Your name' }).fill(name);
	await modal.getByRole('button', { name: 'Save' }).tap();
	await expect(modal).toBeHidden();
}

/**
 * The Settings cog is named for this phone's name in its room (plan E2): in the game screen
 * it is on More > Theme, so that view opens for the check and the views shown before come
 * back after it.
 */
/** A view's tab inside one of the pane's subjects, rather than a subject of its own. */
const PANE_VIEWS = new Set(['Script', 'Night', 'History', 'Notes', 'Theme', 'Session']);

export async function expectSettingsNamed(phone: Page, name: string) {
	const named = phone.getByRole('button', { name: `Settings: ${name}`, exact: true });
	// The room's script may still be turning the page into the game screen.
	await expect(playerFrame(phone).or(named).first()).toBeVisible();
	if (!(await playerFrame(phone).count())) return expect(named).toBeVisible();
	const shown = (await phone.getByRole('tab', { selected: true }).allTextContents()).map((n) =>
		n.trim()
	);
	await openTab(phone, 'Theme');
	await expect(named).toBeVisible();
	// The subject first, as a view's tab only shows once its subject is chosen again.
	const views = shown.filter((tab) => PANE_VIEWS.has(tab));
	for (const tab of shown.filter((tab) => !views.includes(tab)))
		await phone.getByRole('tab', { name: tab, exact: true }).first().tap();
	for (const tab of views) await openTab(phone, tab);
}

/**
 * Names this phone's player `name` and sits them in the first seat, with the Grim open. Until then
 * they are a spectator, who only listens in a Clocktower call and has nothing to set up for it.
 */
export async function takeFirstSeat(phone: Page, name: string): Promise<void> {
	// The room's script turns the page into the game screen: a tap on the cog as it does lands on
	// the new screen's Full width, which hides the grim.
	await expect(playerFrame(phone).first()).toBeVisible();
	await openProfile(phone);
	await setPlayerName(phone, name);
	await phone.keyboard.press('Escape');
	await openTab(phone, 'Grim');
	await sitInSeat(phone, 1);
}

/**
 * Taps an open seat (from 1) on this phone's Grim, for its question to sit there. The seat is
 * ringed first: until the room has the phone's name, a tap only opens the seat.
 */
export async function askForSeat(phone: Page, seat: number): Promise<Locator> {
	await expect(phone.locator(`[data-testid="seating-offered"][data-seat="${seat}"]`)).toBeVisible();
	await phone
		.getByTestId('grim-seat')
		.nth(seat - 1)
		.tap();
	return phone.getByRole('alertdialog', { name: `Sit in Seat ${seat}?` });
}

/** Sits this phone, named and with no seat, in an open seat (from 1) of its Grim. */
export async function sitInSeat(phone: Page, seat: number): Promise<void> {
	const ask = await askForSeat(phone, seat);
	await ask.getByRole('button', { name: 'Confirm' }).tap();
}
