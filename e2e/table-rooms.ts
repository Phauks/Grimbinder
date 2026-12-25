import { expect, type Browser, type Locator, type Page, type TestInfo } from '@playwright/test';
import { chooseGame } from './new-game.ts';

/** What a game's screen names itself: its id, the last part of its route. */
const screenOf = (route: string): string => route.split('/').at(-1)!;

/**
 * A One Night game played on each player's own device (Trevor, 2026-12-18: "Design for
 * multiple options"): the host creates it from New game, picks "Each player's own device", and
 * every other phone joins from Join game with the room's code.
 */
export async function hostRoom(page: Page, game: string, route: string): Promise<string> {
	await page.goto('/new');
	await chooseGame(page, game);
	await page.getByRole('button', { name: 'Create game' }).tap();
	await expect(page).toHaveURL(new RegExp(`/${route}$`));
	await page.getByTestId('played-on').tap();
	await page.getByRole('option', { name: /Each player’s own device/ }).tap();
	const code = page.getByTestId('room-code');
	await expect(code).toHaveText(/^\d{3} \d{3}$/);
	await joinAs(page, route, 'Alex');
	return (await code.textContent())!.replace(/\s/g, '');
}

async function joinAs(phone: Page, route: string, name: string): Promise<void> {
	await phone.getByRole('textbox', { name: 'Your name' }).fill(name);
	await phone.getByRole('button', { name: 'Join', exact: true }).tap();
	await expect(phone.getByTestId(`${screenOf(route)}-lobby`)).toContainText(name);
}

export async function phoneJoins(
	browser: Browser,
	testInfo: TestInfo,
	route: string,
	code: string,
	name: string
): Promise<Page> {
	const phone = await (await browser.newContext({ ...testInfo.project.use })).newPage();
	await phone.goto(`/join/${code}`);
	await expect(phone).toHaveURL(new RegExp(`/${route}#${code}$`));
	await joinAs(phone, route, name);
	await expect(phone.getByText('Waiting for the host to deal.')).toBeVisible();
	return phone;
}

/** Each player holds to see their own card and says they have; what each card said. */
export async function lookAtCards(phones: readonly Page[]): Promise<string[]> {
	const cards: string[] = [];
	for (const phone of phones) {
		const hold = phone.getByTestId('word-game-card');
		await hold.dispatchEvent('pointerdown', { pointerId: 1, isPrimary: true });
		cards.push(await phone.getByTestId('word-game-secret').innerText());
		await hold.dispatchEvent('pointerup', { pointerId: 1, isPrimary: true });
		await phone.getByRole('button', { name: 'Seen it' }).tap();
	}
	return cards;
}

/** Each player votes on their own phone for the player named. */
export async function vote(phone: Page, route: string, name: string): Promise<void> {
	await expect(phone.getByTestId(screenOf(route))).toHaveAttribute('data-phase', 'day');
	await phone.locator('[data-testid^="table-seat-"]').filter({ hasText: name }).tap();
	await phone.getByTestId('vote').tap();
}

/** An election game on this device passed round, chosen at its room's table, where it opens. */
export async function playElectionShared(page: Page): Promise<void> {
	const on = page.getByTestId('election-play-on');
	await expect(on).toContainText("Each player's own device");
	await on.tap();
	await page.getByRole('option', { name: 'This device, passed around' }).tap();
}

/** Back to the table: a phone's own tab, or the pane's Room or Turn beside a wide one. */
export const toTable = (device: Page): Promise<void> =>
	device
		.getByRole('tab', { name: /^(Table|Room|Turn)$/ })
		.first()
		.tap();

/** The pane's Call view, which is under Players in a phone's bar. */
export async function toCall(device: Page): Promise<Locator> {
	const call = device.getByRole('tab', { name: /^Call/ });
	if (!(await call.isVisible()))
		await device
			.getByRole('tab', { name: /^Players/ })
			.first()
			.tap();
	await call.tap();
	return device.getByTestId('call-view');
}
