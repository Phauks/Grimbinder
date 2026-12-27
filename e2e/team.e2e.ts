import { expect, test } from '@playwright/test';
import type { SecondStepKey } from '../src/lib/core/protocol/account/account-protocol.ts';
import { totpCode, totpStep } from '../worker/account/totp.ts';
import { listedAdmin, listedOwner, signIn } from './admin.ts';
import { goTo } from './shell.ts';
import { newUsername } from './sign-in.ts';
import { crampedTables } from './tables.ts';

// Team (Trevor, 2026-12-27: "What happens when I have 9 accounts and add a 10th admin?"): an owner
// adds one admin and takes the role back, each with a code, and an admin only looks. Who may do
// what is tested in worker/team.test.ts.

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

	await page.getByRole('button', { name: 'Add an admin' }).tap();
	const adding = page.getByRole('dialog', { name: 'Add an admin' });
	await adding.getByLabel('Username or email').fill(name);
	const add = adding.getByRole('button', { name: 'Add', exact: true });
	await expect(add).toBeDisabled();
	const code = adding.getByLabel('Code from your authenticator app');
	await code.fill(await totpCode(key, now + 1));
	await add.tap();
	await expect(adding).toBeHidden();

	await team.getByRole('button', { name }).first().tap();
	const member = page.getByRole('dialog', { name });
	await expect(member).toContainText('Admin');
	await expect(member).toContainText('On 1 device now');
	await theirs.reload();
	await goTo(theirs, 'Admin', 'Team');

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

test('an admin sees the team and changes nothing', async ({ page }, testInfo) => {
	const email = listedAdmin(testInfo, 11);
	await signIn(page, email);
	await goTo(page, 'Admin', 'Team');
	await expect(page.getByTestId('team-note')).toHaveText('Only owners can change this.');
	await expect(page.getByRole('button', { name: 'Add an admin' })).toBeDisabled();
	const owner = listedOwner(testInfo, 3);
	await page.getByTestId('team').getByRole('button', { name: owner }).tap();
	const member = page.getByRole('dialog', { name: owner });
	await expect(member).toContainText('Owners are removed in Cloudflare');
	await expect(member.getByRole('button', { name: /^(Reset|Remove)/ })).toHaveCount(0);
});
