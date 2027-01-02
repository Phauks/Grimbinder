import { expect, test, type Locator } from '@playwright/test';
import { listedAdmin, signIn } from './admin.ts';

// The API keys page (Trevor, 2026-12-19): made, shown once, edited and revoked from its own
// page under Account, with Read and Write for each category and its parts. What a key may
// reach on the server is account-keys.e2e.ts.

/** Taps the switch named `name` in `scope` (its label is hidden: the matrix's columns say it). */
async function flip(scope: Locator, name: string) {
	await scope
		.locator('[data-scope="switch"][data-part="root"]', {
			has: scope.page().getByRole('checkbox', { name, includeHidden: true })
		})
		.locator('[data-scope="switch"][data-part="control"]')
		.tap();
}

test.beforeEach(async ({ page }) => {
	const part = () => Math.floor(Math.random() * 254) + 1;
	await page.setExtraHTTPHeaders({ 'CF-Connecting-IP': `10.${part()}.${part()}.${part()}` });
});

test('an API key is made, shown once, edited and revoked', async ({ page }) => {
	await signIn(page, `api-keys-${Date.now()}-${Math.floor(Math.random() * 1e6)}@example.com`);
	await page.getByRole('link', { name: 'API keys', exact: true }).tap();
	await expect(page).toHaveURL(/\/account\/api-keys$/);
	await expect(page.getByTestId('no-keys')).toBeVisible();
	await expect(
		page.getByRole('main').getByRole('link', { name: 'Developer API', exact: true })
	).toHaveAttribute('href', '/developer-api');
	await expect(page.getByRole('heading', { name: 'Admin keys' })).toHaveCount(0);

	await page.getByRole('button', { name: 'New API key' }).tap();
	const dialog = page.getByRole('dialog', { name: 'New API key' });
	await dialog.getByLabel('Name').fill('Agent');
	await expect(dialog.getByRole('checkbox', { name: 'All of Profile, read' })).toBeEnabled();
	// What a key can't do shows, switched off.
	await expect(dialog.getByRole('checkbox', { name: 'All of Game history, write' })).toBeDisabled();
	// Friends and groups is never granted whole: each part is chosen by name.
	await expect(
		dialog.getByRole('checkbox', { name: 'All of Friends and groups, read' })
	).toBeDisabled();
	await expect(
		dialog.getByRole('checkbox', { name: 'All of Scheduled games, write' })
	).toBeEnabled();
	await flip(dialog, 'All of Library, read');
	// A key ends 90 days on unless its Expires is turned off; its date shows either way.
	await expect(dialog.getByRole('checkbox', { name: 'Expires' })).toBeChecked();
	await expect(dialog.getByTestId('key-end')).not.toHaveValue('');
	await expect(dialog.getByTestId('key-start')).toBeDisabled();
	await dialog.getByRole('button', { name: 'Make key' }).tap();

	const made = page.getByRole('dialog', { name: 'Agent' });
	await expect(made).toContainText("Copy the key now. You won't see it again.");
	const key = (await made.getByTestId('made-key').textContent()) ?? '';
	expect(key).toMatch(/^key\.[^.]+\.[\w-]{12}\.[\w-]{43}$/);
	await made.getByRole('button', { name: 'Done' }).tap();

	// Listed by the start of its id, never its secret.
	const id = key.split('.')[2];
	await expect(page.getByText(`key…${id}`)).toBeVisible();
	await expect(page.getByText(key.split('.')[3])).toHaveCount(0);
	// Each key is a card: Read and Write for each category it reaches, then its other settings,
	// under a heading that names the account.
	await expect(page.getByRole('heading', { name: /^Keys on @/ })).toBeVisible();
	const card = page.getByTestId('key-card');
	await expect(card.getByRole('row', { name: 'Library All None' })).toBeVisible();
	await expect(card.getByText(/^Now to /)).toBeVisible();

	// Edited after it is made: one Workshop part added.
	await page.getByRole('button', { name: 'Edit Agent' }).tap();
	const edit = page.getByRole('dialog', { name: 'Edit Agent' });
	await expect(edit.getByRole('checkbox', { name: 'All of Library, read' })).toBeChecked();
	await edit.getByRole('button', { name: /^Workshop/ }).tap();
	await flip(edit, 'Workshop Items, write');
	// Write includes read: Read stays on while Write is.
	await expect(edit.getByRole('checkbox', { name: 'Workshop Items, read' })).toBeChecked();
	await expect(edit.getByRole('checkbox', { name: 'Workshop Items, read' })).toBeDisabled();
	// Only from some addresses: Save waits for a list it can read.
	await flip(edit, 'From any address');
	const addresses = edit.getByRole('textbox', { name: 'Only from these addresses' });
	await addresses.fill('not an address');
	await expect(edit.getByRole('button', { name: 'Save', exact: true })).toBeDisabled();
	await addresses.fill('10.0.0.0/8');
	// No end.
	await flip(edit, 'Expires');
	await expect(edit.getByTestId('key-end')).toBeDisabled();
	await edit.getByRole('button', { name: 'Save', exact: true }).tap();
	await expect(edit).toBeHidden();
	await expect(card.getByRole('row', { name: 'Workshop Items Items' })).toBeVisible();
	await expect(card.getByText('10.0.0.0/8', { exact: true })).toBeVisible();
	await expect(card.getByText('Now, never expires', { exact: true })).toBeVisible();

	// Revoked: gone from the list.
	await page.getByRole('button', { name: 'Revoke Agent' }).tap();
	await page
		.getByRole('alertdialog', { name: 'Revoke Agent?' })
		.getByRole('button', { name: 'Confirm' })
		.tap();
	await expect(page.getByTestId('no-keys')).toBeVisible();

	// Account is the way back.
	await page.getByRole('link', { name: 'Account' }).tap();
	await expect(page).toHaveURL(/\/account$/);
});

