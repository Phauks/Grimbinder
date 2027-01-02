import { expect, type Browser, type Page, type TestInfo } from '@playwright/test';

const NAME_KEY = 'grim-games-room-name';

export async function named(page: Page, name: string): Promise<Page> {
	await page.addInitScript(
		([key, value]) => localStorage.setItem(key, JSON.stringify(value)),
		[NAME_KEY, name]
	);
	return page;
}

/** Opens this device's Room from Home, and reads its code. */
export async function openRoom(page: Page, name: string): Promise<string> {
	await named(page, name);
	await page.goto('/');
	await page.getByRole('main').getByRole('link', { name: 'Create room' }).tap();
	await expect(page).toHaveURL(/\/room$/);
	const code = page.getByTestId('room-code').first();
	await expect(code).toHaveText(/^\s*\d{3} \d{3}\s*$/);
	await expect(page.getByTestId('room-status')).toHaveText('1 person');
	return (await code.textContent())!.replace(/\s/g, '');
}

export async function joins(
	browser: Browser,
	testInfo: TestInfo,
	code: string,
	name: string,
	/** What its page needs before it opens, such as a call service. */
	ready?: (page: Page) => Promise<unknown>
): Promise<Page> {
	const context = await browser.newContext({ ...testInfo.project.use });
	const phone = await named(await context.newPage(), name);
	await ready?.(phone);
	await phone.goto(`/join/${code}`);
	await expect(phone).toHaveURL(new RegExp(`/room#${code}$`));
	return phone;
}
