import { expect, test, type Page } from '@playwright/test';
import { openSettingsDialog } from './shell.ts';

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

test('a shader is written, its mistakes are named, and Settings leaves it out of the board', async ({
	page
}) => {
	test.setTimeout(60_000);
	await open(page);
	await addLayer(page, 'Shader');
	const code = page.getByTestId('shader-code');
	const status = page.getByTestId('shader-status');
	await expect(status).toContainText('It works');

	// Refused by the check, then by the graphics card; Save waits for both.
	await code.fill('vec4 draw(vec2 p, float t) {\n  while (true) {}\n}');
	await expect(status).toHaveText('Line 2: “while” can’t be used in a background');
	await expect(page.getByTestId('builder-save')).toBeDisabled();
	await code.fill('vec4 draw(vec2 p, float t) {\n  return vec4(warmth, 1.0);\n}');
	await expect(status).toContainText('Line 2: ');
	await expect(status).toContainText('warmth');

	// A setting of its own makes the name mean something.
	await page.getByRole('tab', { name: 'Settings' }).tap();
	await page.getByRole('button', { name: 'Add a setting' }).tap();
	const dialog = page.getByRole('dialog', { name: 'Add a setting' });
	await dialog.getByRole('textbox', { name: /^What people see/ }).fill('Warmth');
	await expect(dialog.getByRole('textbox', { name: /^Its name in the code/ })).toHaveValue(
		'warmth'
	);
	await dialog.getByRole('button', { name: 'Confirm' }).tap();
	await expect(dialog).toBeHidden();
	await expect(settings(page).getByText('Warmth', { exact: true })).toBeVisible();
	await page.getByRole('tab', { name: 'Code' }).tap();
	await expect(status).toContainText('It works');
	await closeSettings(page);

	await page.getByTestId('builder-save').tap();
	await expect(page.getByTestId('builder-save')).toBeDisabled();

	const drawn = page.getByTestId('library-background-preview').getByTestId('preview-background');
	const openSaved = async () => {
		await page.goto('/library');
		await page
			.getByTestId('library-table')
			.getByRole('button', { name: /^My background/ })
			.tap();
	};
	await openSaved();
	await expect(drawn).toHaveAttribute('data-layers', '3');

	await page.goto('/');
	const dialogSettings = await openSettingsDialog(page);
	await dialogSettings
		.getByRole('navigation', { name: 'Settings sections' })
		.getByRole('button', { name: 'Theme' })
		.tap();
	await dialogSettings
		.getByRole('checkbox', { name: 'Shaders in backgrounds' })
		.tap({ force: true });
	await openSaved();
	await expect(drawn).toHaveAttribute('data-layers', '2');
});

test.describe('with animations on', () => {
	test.use({ reducedMotion: 'no-preference' });

	test('a shader that goes black and white five times a second never flashes', async ({ page }) => {
		await open(page);
		await addLayer(page, 'Shader');
		await page
			.getByTestId('shader-code')
			.fill('vec4 draw(vec2 p, float t) {\n  return vec4(vec3(step(0.0, sin(t * 31.4))), 1.0);\n}');
		await expect(page.getByTestId('shader-status')).toContainText('It works');
		// It starts at once and then follows the shader slowly: wait for the start to pass.
		await page.waitForTimeout(2500);
		const box = (await page.getByTestId('background-sample').boundingBox())!;
		const clip = { x: box.x + box.width / 2, y: box.y + box.height / 2, width: 4, height: 4 };
		const seen: { light: number; from: number; to: number }[] = [];
		for (let i = 0; i < 15; i++) {
			const from = Date.now();
			const shot = (await page.screenshot({ clip })).toString('base64');
			const to = Date.now();
			const light = await page.evaluate(async (png) => {
				const bytes = Uint8Array.from(atob(png), (c) => c.charCodeAt(0));
				const image = await createImageBitmap(new Blob([bytes], { type: 'image/png' }));
				const canvas = new OffscreenCanvas(1, 1).getContext('2d')!;
				canvas.drawImage(image, 0, 0);
				return (canvas.getImageData(0, 0, 1, 1).data[0] / 255) ** 2.2;
			}, shot);
			seen.push({ light, from, to });
		}
		// Between any two pictures it went at most 0.3 of the way from black to white a second, too
		// slow for the three flashes of a tenth a second that WCAG 2.3.1 allows. As a share of that:
		const pace = seen.slice(1).map(({ light, to }, i) => {
			const seconds = (to - seen[i].from) / 1000;
			return Math.abs(light - seen[i].light) / (0.3 * seconds + 0.02);
		});
		expect(Math.max(...pace)).toBeLessThanOrEqual(1);
	});
});