test('an admin makes an admin key apart from other keys, and the admin log has it', async ({
	page
}, testInfo) => {
	// Shared with helper.e2e.ts, which CI runs in another area, on a server of its own.
	await signIn(page, listedAdmin(testInfo, 13));
	await page.goto('/account/api-keys');
	await page.getByRole('button', { name: 'New admin key' }).tap();
	const dialog = page.getByRole('dialog', { name: 'New admin key' });
	const name = `Agent ${Date.now() % 1e6}`;
	await dialog.getByLabel('Name').fill(name);
	// Admin parts alone, of which only feedback can be written, and it always ends.
	await expect(dialog.getByRole('checkbox', { name: 'All of Library, read' })).toHaveCount(0);
	await expect(dialog.getByRole('checkbox', { name: 'Admin Server, write' })).toBeDisabled();
	await expect(dialog.getByRole('checkbox', { name: 'Expires' })).toBeDisabled();
	const make = dialog.getByRole('button', { name: 'Make key' });
	await flip(dialog, 'Admin Server, read');
	await flip(dialog, 'Admin Feedback, write');
	const end = dialog.getByTestId('key-end');
	const suggested = await end.inputValue();
	await end.fill('2099-01-01');
	await expect(make).toBeDisabled();
	await end.fill(suggested);
	await make.tap();

	const made = page.getByRole('dialog', { name });
	await expect(made).toContainText('It skips 2-Factor Authentication');
	await expect(made).toContainText("Don't pass it to another company");
	await made.getByRole('button', { name: 'Done' }).tap();
	const card = page.getByTestId('key-card').filter({ hasText: name });
	await expect(card.getByRole('row', { name: 'Admin Server and Feedback Feedback' })).toBeVisible();

	await card.getByRole('button', { name: `Revoke ${name}` }).tap();
	await page
		.getByRole('alertdialog', { name: `Revoke ${name}?` })
		.getByRole('button', { name: 'Confirm' })
		.tap();
	await expect(card).toHaveCount(0);
	await page.goto('/admin-log');
	const log = page.getByTestId('admin-log');
	await expect(log.getByRole('row').filter({ hasText: name })).toHaveCount(2);
	await expect(log).toContainText('Admin key made');
	await expect(log).toContainText('Admin key revoked');
});

test('a webhook is set up, its secret shown once, then edited, turned off and deleted', async ({
	page
}) => {
	await signIn(page, `webhooks-${Date.now()}-${Math.floor(Math.random() * 1e6)}@example.com`);
	await page.goto('/account');
	await page.getByRole('link', { name: 'Webhooks' }).tap();
	await expect(page).toHaveURL(/\/account\/webhooks$/);
	await expect(page.getByTestId('no-webhooks')).toBeVisible();

	await page.getByRole('button', { name: 'New webhook' }).tap();
	const dialog = page.getByRole('dialog', { name: 'New webhook' });
	const save = dialog.getByRole('button', { name: 'Check and save' });
	await dialog.getByLabel('Name').fill('Friday bot');
	await flip(dialog, 'A game you’re in opens');
	// Only a public https address will do.
	await dialog.getByLabel('Address').fill('https://192.168.0.1/');
	await expect(save).toBeDisabled();
	await dialog.getByLabel('Address').fill('https://bot.example.com/games');
	await save.tap();

	const made = page.getByRole('dialog', { name: 'Friday bot' });
	const secret = (await made.getByTestId('made-secret').textContent()) ?? '';
	expect(secret).toMatch(/^whsec_.{44}$/);
	await made.getByRole('button', { name: 'Done' }).tap();

	const card = page.getByTestId('webhook-card');
	await expect(card).toContainText('https://bot.example.com/games');
	await expect(card).toContainText('A game you’re in opens');
	await expect(page.getByText(secret)).toHaveCount(0);

	await card.getByRole('button', { name: 'Edit Friday bot' }).tap();
	const editor = page.getByRole('dialog', { name: 'Edit Friday bot' });
	await flip(editor, 'A new News post');
	await editor.getByRole('button', { name: 'Check and save' }).tap();
	await expect(card).toContainText('A new News post');

	await flip(card, 'On');
	await page.reload();
	await expect(card.getByRole('checkbox', { name: 'On' })).not.toBeChecked();

	await card.getByRole('button', { name: 'Delete Friday bot' }).tap();
	await page
		.getByRole('alertdialog', { name: 'Delete Friday bot?' })
		.getByRole('button', { name: 'Confirm' })
		.tap();
	await expect(page.getByTestId('no-webhooks')).toBeVisible();
});
