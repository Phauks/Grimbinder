import { expect, test } from '@playwright/test';
import { listedAdmin, signIn } from './admin.ts';
import { accountMade, newUsername } from './sign-in.ts';
import { goTo, menuAt, openMenu } from './shell.ts';
import { crampedTables } from './tables.ts';

test('a report sent signed out reaches the inbox, where it can be triaged and deleted', async ({
	page
}, testInfo) => {
	const title = `Problem ${Date.now()}`;
	await page.goto('/security-and-rules');
	await page.getByRole('button', { name: 'Report a security problem' }).tap();
	const form = page.getByRole('dialog', { name: 'Report' });

	// Nothing is sent until Send, which waits for a title and a description.
	const send = form.getByRole('button', { name: 'Confirm' });
	await expect(send).toBeDisabled();
	// Only what is for Reports: anything asked of the app has the Feedback window.
	await form.getByRole('combobox', { name: 'Kind' }).tap();
	await expect(page.getByRole('option')).toHaveText([
		'Harmful or private content',
		'Security problem',
		'Workshop item',
		'Word stopped by mistake'
	]);
	await page.getByRole('option', { name: 'Security problem' }).tap();
	await form.getByRole('textbox', { name: 'Title' }).fill(title);
	await form.getByRole('textbox', { name: 'Description' }).fill('Anyone can read my notes.');
	// What goes with it is listed before sending.
	await form.getByRole('button', { name: 'See what’s sent' }).tap();
	await expect(form).toContainText('Build');
	expect((await send.boundingBox())!.height).toBeGreaterThanOrEqual(44);
	await send.tap();
	await expect(form.getByTestId('report-sent')).toHaveText(/^Sent as report #\d+\.$/);
	await form.getByRole('button', { name: 'Close' }).last().tap();

	// Signed out, the inbox only offers to sign in; there is no admin key (Trevor, 2026-10-22).
	await page.goto('/reports');
	await expect(page).toHaveURL(/\/sign-in#\/reports$/);
	await expect(page.getByText('Sign in to read reports.')).toBeVisible();
	await expect(page.getByLabel('Admin key')).toHaveCount(0);
	await signIn(page, listedAdmin(testInfo, 1));
	await page.goto('/reports');

	const tabs = page.getByRole('tablist', { name: 'Which reports' });
	// One table: every column filters (Trevor, 2026-10-18); a tap anywhere on a row opens it.
	const table = page.getByTestId('reports');
	const row = table.locator('tr', { hasText: title });
	await expect(row).toBeVisible();
	await row.getByRole('button', { name: title }).tap();
	const report = page.getByRole('dialog', { name: new RegExp(title) });
	await expect(report).toContainText('Anyone can read my notes.');
	// Sent signed out: no account to show.
	await expect(report).toContainText('Signed out');
	await report.getByRole('combobox', { name: 'Status' }).tap();
	// The usual work flow (Trevor, 2026-10-27): New, To do, In progress, Done, Won't fix.
	await expect(page.getByRole('option')).toHaveText([
		'New',
		'To do',
		'In progress',
		'Done',
		"Won't fix"
	]);
	await page.getByRole('option', { name: 'In progress' }).tap();
	await report.getByRole('button', { name: 'Close' }).first().tap();
	// The list starts with no filter on (Trevor, 2026-10-27), so it stays, now In progress.
	await expect(report).toBeHidden();
	await expect(row).toBeVisible();
	await expect(table.getByRole('button', { name: 'Filters (1 set)' })).toHaveCount(0);

	// Still an admin after a reload.
	await page.reload();
	await expect(table).toBeVisible();
	await expect(table.getByRole('button', { name: 'Filters (1 set)' })).toHaveCount(0);

	// Trevor, 2026-11-16: a second screen for finished reports, "closed, not finished". Done
	// moves it from its tab to Closed; delete confirms first.
	await row.getByRole('button', { name: title }).tap();
	await report.getByRole('combobox', { name: 'Status' }).tap();
	await page.getByRole('option', { name: 'Done' }).tap();
	await report.getByRole('button', { name: 'Close' }).first().tap();
	await expect(row).toBeHidden();
	await tabs.getByRole('tab', { name: /^Closed/ }).tap();
	await expect(row).toContainText('Done');
	await row.getByRole('button', { name: title }).tap();
	await page.getByRole('button', { name: 'Delete report' }).tap();
	await page.getByRole('alertdialog').getByRole('button', { name: 'Confirm' }).tap();
	await expect(row).toBeHidden();
});

test('reading reports signed out is refused', async ({ request }) => {
	expect((await request.get('/api/reports')).status()).toBe(404);
	const bad = await request.post('/api/reports', { data: { kind: 'spam', title: 'x', body: 'y' } });
	expect(bad.status()).toBe(400);
});

test('an account in ADMIN_EMAILS is an admin, with nothing to manage on Reports', async ({
	page
}, testInfo) => {
	// Admin is inherent by user type (Trevor, 2026-10-22): no Admins list, no Only mine.
	await signIn(page, listedAdmin(testInfo, 2));
	await expect(page.getByTestId('account-plan-name')).toHaveText('Free Forever');
	await expect(page.getByTestId('account-role')).toHaveText('Admin');
	// Admins have Reports in the menu (Trevor, 2026-10-18).
	await goTo(page, 'Admin', 'Reports');
	await expect(page).toHaveURL(/\/reports$/);
	await expect(page.getByTestId('reports')).toBeVisible();
	await expect(page.getByRole('button', { name: 'Admins' })).toHaveCount(0);
	await expect(page.getByText('Only mine', { exact: true })).toHaveCount(0);
	// The old admin list API is gone.
	expect((await page.request.get('/api/reports/admins')).status()).toBe(404);
});

// Trevor picked it from the admin review (2026-12-22): safety reports apart, with the time left and
// what each is about.
test('a report of harm waits on Open with its time left, and opens the account it is about', async ({
	page
}, testInfo) => {
	const username = newUsername();
	await page.goto('/account');
	await accountMade(page, `reported-${Date.now()}@example.com`, username);
	await signIn(page, listedAdmin(testInfo, 3));
	const title = `Harm ${Date.now()}`;
	const sent = await page.request.post('/api/reports', {
		data: {
			kind: 'removal',
			rule: 'intimate',
			title,
			body: 'A picture of me',
			about: { kind: 'account', id: username }
		}
	});
	const { id } = (await sent.json()) as { id: number };

	await page.goto('/reports');
	const tabs = page.getByRole('tablist', { name: 'Which reports' });
	await expect(tabs.getByRole('tab', { name: /^Open/ })).toHaveAttribute('aria-selected', 'true');
	const row = page.getByTestId('reports').locator('tr', { hasText: title });
	await expect(row).toContainText(`Account: ${username}`);
	await expect(row).toContainText('47 hours');
	expect(await crampedTables(page)).toEqual([]);
	await tabs.getByRole('tab', { name: /^Closed/ }).tap();
	expect(await crampedTables(page)).toEqual([]);

	// A tab picked while the list is still on its way stays picked once it arrives.
	let release = () => {};
	const held = new Promise<void>((done) => (release = done));
	await page.route('**/api/reports', async (route) => {
		await held;
		await route.continue();
	});
	await page.reload();
	await tabs.getByRole('tab', { name: /^Closed/ }).tap();
	release();
	await expect(tabs.getByRole('tab', { name: /^Open/ })).toContainText(/[1-9]/);
	await expect(tabs.getByRole('tab', { name: /^Closed/ })).toHaveAttribute('aria-selected', 'true');
	const menu = await menuAt(page, 'Admin');
	await expect(menu.getByTestId('reports-count')).toHaveText(/[1-9]/);

	// The link in the admins' email opens the report, and it opens the account.
	await page.goto('/');
	await page.goto(`/reports#${id}`);
	const report = page.getByRole('dialog', { name: new RegExp(title) });
	await expect(report).toContainText('Intimate pictures without consent');
	const about = report.getByTestId('report-about');
	await expect(about).toContainText('No earlier reports');
	await about.getByRole('link', { name: 'Account' }).tap();
	await expect(page.getByTestId('admin-account-username')).toHaveText(username);
	await expect(page.getByTestId('admin-account-role')).toHaveText('None');
	await expect(page.getByTestId('admin-account-plan')).toHaveText('Free Forever');
});

test('a signed-in account that is not an admin reads its own reports alone', async ({
	page,
	browser
}) => {
	const title = `Signed in ${Date.now()}`;
	await signIn(page, `sender-${Date.now()}@example.com`);
	await page.goto('/security-and-rules');
	await page.getByRole('button', { name: 'Report a security problem' }).tap();
	const form = page.getByRole('dialog', { name: 'Report' });
	await form.getByRole('textbox', { name: 'Title' }).fill(title);
	await form.getByRole('textbox', { name: 'Description' }).fill('The bag forgets the Impostor.');
	await form.getByRole('textbox', { name: 'Contact (optional)' }).fill('sender on Discord');
	await form.getByRole('button', { name: 'Confirm' }).tap();
	await expect(form.getByTestId('report-sent')).toBeVisible();

	// Another account, not an admin: no Reports in the menu, but Account settings opens them.
	const other = await browser.newContext();
	const reader = await other.newPage();
	await signIn(reader, `reader-${Date.now()}@example.com`);
	await expect(reader.getByTestId('account-plan-name')).toHaveText('Free Forever');
	await expect(reader.getByTestId('account-role')).toHaveCount(0);
	const menu = await openMenu(reader);
	await expect(menu.getByRole('tab', { name: 'You' })).toBeVisible();
	await expect(menu.getByRole('tab', { name: 'Admin' })).toHaveCount(0);
	await reader.keyboard.press('Escape');
	await expect(menu).toBeHidden();
	await reader.getByRole('button', { name: 'Reports', exact: true }).tap();
	await expect(reader).toHaveURL(/\/reports$/);
	await expect(reader.getByText('No reports')).toBeVisible();
	await expect(reader.getByText(title)).toHaveCount(0);
	await other.close();

	// The sender sees it with what it was sent with; triage is for admins.
	await page.goto('/reports');
	const mine = page.getByTestId('reports').locator('tr', { hasText: title });
	await mine.getByRole('button', { name: title }).tap();
	const report = page.getByRole('dialog', { name: new RegExp(title) });
	await expect(report).toContainText('sender on Discord');
	await expect(report.getByRole('combobox', { name: 'Status' })).toBeDisabled();
	await expect(report.getByRole('button', { name: 'Delete report' })).toBeDisabled();
});

test('reports copy and download as Markdown, to hand off @data-check', async ({
	page,
	context
}) => {
	// Trevor, 2026-10-27: export reports to hand them off; "Just copy" and download.
	await context.grantPermissions(['clipboard-read', 'clipboard-write']);
	const title = `Export ${Date.now()}`;
	await signIn(page, `export-${Date.now()}@example.com`);
	await page.goto('/security-and-rules');
	await page.getByRole('button', { name: 'Report a security problem' }).tap();
	const form = page.getByRole('dialog', { name: 'Report' });
	await form.getByRole('textbox', { name: 'Title' }).fill(title);
	await form.getByRole('textbox', { name: 'Description' }).fill('The bag forgets the Impostor.');
	await form.getByRole('button', { name: 'Confirm' }).tap();
	await expect(form.getByTestId('report-sent')).toBeVisible();

	await page.goto('/reports');
	const row = page.getByTestId('reports').locator('tr', { hasText: title });
	await row.getByRole('button', { name: title }).tap();
	const report = page.getByRole('dialog', { name: new RegExp(title) });
	await report.getByRole('button', { name: 'Copy', exact: true }).tap();
	await expect
		.poll(() => page.evaluate(() => navigator.clipboard.readText()))
		.toMatch(new RegExp(`^## #\\d+ ${title}\\n`));
	const copied = await page.evaluate(() => navigator.clipboard.readText());
	// Its own report, so what it was sent with is there.
	expect(copied).toContain('The bag forgets the Impostor.');
	expect(copied).toContain('- Build: ');
	expect(copied).toContain('- Device: ');
	// Each report also downloads on its own (Trevor, 2026-10-27).
	const [one] = await Promise.all([
		page.waitForEvent('download'),
		report.getByRole('button', { name: 'Download', exact: true }).tap()
	]);
	expect(one.suggestedFilename()).toMatch(/^report-\d+\.md$/);
	const oneFile = await (await import('node:fs/promises')).readFile(await one.path(), 'utf8');
	expect(oneFile).toBe(`${copied}\n`);
	await report.getByRole('button', { name: 'Close' }).first().tap();

	const [download] = await Promise.all([
		page.waitForEvent('download'),
		page.getByRole('button', { name: 'Download shown reports' }).tap()
	]);
	expect(download.suggestedFilename()).toMatch(/^reports-\d{4}-\d{2}-\d{2}\.md$/);
	const file = await (await import('node:fs/promises')).readFile(await download.path(), 'utf8');
	expect(file).toMatch(/^# Reports \(\d+\), /);
	expect(file).toContain(`${title}\n`);
});
