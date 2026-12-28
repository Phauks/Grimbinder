/** A Workshop item that two people work on, and its shared draft in the Game designer. */
import {
	expect,
	type Browser,
	type BrowserContextOptions,
	type Page,
	type TestInfo
} from '@playwright/test';
import { workshopChecksum } from '../src/lib/core/workshop/workshop.ts';
import { signedIn } from './friends.ts';

export async function post(page: Page, path: string, data: Record<string, unknown>) {
	const headers = { Origin: new URL(page.url()).origin };
	const response = await page.request.post(path, { data, headers });
	expect(response.ok(), await response.text()).toBe(true);
	return (await response.json()) as Record<string, unknown>;
}

/** An item two people work on, each in a browser of their own. */
export async function sharedItem(
	browser: Browser,
	testInfo: TestInfo,
	options?: BrowserContextOptions
) {
	const owner = await signedIn(browser, 'owner', options);
	const helper = await signedIn(browser, 'helper', options);
	const name = `Quiet Hour ${testInfo.project.name} ${Date.now().toString(36)}`;
	const file = {
		kind: 'special-rule',
		format: 2,
		id: 'quiet-hour',
		name,
		games: [{ id: 'wildheart-last-orders', version: 1 }],
		sources: [],
		setup: { text: ['No talking at night.', 'No notes at night.'] }
	};
	const { id } = await post(owner.page, '/api/workshop/publish', {
		kind: 'special-rule',
		name,
		about: 'No talking at night.',
		game: 'wildheart-last-orders',
		tags: [],
		notes: 'First version.',
		access: 'everyone',
		needs: [],
		ai: [],
		file,
		checksum: await workshopChecksum(file, undefined)
	});
	await post(owner.page, `/api/workshop/items/${id as string}/people`, {
		action: 'invite',
		name: helper.username
	});
	await post(helper.page, '/api/workshop/invitations', { accept: true, item: id });
	return { owner, helper, id: id as string, name };
}

export async function editTogether(page: Page, id: string, name: string) {
	await page.goto(`/workshop/${id}`);
	await page.getByRole('button', { name: 'Edit together' }).tap();
	const asked = page.getByRole('alertdialog', { name: `Edit ${name} together?` });
	await asked.getByRole('button', { name: 'Confirm' }).tap();
	await expect(page.getByTestId('editing-now')).toBeVisible();
	return page.getByTestId('game-designer');
}
