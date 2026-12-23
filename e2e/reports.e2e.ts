import { itemAction } from './library-actions.ts';
import { expect, test } from '@playwright/test';
import { listedAdmin, signIn } from './admin.ts';
import { accountMade, newUsername } from './sign-in.ts';
import { APP_NAME } from '../src/lib/core/brand.ts';
import { pickScript, toBoard } from './new-game.ts';
import { menuButton, theMenu } from './shell.ts';
import { crampedTables, openFilter } from './tables.ts';

test('a report sent from the menu reaches the inbox, where it can be triaged and deleted', async ({
	page
}, testInfo) => {
	const title = `Enhancement ${Date.now()}`;
	await page.goto('/');
	await (await theMenu(page)).getByRole('button', { name: 'Submit feedback' }).tap();
	const form = page.getByRole('dialog', { name: 'Report' });

	// Nothing is sent until Send, which waits for a title and a description.
	const send = form.getByRole('button', { name: 'Confirm' });
	await expect(send).toBeDisabled();
	await form.getByRole('combobox', { name: 'Kind' }).tap();
	await page.getByRole('option', { name: 'Enhancement request' }).tap();
	await form.getByRole('textbox', { name: 'Title' }).fill(title);
	await form.getByRole('textbox', { name: 'Description' }).fill('Show the night order on phones.');
	// What goes with it is listed before sending.
	await form.getByRole('button', { name: 'Metadata' }).tap();
	await expect(form).toContainText('Build');
	expect((await send.boundingBox())!.height).toBeGreaterThanOrEqual(44);
	await send.tap();
	await expect(form.getByTestId('report-sent')).toHaveText(/^Sent as report #\d+\.$/);
	await form.getByRole('button', { name: 'Close' }).last().tap();

	// Signed out, the inbox only offers to sign in; there is no admin key (Trevor, 2026-10-22).
	await page.goto('/reports');
	// Refresh is there before signing in, disabled, so nothing moves; Admins is only for admins.
	await expect(page.getByRole('button', { name: 'Refresh' })).toBeDisabled();
	await expect(page.getByRole('button', { name: 'Admins' })).toBeHidden();
	await expect(page.getByLabel('Admin key')).toHaveCount(0);
	await page.getByRole('main').getByRole('button', { name: 'Sign in' }).tap();
	await expect(page).toHaveURL(/\/account$/);
	await signIn(page, listedAdmin(testInfo, 1));
	await page.goto('/reports');

	// An admin starts on Safety while any wait there, as other tests' reports may.
	const tabs = page.getByRole('tablist', { name: 'Which reports' });
	const feedback = tabs.getByRole('tab', { name: /^Feedback/ });
	await feedback.tap();
	// One table: every column filters (Trevor, 2026-10-18); a tap anywhere on a row opens it.
	const table = page.getByTestId('reports');
	const row = table.locator('tr', { hasText: title });
	await expect(row).toContainText('Enhancement request');
	// Sent signed out: no account to show.
	await expect(row).toContainText('Signed out');
	await row.getByRole('button', { name: title }).tap();
	const report = page.getByRole('dialog', { name: new RegExp(title) });
	await expect(report).toContainText('Show the night order on phones.');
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
	await expect(row).toContainText('In progress');
	await expect(table.getByRole('button', { name: 'Filters (1 set)' })).toHaveCount(0);
	const status = await openFilter(table, 'Status');
	await status.getByLabel('In progress').check();
	await expect(table.getByRole('button', { name: 'Filters (1 set)' })).toBeVisible();
	await status.getByRole('button', { name: 'Close' }).tap();
	await expect(row).toBeVisible();

	// Still an admin after a reload, with no filter on again.
	await page.reload();
	await feedback.tap();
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
	await expect(page.getByTestId('account-type')).toHaveText('Admin');
	// Admins have Reports in the menu (Trevor, 2026-10-18).
	await menuButton(page).tap();
	await page.getByRole('dialog', { name: APP_NAME }).getByRole('link', { name: 'Reports' }).tap();
	await expect(page).toHaveURL(/\/reports$/);
	await expect(page.getByTestId('reports')).toBeVisible();
	await expect(page.getByRole('button', { name: 'Admins' })).toHaveCount(0);
	await expect(page.getByText('Only mine', { exact: true })).toHaveCount(0);
	// The old admin list API is gone.
	expect((await page.request.get('/api/reports/admins')).status()).toBe(404);
});

// Trevor picked it from the admin review (2026-12-22): safety reports apart, with the time left and
// what each is about.
test('a report of harm waits on Safety with its time left, and opens the account it is about', async ({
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
	await expect(tabs.getByRole('tab', { name: /^Safety/ })).toHaveAttribute('aria-selected', 'true');
	const row = page.getByTestId('reports').locator('tr', { hasText: title });
	await expect(row).toContainText(`Account: ${username}`);
	await expect(row).toContainText('47 hours');
	expect(await crampedTables(page)).toEqual([]);
	await tabs.getByRole('tab', { name: /^Feedback/ }).tap();
	expect(await crampedTables(page)).toEqual([]);

	// A tab picked while the list is still on its way stays picked once it arrives.
	let release = () => {};
	const held = new Promise<void>((done) => (release = done));
	await page.route('**/api/reports', async (route) => {
		await held;
		await route.continue();
	});
	await page.reload();
	await tabs.getByRole('tab', { name: /^Feedback/ }).tap();
	release();
	await expect(tabs.getByRole('tab', { name: /^Safety/ })).toContainText(/[1-9]/);
	await expect(tabs.getByRole('tab', { name: /^Feedback/ })).toHaveAttribute(
		'aria-selected',
		'true'
	);
	await menuButton(page).tap();
	const menu = page.getByRole('dialog', { name: APP_NAME });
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
});

test('a signed-in account that is not an admin reads reports but cannot triage them', async ({
	page,
	browser
}) => {
	// Sent while signed in: stored with the account (Trevor, 2026-10-19: filter by user).
	const sender = `sender-${Date.now()}@example.com`;
	const username = newUsername();
	const title = `Signed in ${Date.now()}`;
	await signIn(page, sender, username);
	await page.goto('/');
	await (await theMenu(page)).getByRole('button', { name: 'Submit feedback' }).tap();
	const form = page.getByRole('dialog', { name: 'Report' });
	await form.getByRole('textbox', { name: 'Title' }).fill(title);
	await form.getByRole('textbox', { name: 'Description' }).fill('The bag forgets the Drunk.');
	await form.getByRole('textbox', { name: 'Contact (optional)' }).fill('sender on Discord');
	await form.getByRole('button', { name: 'Confirm' }).tap();
	await expect(form.getByTestId('report-sent')).toBeVisible();
	await form.getByRole('button', { name: 'Close' }).last().tap();

	// Another account, not an admin: no Reports in the menu, but Account settings opens them.
	const other = await browser.newContext();
	const reader = await other.newPage();
	await signIn(reader, `reader-${Date.now()}@example.com`);
	await expect(reader.getByTestId('account-type')).toHaveText('User');
	await menuButton(reader).tap();
	const menu = reader.getByRole('dialog', { name: APP_NAME });
	await expect(menu.getByRole('link', { name: 'Library' })).toBeVisible();
	await expect(menu.getByRole('link', { name: 'Reports' })).toHaveCount(0);
	await expect(menu.getByRole('list', { name: 'Admin' })).toHaveCount(0);
	await reader.keyboard.press('Escape');
	await expect(menu).toBeHidden();
	await reader.getByRole('button', { name: 'Reports', exact: true }).tap();
	await expect(reader).toHaveURL(/\/reports$/);

	const table = reader.getByTestId('reports');
	const row = table.locator('tr', { hasText: title });
	await expect(row).toContainText(username);
	// Reports sent signed out are for admins only.
	await expect(table).not.toContainText('Signed out');
	// What it was sent with stays with its sender and the admins; triage is for admins.
	await row.getByRole('button', { name: title }).tap();
	const report = reader.getByRole('dialog', { name: new RegExp(title) });
	await expect(report).toContainText('The bag forgets the Drunk.');
	await expect(report).not.toContainText('sender on Discord');
	await expect(report.getByRole('combobox', { name: 'Status' })).toBeDisabled();
	await expect(report.getByRole('button', { name: 'Delete report' })).toBeDisabled();
	await report.getByRole('button', { name: 'Close' }).first().tap();
	await expect(reader.getByRole('button', { name: 'Admins' })).toHaveCount(0);
	// Yourself as the reporter: the Reporter column filters (Trevor, 2026-10-22).
	await (await openFilter(table, 'Reporter')).getByRole('button', { name: 'Close' }).tap();
	expect((await reader.request.get('/api/reports/admins')).status()).toBe(404);
	expect(
		(
			await reader.request.patch('/api/reports/1', {
				data: { status: 'done' },
				headers: { Origin: new URL(reader.url()).origin }
			})
		).status()
	).toBe(404);
	await other.close();

	// The sender sees it with what it was sent with.
	await page.goto('/reports');
	const mine = page.getByTestId('reports').locator('tr', { hasText: title });
	await mine.getByRole('button', { name: title }).tap();
	await expect(page.getByRole('dialog', { name: new RegExp(title) })).toContainText(
		'sender on Discord'
	);
});

test('a report sent from the board carries its script, for its sender and the admins to open', async ({
	page
}) => {
	// Trevor, 2026-10-22: "if submitting report from a script, we should include the script".
	const title = `From a script ${Date.now()}`;
	await signIn(page, `scripted-${Date.now()}@example.com`);
	await page.goto('/new');
	await pickScript(page, 'Trouble Brewing');
	await page.getByRole('button', { name: 'Create game' }).tap();
	await toBoard(page);
	await expect(page.getByTestId('seat')).toHaveCount(8);
	await (await theMenu(page)).getByRole('button', { name: 'Submit feedback' }).tap();

	const form = page.getByRole('dialog', { name: 'Report' });
	await form.getByRole('textbox', { name: 'Title' }).fill(title);
	await form.getByRole('textbox', { name: 'Description' }).fill('The Chef counts wrong.');
	await expect(form.getByLabel('Include the script')).toBeChecked();
	await form.getByRole('button', { name: 'Metadata' }).tap();
	await expect(form.getByTestId('report-script')).toHaveText('Trouble Brewing');
	await form.getByRole('button', { name: 'Confirm' }).tap();
	await expect(form.getByTestId('report-sent')).toBeVisible();
	await form.getByRole('button', { name: 'Close' }).last().tap();

	// Its sender opens the script from the report, as its JSON; the game itself never goes.
	await page.goto('/reports');
	const row = page.getByTestId('reports').locator('tr', { hasText: title });
	await row.getByRole('button', { name: title }).tap();
	const report = page.getByRole('dialog', { name: new RegExp(title) });
	await report.getByRole('button', { name: 'Trouble Brewing' }).tap();
	const json = page.getByRole('dialog', { name: 'Trouble Brewing' });
	await expect(json).toContainText('washerwoman');
	await expect(json).not.toContainText('Seat');
});

test('a report sent mid-game can carry the game, which opens as a copy to step through', async ({
	page
}) => {
	// Trevor, 2026-10-30: "allow sending the file, even if mid-game. so we can exactly walk through".
	const title = `With the game ${Date.now()}`;
	await signIn(page, `gamefile-${Date.now()}@example.com`);
	await page.goto('/new');
	await pickScript(page, 'Trouble Brewing');
	await page.getByRole('button', { name: 'Create game' }).tap();
	await toBoard(page);
	await expect(page.getByTestId('seat')).toHaveCount(8);
	const sentFrom = page.url();
	await (await theMenu(page)).getByRole('button', { name: 'Submit feedback' }).tap();

	const form = page.getByRole('dialog', { name: 'Report' });
	await form.getByRole('textbox', { name: 'Title' }).fill(title);
	await form.getByRole('textbox', { name: 'Description' }).fill('The Chef counts wrong.');
	// It holds the players' names and notes, so it goes only when turned on.
	const include = form.getByLabel('Include this game');
	await expect(include).not.toBeChecked();
	// The whole row is the switch's tap target.
	await form.getByText('Include this game', { exact: true }).tap();
	await expect(include).toBeChecked();
	await form.getByRole('button', { name: 'Metadata' }).tap();
	await expect(form.getByTestId('report-game')).toHaveText('Trouble Brewing');
	await form.getByRole('button', { name: 'Confirm' }).tap();
	await expect(form.getByTestId('report-sent')).toBeVisible();
	await form.getByRole('button', { name: 'Close' }).last().tap();

	// Its sender (and the admins) open it as a game of their own, never replacing the original.
	await page.goto('/reports');
	const row = page.getByTestId('reports').locator('tr', { hasText: title });
	await row.getByRole('button', { name: title }).tap();
	const report = page.getByRole('dialog', { name: new RegExp(title) });
	const actions = report.getByTestId('report-game-actions');
	await expect(actions.getByRole('button', { name: 'Download game' })).toBeVisible();
	await actions.getByRole('button', { name: 'Open game' }).tap();
	await expect(page).toHaveURL(/\/game\/[^/#]+$/);
	expect(page.url()).not.toBe(sentFrom);
	await expect(page.getByTestId('seat')).toHaveCount(8);
});

test('the Library script popup has Submit feedback, and the player view reports its script', async ({
	page
}) => {
	// Trevor, 2026-10-23: "add report button to those screens" (their script covers the footer).
	const script = [{ id: '_meta', name: 'Storm Front', author: 'Trevor' }, 'washerwoman', 'imp'];
	await page.goto('/library');
	await page.getByLabel('Script file').setInputFiles({
		name: 'storm-front.json',
		mimeType: 'application/json',
		buffer: Buffer.from(JSON.stringify(script))
	});
	const pane = page.getByRole('dialog', { name: 'Storm Front' });
	const report = await itemAction(pane, 'Submit feedback');
	expect((await report.boundingBox())!.height).toBeGreaterThanOrEqual(44);
	await report.tap();
	const form = page.getByRole('dialog', { name: 'Report' });
	// A script or data report, titled with the script, the script going with it.
	await expect(form.getByRole('textbox', { name: 'Title' })).toHaveValue('Storm Front: ');
	await expect(form.getByRole('combobox', { name: 'Kind' })).toContainText(
		'Script or data problem'
	);
	await form.getByRole('button', { name: 'Metadata' }).tap();
	await expect(form.getByTestId('report-script')).toHaveText('Storm Front');
	await form.getByRole('button', { name: 'Cancel' }).tap();

	// The player view needs none of its own: the menu's Submit feedback takes its script too.
	await page.goto('/play');
	await expect(page.getByRole('main').getByRole('button', { name: 'Submit feedback' })).toHaveCount(
		0
	);
	await (await theMenu(page)).getByRole('button', { name: 'Submit feedback' }).tap();
	await form.getByRole('button', { name: 'Metadata' }).tap();
	await expect(form.getByTestId('report-script')).toHaveText('Storm Front');
});

test('reports copy and download as Markdown, to hand off @data-check', async ({
	page,
	context
}) => {
	// Trevor, 2026-10-27: export reports to hand them off; "Just copy" and download.
	await context.grantPermissions(['clipboard-read', 'clipboard-write']);
	const title = `Export ${Date.now()}`;
	await signIn(page, `export-${Date.now()}@example.com`);
	await page.goto('/');
	await (await theMenu(page)).getByRole('button', { name: 'Submit feedback' }).tap();
	const form = page.getByRole('dialog', { name: 'Report' });
	await form.getByRole('textbox', { name: 'Title' }).fill(title);
	await form.getByRole('textbox', { name: 'Description' }).fill('The bag forgets the Drunk.');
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
	expect(copied).toContain('The bag forgets the Drunk.');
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
