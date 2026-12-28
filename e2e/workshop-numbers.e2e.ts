import { expect, test } from '@playwright/test';
import { workshopChecksum } from '../src/lib/core/workshop/workshop.ts';
import { signedIn } from './friends.ts';
import { pickOption } from './new-game.ts';

// A creator's numbers (Trevor, 2026-12-25: "Both"): a button on each item's page and one page for
// all their items, with new downloads apart from updates and nobody named.
test('a creator sees downloads on the item and for all their items', async ({ browser }) => {
	const { page } = await signedIn(browser, 'counted');
	await page.goto('/workshop/my-items');
	const origin = new URL(page.url()).origin;
	const file = [{ id: '_meta', name: 'Counted' }, 'outlaw', 'cardcounter'];
	const published = await page.request.post('/api/workshop/publish', {
		headers: { Origin: origin },
		data: {
			kind: 'script',
			name: 'Counted Script',
			about: '',
			game: 'wildheart-last-orders',
			tags: [],
			ai: [],
			notes: '',
			access: 'link',
			needs: [],
			file,
			checksum: await workshopChecksum(file)
		}
	});
	const { id } = (await published.json()) as { id: string };
	// Someone new to it, then a device that had it already.
	for (const held of [false, false, true]) {
		const download = await page.request.post(`/api/workshop/items/${id}/download`, {
			headers: { Origin: origin },
			data: { held }
		});
		expect(download.ok()).toBe(true);
	}

	await page.goto(`/workshop/${id}`);
	await page.getByRole('button', { name: 'Statistics', exact: true }).tap();
	const numbers = page.getByTestId('workshop-numbers');
	const totals = numbers.getByTestId('workshop-numbers-totals');
	await expect(totals).toContainText(/New downloads\s*2/);
	await expect(totals).toContainText(/Updates\s*1/);
	await expect(totals).toContainText(/Downloads, all time\s*3/);
	await expect(numbers.getByTestId('workshop-numbers-versions')).toContainText('1.0');

	await page.goto('/workshop/my-items');
	await page.getByRole('button', { name: 'Your Statistics' }).tap();
	await expect(page).toHaveURL(/\/workshop\/my-items\/your-statistics$/);
	await expect(numbers.getByTestId('workshop-numbers-items')).toContainText('Counted Script');
	// Its row shows it alone, by version; the drop-down goes back to them all.
	await numbers.getByRole('button', { name: 'Counted Script' }).tap();
	await expect(numbers.getByTestId('workshop-numbers-versions')).toContainText('1.0');
	await pickOption(page, numbers.getByRole('combobox', { name: 'Item' }), 'All your items');
	await expect(numbers.getByTestId('workshop-numbers-items')).toBeVisible();
});
