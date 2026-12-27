import { expect, test, type Page } from '@playwright/test';
import { workshopChecksum } from '../src/lib/core/workshop/workshop.ts';
import sunup from '../src/lib/core/testing/games/before-sunup.game.json' with { type: 'json' };
import { signedIn } from './friends.ts';

// Comparing two versions of a Workshop item line by line (plan M213), side by side or in one
// column as the reader chose.

/** Publishes the game; `again` publishes a new version of it with one ability reworded. */
async function publishGame(page: Page): Promise<{ id: string; again: () => Promise<string> }> {
	const publish = async (data: Record<string, unknown> & { file: unknown }) => {
		const response = await page.request.post('/api/workshop/publish', {
			data: { ai: [], checksum: await workshopChecksum(data.file), ...data },
			headers: { Origin: new URL(page.url()).origin }
		});
		const body = (await response.json()) as { id: string };
		expect(body, JSON.stringify(body)).toMatchObject({ ok: true });
		return body.id;
	};
	const item = {
		kind: 'game',
		name: 'Before Sunup',
		about: sunup.about,
		tags: [],
		access: 'everyone',
		needs: []
	};
	const id = await publish({ ...item, notes: 'First version.', file: sunup });
	const next = structuredClone(sunup);
	const tracker = next.game.types.find((type) => type.id === 'tracker')!;
	tracker.ability = 'Look at another player’s card, or at one centre card.';
	const again = () => publish({ ...item, id, notes: 'Tracker sees less.', file: next });
	return { id, again };
}

async function openVersions(page: Page) {
	const tab = page.getByRole('tab', { name: /^Versions/ });
	const more = page.getByRole('button', { name: 'More tabs' });
	await expect(tab.or(more).first()).toBeVisible();
	if (await tab.isVisible()) return tab.tap();
	await more.tap();
	await page
		.getByRole('dialog', { name: 'More tabs' })
		.getByRole('button', { name: /^Versions/ })
		.tap();
}

test('two versions compare line by line, side by side or in one column', async ({ browser }) => {
	const { page } = await signedIn(browser, 'compare');
	const { id, again } = await publishGame(page);
	await again();
	await page.goto(`/workshop/${id}`);
	await openVersions(page);
	// Only the second version has one before it.
	await page.getByTestId('workshop-versions').getByRole('button', { name: 'Compare' }).tap();

	const dialog = page.getByRole('dialog', { name: 'Compare versions' });
	await expect(dialog).toContainText('1 changed · 0 added · 0 removed');
	const compare = dialog.getByTestId('workshop-compare');
	await expect(compare).toContainText('Character types · Tracker');
	await expect(compare.locator('.removed mark').first()).toHaveText('two');
	await expect(compare.locator('.added mark').first()).toHaveText('one');
	await expect(compare).toContainText('Unchanged lines');
	// Nothing is wider than the screen.
	expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);

	const sideBySide = dialog.getByRole('checkbox', { name: 'Side by side' });
	const widthOf = async (selector: string) =>
		(await compare.locator(selector).first().boundingBox())!.width;
	const whole = (await compare.boundingBox())!.width;
	if ((await page.evaluate(() => innerWidth)) >= 960) {
		// A wide screen starts with two columns, and keeps the choice of one.
		await expect(sideBySide).toBeChecked();
		expect(await widthOf('.removed')).toBeLessThan(whole * 0.6);
		await dialog.getByText('Side by side', { exact: true }).tap();
		await expect(sideBySide).not.toBeChecked();
		expect(await widthOf('.removed')).toBeGreaterThan(whole * 0.9);
		await page.reload();
		await openVersions(page);
		await page.getByTestId('workshop-versions').getByRole('button', { name: 'Compare' }).tap();
		await expect(sideBySide).not.toBeChecked();
	} else {
		await expect(sideBySide).toBeDisabled();
		await expect(dialog).toContainText('Needs a wider screen');
		expect(await widthOf('.removed')).toBeGreaterThan(whole * 0.9);
	}

	await dialog.getByText('Changes only', { exact: true }).tap();
	await expect(compare).not.toContainText('Unchanged lines');
});

test('an update shows what changed in the file before it is taken', async ({ browser }) => {
	const { page } = await signedIn(browser, 'update');
	const { id, again } = await publishGame(page);
	await page.goto(`/workshop/${id}`);
	await page.getByRole('button', { name: 'Add to Library' }).tap();
	await expect(page.getByRole('button', { name: 'In your Library' })).toBeVisible();
	// Kept at its version, so it doesn't update on its own when the app next starts.
	await page.evaluate(() => {
		const key = 'grim-games:workshop:downloads:v1';
		const downloads = JSON.parse(localStorage.getItem(key) ?? '{}') as Record<string, object>;
		for (const id of Object.keys(downloads)) downloads[id] = { ...downloads[id], kept: true };
		localStorage.setItem(key, JSON.stringify(downloads));
	});
	await again();
	await page.reload();
	await page.getByRole('button', { name: 'Update to version 2.0' }).tap();
	await page.getByRole('button', { name: 'See changes' }).tap();
	const dialog = page.getByRole('dialog', { name: 'Compare versions' });
	await expect(dialog).toContainText('1 changed · 0 added · 0 removed');
	await dialog.getByRole('button', { name: 'Close' }).tap();
	await expect(dialog).toBeHidden();
	await expect(page.getByRole('alertdialog')).toBeVisible();
});
