import { expect, test } from '@playwright/test';
import {
	ADMIN_COPIES_LIST,
	ADMIN_COPIES_TAKE,
	type ServerCopy
} from '../src/lib/core/protocol/account/admin-copies-protocol.ts';
import { STATUS_URL } from '../src/lib/core/brand.ts';
import {
	SITE_STATUS_API,
	type SiteProblems
} from '../src/lib/core/protocol/admin/site-status-protocol.ts';
import { changeProblem, type ProblemChange } from '../src/lib/core/status/status.ts';
import { listedAdmin, signIn } from './admin.ts';
import { goTo, menuAt } from './shell.ts';
import { openFilter } from './tables.ts';
import { openTab } from './tabs.ts';

// The admins' Server page (the Dec 22 app review, points 6 and 8): the anonymous counts of games
// and errors by version, and the copies of the server's data with a way to put back what is gone.

test('an admin sees which errors people meet, and puts back an account that was deleted', async ({
	page,
	browser
}, testInfo) => {
	// Three sign-ins and a backup, which a busy machine can't always fit in one test's 30 seconds.
	test.slow();
	const unique = Date.now().toString(36);
	const email = `${testInfo.project.name}-lost-${unique}@example.com`;
	await signIn(page, email);
	// An error counted from someone's phone, as the app sends it.
	const line = 100_000 + (Date.now() % 900_000);
	const counted = await page.request.post('/api/counts', {
		headers: { Origin: new URL(page.url()).origin },
		data: {
			kind: 'error',
			build: 'abcdef0',
			error: { area: 'grimoire', name: 'TypeError', place: `src/lib/x.ts:${line}`, handled: false }
		}
	});
	expect(counted.status()).toBe(204);

	const context = await browser.newContext({ ...testInfo.project.use });
	const admin = await context.newPage();
	await admin.goto('/server');
	await expect(admin.getByText('Only admins can see this page.')).toBeVisible();
	await signIn(admin, listedAdmin(testInfo, 8));
	await goTo(admin, 'Admin', 'Server');
	await expect(admin).toHaveURL(/\/server$/);
	await expect(admin.getByTestId('call-usage').getByRole('meter')).toBeVisible();
	// Looking back (Trevor, 2026-12-23: "access for historic data"): by month, day and period.
	const month = new Date().toLocaleDateString('en', {
		month: 'long',
		year: 'numeric',
		timeZone: 'UTC'
	});
	await expect(admin.getByRole('combobox', { name: 'Month' })).toContainText(month);
	await expect(admin.getByRole('figure', { name: 'Each month' })).toBeVisible();
	await openTab(admin, 'Activity');
	const joined = admin.getByRole('figure', { name: 'Devices joined' });
	await expect(joined.getByRole('listitem')).toHaveCount(30);
	await admin.getByRole('combobox', { name: 'Period' }).tap();
	await admin.getByRole('option', { name: 'All time' }).tap();
	await expect(joined.getByRole('listitem')).toHaveCount(12);
	await expect(admin.getByTestId('count-versions').getByText('abcdef0')).toBeVisible();
	const errors = admin.getByTestId('count-errors');
	await expect(errors.getByRole('row').nth(1)).toBeVisible();

	// A copy, then the account is deleted.
	await admin.getByRole('tab', { name: 'Backups' }).tap();
	const take = admin.getByRole('button', { name: 'Back up now' });
	await expect(take).toBeEnabled({ timeout: 30_000 });
	const taken = admin.waitForResponse((answer) => answer.url().endsWith(ADMIN_COPIES_TAKE));
	await take.tap();
	const { copy } = (await (await taken).json()) as { copy: ServerCopy };
	await expect(admin.getByText('Backup made')).toBeVisible({ timeout: 30_000 });
	await expect(admin.getByTestId('copy-health')).toContainText('The last backup worked');
	const origin = { Origin: new URL(page.url()).origin };
	expect((await page.request.delete('/api/account', { headers: origin, data: {} })).ok()).toBe(
		true
	);

	// The other project's run of this test takes copies of its own, made since the delete.
	await admin.route(`**${ADMIN_COPIES_LIST}`, async (route) => {
		const response = await route.fetch();
		const { copies } = (await response.json()) as { copies: ServerCopy[] };
		await route.fulfill({ response, json: { copies: copies.filter(({ id }) => id === copy.id) } });
	});

	// The page asks again what is missing: the account is, so it can be ticked and put back.
	await admin.reload();
	await admin.getByRole('tab', { name: 'Backups' }).tap();
	const list = admin.getByTestId('server-copy');
	const putBack = admin.getByRole('button', { name: 'Restore', exact: true });
	await expect(take).toBeEnabled({ timeout: 30_000 });
	await expect(putBack).toBeDisabled();
	const filter = await openFilter(list, 'Name');
	await filter.getByLabel('Search Name', { exact: true }).fill(email);
	await filter.getByRole('button', { name: 'Close' }).tap();
	const row = list.getByRole('row').filter({ hasText: email });
	await expect(row).toContainText('Missing');
	await row.getByRole('checkbox', { name: `Select ${email}` }).tap();
	await putBack.tap();
	const confirm = admin.getByRole('alertdialog', { name: 'Restore these?' });
	await expect(confirm.getByRole('listitem')).toHaveText([email]);
	await confirm.getByRole('button', { name: 'Confirm' }).tap();
	await expect(row).toContainText('Still here', { timeout: 30_000 });

	// Its owner signs in with a code again; nobody was signed in to it.
	await page.reload();
	await signIn(page, email);
	await context.close();
});

test('an admin writes on the status page, which the menu links to', async ({ page }, testInfo) => {
	// The status page's own Worker isn't here, so its answers are pretend ones.
	const from = Date.UTC(2026, 11, 14, 20, 14);
	const down = [{ part: 'rooms' as const, from, to: from + 42 * 60_000 }];
	let record = {
		since: from,
		checkedAt: from,
		turning: {},
		problems: [{ from, to: down[0].to, down }],
		maintenance: [],
		unknown: []
	} as Parameters<typeof changeProblem>[0];
	await page.route(`**${SITE_STATUS_API}`, async (route) => {
		const change = route.request().postDataJSON() as Partial<ProblemChange>;
		if (change.problem) record = changeProblem(record, change as ProblemChange, Date.now())!;
		await route.fulfill({ json: { problems: record.problems } satisfies SiteProblems });
	});
	await page.goto('/');
	const menu = await menuAt(page, 'Help');
	const link = menu.getByRole('link', { name: 'Status Opens in a new tab' });
	await expect(link).toHaveAttribute('href', STATUS_URL);
	await expect(link).toHaveAttribute('target', '_blank');
	await signIn(page, listedAdmin(testInfo, 26));
	await page.goto('/server');

	await openTab(page, 'Status page');
	const row = page.getByTestId('site-problems').getByRole('row').nth(1);
	await expect(row).toContainText('Online games');
	await row.getByRole('button', { name: 'Write an update: Online games' }).tap();
	const dialog = page.getByRole('dialog', { name: 'Write an update' });
	const post = dialog.getByRole('button', { name: 'Post' });
	await expect(post).toBeDisabled();
	await dialog.getByLabel('Title (optional)').fill('Online games kept reconnecting');
	await dialog.getByLabel('What happened').fill('We undid an update.');
	await post.tap();
	await expect(row).toContainText('Online games kept reconnecting');

	await row.getByRole('button', { name: /^Write an update/ }).tap();
	await expect(dialog).toContainText('We undid an update.');
	await dialog.getByRole('button', { name: /^Remove the update/ }).tap();
	await expect(dialog).not.toContainText('We undid an update.');
});
