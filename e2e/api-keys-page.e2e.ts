import { expect, test, type Locator } from '@playwright/test';
import { signIn } from './admin.ts';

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

	await page.getByRole('button', { name: 'New API key' }).tap();
	const dialog = page.getByRole('dialog', { name: 'New API key' });
	await dialog.getByLabel('Name').fill('Agent');
	// Categories the server doesn't serve yet show, switched off.
	await expect(dialog.getByRole('checkbox', { name: 'All of Profile, read' })).toBeDisabled();
	await expect(dialog.getByRole('checkbox', { name: 'All of Game history, write' })).toBeDisabled();
	await flip(dialog, 'All of Library, read');
	// A key ends 90 days on unless its Expires is turned off; its date shows either way.
	await expect(dialog.getByRole('checkbox', { name: 'Expires' })).toBeChecked();
	await expect(dialog.getByTestId('key-end')).not.toHaveValue('');
	await expect(dialog.getByTestId('key-start')).toBeDisabled();
	await dialog.getByRole('button', { name: 'Make key' }).tap();

	const made = page.getByRole('dialog', { name: 'Agent' });
	await expect(made).toContainText('This is the only time the key is shown.');
	const key = (await made.getByTestId('made-key').textContent()) ?? '';
	expect(key).toMatch(/^key\.[^.]+\.[\w-]{12}\.[\w-]{43}$/);
	await made.getByRole('button', { name: 'Done' }).tap();

	// Listed by the start of its id, never its secret.
	const id = key.split('.')[2];
	await expect(page.getByText(`key…${id}`).filter({ visible: true }).first()).toBeVisible();
	await expect(page.getByText(key.split('.')[3])).toHaveCount(0);
	await expect(
		page.getByText('Library: read all', { exact: false }).filter({ visible: true }).first()
	).toBeVisible();
	await expect(
		page
			.getByText(/Now to /)
			.filter({ visible: true })
			.first()
	).toBeVisible();

	// Edited after it is made: one Workshop part added.
	await page.getByRole('button', { name: 'Edit Agent' }).filter({ visible: true }).tap();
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
	await expect(edit.getByRole('button', { name: 'Save' })).toBeDisabled();
	await addresses.fill('10.0.0.0/8');
	// No end.
	await flip(edit, 'Expires');
	await expect(edit.getByTestId('key-end')).toBeDisabled();
	await edit.getByRole('button', { name: 'Save' }).tap();
	await expect(edit).toBeHidden();
	await expect(
		page.getByText('Workshop: write items', { exact: false }).filter({ visible: true }).first()
	).toBeVisible();
	await expect(
		page.getByText('Only from 10.0.0.0/8', { exact: false }).filter({ visible: true }).first()
	).toBeVisible();
	await expect(
		page.getByText('Now, never ends', { exact: false }).filter({ visible: true }).first()
	).toBeVisible();

	// Revoked: gone from the list.
	await page.getByRole('button', { name: 'Revoke Agent' }).filter({ visible: true }).tap();
	await page
		.getByRole('alertdialog', { name: 'Revoke Agent?' })
		.getByRole('button', { name: 'Confirm' })
		.tap();
	await expect(page.getByTestId('no-keys')).toBeVisible();

	// Account is the way back.
	await page.getByRole('link', { name: 'Account' }).tap();
	await expect(page).toHaveURL(/\/account$/);
});
