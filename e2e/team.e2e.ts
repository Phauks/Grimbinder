import { expect, type Page, test } from '@playwright/test';
import type { SecondStepKey } from '../src/lib/core/protocol/account/account-protocol.ts';
import { totpCode, totpStep } from '../worker/account/totp.ts';
import { listedAdmin, listedOwner, sayWhy, signIn } from './admin.ts';
import { goTo } from './shell.ts';
import { accountMade, newUsername, signInQuietly } from './sign-in.ts';
import { crampedTables, openFilter } from './tables.ts';

// Team (Trevor, 2026-12-27: "What happens when I have 9 accounts and add a 10th admin?"): an owner
// adds one admin and takes the role back, each with a code, and an admin adds a moderator, who
// answers reports. Who may do what is tested in worker/team.test.ts and worker/moderator.test.ts.

/** Says they are 18 or over and agrees to the rules of a new admin or moderator. */
async function agreeToRules(page: Page, line: string): Promise<void> {
	await page.getByRole('button', { name: 'Read the rules' }).tap();
	const adult = page.getByRole('alertdialog', { name: 'Are you 18 or over?' });
	await adult.getByText('I’m 18 or over').tap();
	await adult.getByRole('button', { name: 'Confirm' }).tap();
	const rules = page.getByRole('dialog', { name: 'Rules' });
	await expect(rules).toContainText(line);
	await rules.getByRole('button', { name: 'Agree' }).tap();
}

/** Shows only `name` in the team, whose list is longer in these tests than a page of it. */
async function findByName(page: Page, name: string): Promise<void> {
	const names = await openFilter(page.getByTestId('team'), 'Name');
	await names.getByLabel('Search Name', { exact: true }).fill(name);
	await names.getByRole('button', { name: 'Close' }).tap();
}

