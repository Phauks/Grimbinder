import { expect, type Browser, type Page, type TestInfo } from '@playwright/test';
import { chooseGame } from './new-game.ts';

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
	const code = page.getByTestId(`${route}-code`);
	await expect(code).toHaveText(/^\d{3} \d{3}$/);
	await joinAs(page, route, 'Alex');
	return (await code.textContent())!.replace(/\s/g, '');
}

async function joinAs(phone: Page, route: string, name: string): Promise<void> {
	await phone.getByRole('textbox', { name: 'Your name' }).fill(name);
	await phone.getByRole('button', { name: 'Join', exact: true }).tap();
	await expect(phone.getByTestId(`${route}-lobby`)).toContainText(name);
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

/** Each player votes on their own phone for the player named. */
export async function vote(phone: Page, route: string, name: string): Promise<void> {
	await expect(phone.getByTestId(route)).toHaveAttribute('data-phase', 'day');
	await phone.locator('[data-testid^="table-seat-"]').filter({ hasText: name }).tap();
	await phone.getByTestId('vote').tap();
}
