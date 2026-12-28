import { expect, test } from '@playwright/test';
import { NOTICES_API, SUPPORT_API } from '../src/lib/core/payments/payments-api.ts';
import { NOTICE_SEEN_API } from '../src/lib/core/protocol/account/notices.ts';
import { listedAdmin, signIn } from './admin.ts';
import { demoRoom, enter, join } from './demo-room.ts';
import { sayAdult } from './friends.ts';
import { openPlayers, playerRow } from './players.ts';
import { menuAt, goTo } from './shell.ts';
import { openTab } from './tabs.ts';

// The Support page (plan M196; Trevor, 2026-12-24). Admins only until everything it
// promises works (core/payments/support.ts `SUPPORT_OPEN`).

test('an admin supports the app once and has it back, and nobody else sees it yet', async ({
	page,
	request
}, testInfo) => {
	// It opens nine pages, too many for the usual limit on a slow runner.
	test.setTimeout(60_000);
	await page.goto('/support-us');
	await expect(page.getByText("You can't support the app here yet.")).toBeVisible();
	await expect((await menuAt(page, 'App')).getByRole('link', { name: 'Support us' })).toHaveCount(
		0
	);

	// Its own account on a retry: the first one may hold a thank-you that covers the menu.
	await signIn(page, listedAdmin(testInfo, testInfo.retry ? 26 : 21));
	await goTo(page, 'Alpha', 'Support Us');
	await expect(page).toHaveURL(/\/support-us$/);
	const other = page.getByRole('textbox', { name: 'Another amount, one time only' });
	// Monthly support is one of the offered amounts.
	await expect(other).toBeDisabled();
	await expect(page.getByRole('button', { name: 'Support with $25 a month' })).toBeEnabled();
	await page.getByRole('radiogroup', { name: 'Amount' }).getByText('$50').click();
	await expect(page.getByRole('button', { name: 'Support with $50 a month' })).toBeVisible();

	await page.getByRole('radiogroup', { name: 'How often' }).getByText('One time').click();
	await other.fill('80');
	await expect(page.getByRole('button', { name: 'Support with $80 once' })).toBeDisabled();
	await other.fill('60');
	const pay = page.getByRole('button', { name: 'Support with $60 once' });
	await expect(page.getByText('gets you 12 months of Pro')).toBeVisible();

	const back = page.waitForURL(/#thanks\//);
	await pay.click();
	await sayAdult(page);
	await back;
	const gift = page.url().split('#thanks/')[1];
	await expect(page.getByText('Thank you! Your Pro starts')).toBeVisible();
	const notice = await request.post(`${NOTICES_API}practice-test`, {
		headers: { 'Practice-Signature': 'practice' },
		data: { gift }
	});
	expect(notice.status()).toBe(204);
	await page.goto('/account');
	const thanks = page.getByRole('dialog', { name: 'Thank you for supporting us' });
	await expect(thanks).toContainText('1 year');
	// Leaving before the server hears Done brings the notice back over the next screen.
	const heard = page.waitForResponse((response) => response.url().endsWith(NOTICE_SEEN_API));
	await thanks.getByRole('button', { name: 'Done' }).click();
	await heard;
	await expect(page.getByTestId('account-plan')).toContainText('for supporting the app');

	// Their name goes on the Credits page only once they type it.
	await page.goto('/profile');
	await expect(page.getByTestId('credits-name')).toHaveText('None');
	await page.getByRole('button', { name: 'Edit your Credits page name' }).click();
	const naming = page.getByRole('dialog', { name: 'Name on the Credits page' });
	await expect(naming.getByLabel('Name', { exact: true })).toHaveValue('');
	const shown = `Table ${testInfo.project.name} ${testInfo.retry}`;
	await naming.getByLabel('Name', { exact: true }).fill(shown);
	await naming.getByRole('button', { name: 'Show this name' }).click();
	await expect(page.getByTestId('credits-name')).toHaveText(shown);
	await page.goto('/credits');
	await expect(page.getByRole('main').getByRole('listitem').getByText(shown)).toBeVisible();

	// It can be had back, like any payment, and the name goes with it.
	await page.goto('/account');
	await page.getByRole('button', { name: 'Gifts' }).click();
	const list = page.getByTestId('gifts-given');
	await expect(list).toContainText('$60.00');
	await list.getByRole('button', { name: 'Refund your support' }).first().click();
	await page
		.getByRole('alertdialog', { name: 'Refund your support?' })
		.getByRole('button', { name: 'Confirm' })
		.click();
	await expect(list).toContainText('Refunded');
	await page.goto('/credits');
	await page
		.getByRole('dialog', { name: 'The Pro you got for supporting us has ended' })
		.getByRole('button', { name: 'Done' })
		.click();
	await expect(page.getByRole('button', { name: /^Supporters/ })).toBeVisible();
	await expect(page.getByText(shown)).toHaveCount(0);
});

test('Plans points an admin on to the Support page', async ({ page }, testInfo) => {
	await page.goto('/plans');
	await signIn(page, listedAdmin(testInfo, 22));
	await goTo(page, 'Alpha', 'Plans');
	await page.getByRole('link', { name: 'Want to give more?' }).click();
	await expect(page).toHaveURL(/\/support-us$/);
});

test('a Supporter shows a gold band over their seat, once they turn it on', async ({
	browser,
	page,
	request
}, testInfo) => {
	// Three devices and a payment take most of the usual time even on a fast computer.
	test.slow();
	const { use } = testInfo.project;
	const board = await (await browser.newContext(use)).newPage();
	const code = await demoRoom(board);
	await page.goto('/account');
	await signIn(page, listedAdmin(testInfo, 25));
	// Paid for as in the first test, without the screens.
	const gift = await page.evaluate(async (api) => {
		const send = (path: string, method: string, body: object) =>
			fetch(path, {
				method,
				headers: { 'Content-Type': 'application/json' },
				body: JSON.stringify(body)
			});
		await send('/api/account/adult', 'PUT', { adult: true });
		const paying = (await (await send(api, 'POST', { amount: 500 })).json()) as { url: string };
		return paying.url.split('#thanks/')[1];
	}, SUPPORT_API);
	const notice = await request.post(`${NOTICES_API}practice-test`, {
		headers: { 'Practice-Signature': 'practice' },
		data: { gift }
	});
	expect(notice.status()).toBe(204);

	await page.goto('/profile');
	await page
		.getByRole('dialog', { name: 'Thank you for supporting us' })
		.getByRole('button', { name: 'Done' })
		.click();
	const own = page.getByTestId('profile-preview').getByTestId('plan-mark-band');
	const show = page.getByRole('checkbox', { name: 'Show it by my name' });
	await expect(show).toBeEnabled();
	// A retry signs in to the same account, where the first try may have turned it on.
	if (testInfo.retry && (await show.isChecked()))
		await page.getByText('Show it by my name', { exact: true }).click();
	await expect(show).not.toBeChecked();
	await expect(own).toHaveCount(0);
	await page.getByText('Show it by my name', { exact: true }).click();
	await expect(show).toBeChecked();
	await expect(own).toHaveText('SUPPORTER');

	// Someone who only calls themselves one has the words in their name, and no band.
	await enter(page, code, 'Ana');
	const ben = await join(browser, use, code, 'Ben');
	const seat = board.locator('[data-testid="seat"][aria-label*=": Ana,"]');
	await expect(seat.getByTestId('plan-mark-band')).toHaveText('SUPPORTER');
	await expect(seat).toHaveAttribute('aria-label', /Supporter/);
	await expect(board.getByTestId('plan-mark-band')).toHaveCount(1);
	const row = playerRow(await openPlayers(board), 'Ana');
	await expect(row.getByTestId('plan-mark')).toHaveText('Supporter');
	await openTab(ben, 'Grim');
	const seen = ben.getByTestId('grim-seat').filter({ hasText: 'Ana' });
	await expect(seen.getByTestId('plan-mark-band')).toHaveText('SUPPORTER');
});