test('an owner adds an admin and removes them again, each with a code', async ({
	page,
	browser
}, testInfo) => {
	const name = newUsername();
	const theirs = await (await browser.newContext({ ...testInfo.project.use })).newPage();
	await signIn(theirs, `${name}@example.com`, name);

	// A retry takes another owner, as this one's second step stays set up.
	await signIn(page, listedOwner(testInfo, 1 + testInfo.retry));
	const headers = { Origin: new URL(page.url()).origin };
	const step = async (action: string, data: object) =>
		(await page.request.post(`/api/account/second-step/${action}`, { data, headers })).json();
	const { key } = (await step('start', {})) as SecondStepKey;
	const now = totpStep(Date.now());
	await step('finish', { code: await totpCode(key, now) });
	await page.reload();

	await goTo(page, 'Admin', 'Team');
	const team = page.getByTestId('team');
	await expect(team.getByRole('button', { name: listedOwner(testInfo, 3) })).toBeVisible();
	expect(await crampedTables(page)).toEqual([]);

	await page.getByRole('button', { name: 'Add someone' }).tap();
	const adding = page.getByRole('dialog', { name: 'Add someone' });
	await adding.getByLabel('Username or email').fill(name);
	// What the role may do, before it is given.
	const rights = adding.getByTestId('team-rights');
	await expect(rights).toContainText('Up to 7 days');
	await adding.getByRole('radio', { name: 'Admin' }).tap({ force: true });
	await expect(rights).toContainText('Any length');
	const add = adding.getByRole('button', { name: 'Add to the team' });
	await expect(add).toBeDisabled();
	const code = adding.getByLabel('Code from your authenticator app');
	await code.fill(await totpCode(key, now + 1));
	await add.tap();
	await expect(adding).toBeHidden();

	await findByName(page, name);
	await team.getByRole('button', { name }).first().tap();
	const member = page.getByRole('dialog', { name });
	await expect(member).toContainText('Admin');
	await expect(member).toContainText('On 1 device now');
	await theirs.reload();
	// The rules come first, on whichever of the admins' pages they open.
	await goTo(theirs, 'Admin', 'Team');
	await expect(theirs.getByTestId('team')).toHaveCount(0);
	await agreeToRules(theirs, 'Use what you see only to run the site.');
	await expect(theirs.getByTestId('team')).toBeVisible();

	// A code from before does not do for the next change, and the dialog stays for another.
	await member.getByRole('button', { name: /^Remove from the team/ }).tap();
	const removing = page.getByRole('dialog', { name: `Remove ${name} from the team?` });
	await removing.getByLabel('Code from your authenticator app').fill(await totpCode(key, now + 1));
	await removing.getByRole('button', { name: 'Remove', exact: true }).tap();
	await expect(page.getByText("Couldn't change the team")).toBeVisible();
	await expect(removing).toBeVisible();
	await removing.getByRole('button', { name: 'Cancel' }).tap();

	// What they did, in the log: only their own lines.
	await member.getByRole('link', { name: /^What they did/ }).tap();
	await expect(page).toHaveURL(/\/admin-log#/);
	await expect(page.getByTestId('admin-log').getByRole('rowheader')).toHaveCount(0);
	await theirs.context().close();
});

test('an admin sees the team, and may add only moderators', async ({ page, browser }, testInfo) => {
	const email = listedAdmin(testInfo, 11);
	await signIn(page, email);
	await goTo(page, 'Admin', 'Team');
	await expect(page.getByTestId('team-note')).toHaveText('Only owners choose admins.');
	const owner = listedOwner(testInfo, 3);
	await page.getByTestId('team').getByRole('button', { name: owner }).tap();
	const member = page.getByRole('dialog', { name: owner });
	await expect(member).toContainText('Owners are removed in Cloudflare');
	await expect(member.getByRole('button', { name: /^(Reset|Remove|Change)/ })).toHaveCount(0);
	await member.getByRole('button', { name: 'Close' }).first().tap();
	await page.getByRole('button', { name: 'Add someone' }).tap();
	const adding = page.getByRole('dialog', { name: 'Add someone' });
	await expect(adding.getByRole('radio', { name: 'Admin' })).toBeDisabled();
	const moderator = newUsername();
	const theirs = await (await browser.newContext({ ...testInfo.project.use })).newPage();
	await theirs.goto('/account');
	await accountMade(theirs, `${moderator}@example.com`, moderator);
	await theirs.context().close();
	await adding.getByLabel('Username or email').fill(moderator);
	await adding.getByRole('button', { name: 'Add to the team' }).tap();
	await expect(adding).toBeHidden();
	await findByName(page, moderator);
	await expect(page.getByTestId('team').getByRole('rowheader')).toContainText(moderator);
});

test('a moderator agrees to the rules, then answers reports', async ({
	page,
	browser
}, testInfo) => {
	// Three people, each on a device of their own.
	test.slow();
	const [moderator, reported, sender] = [newUsername(), newUsername(), newUsername()];
	const other = async () => (await browser.newContext({ ...testInfo.project.use })).newPage();
	const [mod, from] = [await other(), await other()];
	await signIn(mod, `${moderator}@example.com`, moderator);
	await from.goto('/account');
	await accountMade(from, `${reported}@example.com`, reported);
	await signInQuietly(from, `${sender}@example.com`, sender);
	const headers = { Origin: new URL(from.url()).origin };
	const report = async (title: string) => {
		const answer = await from.request.post('/api/reports', {
			headers,
			data: {
				kind: 'removal',
				title,
				body: 'After every game.',
				rule: 'harassment',
				about: { kind: 'account', id: reported }
			}
		});
		expect(answer.status()).toBe(201);
		return title;
	};
	const rude = await report(`Rude ${sender}`);
	const worse = await report(`Worse ${sender}`);

	await page.goto('/account');
	await signInQuietly(page, listedAdmin(testInfo, 33), newUsername());
	const added = await page.request.post('/api/admin/team/change', {
		headers,
		data: { action: 'add', who: moderator, role: 'moderator' }
	});
	expect(added.ok()).toBe(true);

	await mod.reload();
	await goTo(mod, 'Moderate', 'Reports');
	await expect(mod.getByTestId('reports')).toHaveCount(0);
	await agreeToRules(mod, 'Use what you read only to decide on the report.');

	const table = mod.getByTestId('reports');
	await table.getByRole('button', { name: rude }).tap();
	const open = mod.getByRole('dialog', { name: new RegExp(rude) });
	await expect(open.getByTestId('report-about')).toContainText(reported);
	await expect(open).not.toContainText(`${sender}@`);
	await expect(open.getByRole('combobox', { name: 'Status' })).toBeDisabled();
	await open.getByRole('button', { name: new RegExp(`^Suspend ${reported}`) }).tap();
	const sheet = mod.getByRole('dialog', { name: `Suspend ${reported}?` });
	await expect(sheet.getByRole('radio')).toHaveCount(2);
	await sayWhy(mod, `Suspend ${reported}?`, 'Suspend');

	await mod.reload();
	await table.getByRole('button', { name: worse }).tap();
	const second = mod.getByRole('dialog', { name: new RegExp(worse) });
	await second.getByRole('button', { name: /^Send to an admin/ }).tap();
	await mod
		.getByRole('alertdialog', { name: 'Send this to an admin?' })
		.getByRole('button', { name: 'Confirm' })
		.tap();
	await expect(second).toBeHidden();
	await expect(table.getByRole('button', { name: worse })).toHaveCount(0);
	await page.goto('/reports');
	await page.getByTestId('reports').getByRole('button', { name: worse }).tap();
	await expect(page.getByRole('dialog', { name: new RegExp(worse) })).toContainText(
		'Sent on by a moderator'
	);
	await mod.context().close();
	await from.context().close();
});
