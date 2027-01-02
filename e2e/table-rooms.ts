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
	await page.goto('/new-game');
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

/** Opens one of a game's own views beside its table, such as Log, or under a phone's Game. */
export async function openTableView(page: Page, name: string): Promise<void> {
	// A count of what is new in it may follow the name.
	const tab = (label: string) => page.getByRole('tab', { name: new RegExp(`^${label}( |$)`) });
	if (!(await tab(name).count())) await tab('Game').tap();
	await tab(name).tap();
}

/** Opens one of these tabs beside a table, or under a phone's More. */
export async function openTableTab(page: Page, name: 'Session' | 'Theme'): Promise<void> {
	const tab = page.getByRole('tab', { name, exact: true });
	if (!(await tab.count())) await page.getByRole('tab', { name: 'More', exact: true }).tap();
	await tab.tap();
}
export const openTableSession = (page: Page): Promise<void> => openTableTab(page, 'Session');

/**
 * Closes the room from Session on the device that runs it (Trevor, 2026-12-24: "Needs to be a way
 * to close a room from session"). Everyone else moves to Join game once and stays there, told
 * why: Join game sent them back to the room they were out of, for ever, until their page froze.
 */
export async function closesForEveryone(host: Page, others: readonly Page[]): Promise<void> {
	const moves = others.map((phone) => {
		const paths: string[] = [];
		phone.on('framenavigated', (frame) => paths.push(new URL(frame.url()).pathname));
		return paths;
	});
	await openTableSession(host);
	await host.getByRole('button', { name: 'Close room' }).tap();
	await host
		.getByRole('alertdialog', { name: 'Close the room for everyone?' })
		.getByRole('button', { name: 'Confirm' })
		.tap();
	await expect(host).toHaveURL(/\/$/);
	for (const [i, phone] of others.entries()) {
		await expect(phone.getByRole('alert')).toHaveText('The Storyteller closed this room.');
		await phone.getByRole('button', { name: 'Menu' }).tap();
		await expect(phone.getByRole('link', { name: 'Join game' }).first()).toBeVisible();
		expect(moves[i]).toEqual([expect.stringMatching(/^\/join\/\d{6}$/)]);
	}
}

/** An election game on this device passed round, chosen at its room's table, where it opens. */
export async function playElectionShared(page: Page): Promise<void> {
	const on = page.getByTestId('election-play-on');
	await expect(on).toContainText("Each player's own device");
	await expect(page.getByTestId('room-code').first()).toHaveText(/^\d{3} \d{3}$/);
	// What still loads above moves the choice, which closes a list just opened: open it again.
	const shared = page.getByRole('option', { name: 'This device, passed around' });
	await expect(async () => {
		if (!(await shared.isVisible())) await on.tap({ timeout: 1000 });
		await shared.tap({ timeout: 1000 });
	}).toPass();
}

/**
 * Back to the table: a phone's own tab, or the pane's first view beside a wide one (Room, Turn,
 * or History where the turn is under the table).
 */
export const toTable = (device: Page): Promise<void> =>
	device
		.getByRole('tab', { name: /^(Table|Room|Turn|History)$/ })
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
