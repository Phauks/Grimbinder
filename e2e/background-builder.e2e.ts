import { expect, test, type Page } from '@playwright/test';

// The Background builder (M201; Trevor, 2026-12-25: "I want ppl to have the tools to have truly
// custom backgrounds and graphics"): layers added, set, hidden, moved and deleted, then saved in
// the Library and opened from it again.

const layers = (page: Page) => page.getByTestId('background-layers').getByRole('listitem');
const settings = (page: Page) => page.getByTestId('layer-settings');

async function open(page: Page) {
	await page.goto('/build-background');
	await expect(page.getByTestId('background-sample')).toBeVisible();
	await expect(layers(page)).toHaveCount(2);
}

async function addLayer(page: Page, kind: string) {
	await page.getByRole('button', { name: 'Add a layer' }).tap();
	await page.getByRole('menuitem', { name: kind }).tap();
}

/** The settings are a sheet under the board on a phone or tablet. */
async function closeSettings(page: Page) {
	await page.keyboard.press('Escape');
	await expect(settings(page)).toBeHidden();
}

test('a background is made of layers, saved in the Library and opened again', async ({ page }) => {
	await open(page);
	await page.getByRole('textbox', { name: /^Name/ }).fill('Harbour lights');

	// The new layer goes over the chosen one, and its settings open with the board still in view.
	await addLayer(page, 'Glow');
	await expect(settings(page)).toBeVisible();
	await settings(page)
		.getByRole('textbox', { name: /^Layer name/ })
		.fill('Lamp');
	await expect(page.getByTestId('background-sample')).toBeInViewport({ ratio: 0.9 });
	await closeSettings(page);
	await expect(layers(page)).toHaveCount(3);
	await expect(layers(page).first()).toContainText('Lamp');

	// Hidden while working only: it is still saved.
	await page.getByRole('button', { name: 'Hide Lamp while you work' }).tap();
	await expect(page.getByRole('button', { name: 'Show Lamp' })).toBeVisible();

	// Move down, from the layer's own menu.
	await layers(page).first().getByRole('button', { name: 'Lamp Glow' }).tap();
	await page.getByRole('button', { name: 'This layer' }).tap();
	await page.getByRole('menuitem', { name: 'Move down' }).tap();
	await closeSettings(page);
	await expect(layers(page).nth(1)).toContainText('Lamp');

	await page.getByTestId('builder-save').tap();
	await expect(page.getByTestId('builder-save')).toBeDisabled();

	await page.goto('/library');
	await page
		.getByTestId('library-table')
		.getByRole('button', { name: /^Harbour lights/ })
		.tap();
	const pane = page
		.getByRole('dialog', { name: 'Harbour lights' })
		.or(page.getByRole('region', { name: 'Harbour lights' }));
	await pane.getByRole('button', { name: 'Edit' }).tap();
	await expect(page).toHaveURL(/\/build-background$/);
	await expect(page.getByRole('textbox', { name: /^Name/ })).toHaveValue('Harbour lights');
	await expect(layers(page).nth(1)).toContainText('Lamp');
});

test('what is on the builder is still there after a reload, and New asks first', async ({
	page
}) => {
	await open(page);
	await addLayer(page, 'Clouds');
	await closeSettings(page);
	await expect(layers(page)).toHaveCount(3);
	// It is written a moment after the last change.
	await expect
		.poll(() =>
			page.evaluate(
				() =>
					new Promise((done) => {
						const ask = indexedDB.open('grim-games-background-builder');
						ask.onsuccess = () => {
							const read = ask.result.transaction('draft').objectStore('draft').get('draft');
							read.onsuccess = () => done(String(read.result).includes('"clouds"'));
						};
					})
			)
		)
		.toBe(true);
	await page.reload();
	await expect(layers(page)).toHaveCount(3);

	await page.getByTestId('builder-more').tap();
	await page.getByRole('menuitem', { name: 'New background' }).tap();
	await page
		.getByRole('alertdialog', { name: 'Start a new background?' })
		.getByRole('button', { name: 'Confirm' })
		.tap();
	await expect(layers(page)).toHaveCount(2);
});
