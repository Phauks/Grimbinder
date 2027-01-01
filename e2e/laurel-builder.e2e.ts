import { expect, test, type Page } from '@playwright/test';

// The Laurel builder (plan M245; Trevor, 2027-01-01: "I think laurels should be more generalized
// so they can be more unique", with "Layers and your own shapes"), laid out as the Background
// builder is: layers added, set and given a shape of one's own, then worn and saved in the Library.

const layers = (page: Page) => page.getByTestId('laurel-layers').getByRole('listitem');
const settings = (page: Page) => page.getByTestId('layer-settings');
const sample = (page: Page) => page.getByTestId('laurel-sample').locator('svg.frame').first();

async function open(page: Page) {
	await page.goto('/laurel-builder');
	await expect(sample(page)).toBeVisible();
	await expect(layers(page)).toHaveCount(3);
}

async function addLayer(page: Page, kind: string) {
	await page.getByRole('button', { name: 'Add a layer' }).tap();
	await page.getByRole('menuitem', { name: kind }).tap();
	await expect(settings(page)).toBeVisible();
}

/** The settings are a sheet under the laurel on a phone or tablet. */
async function closeSettings(page: Page) {
	await page.keyboard.press('Escape');
	await expect(settings(page)).toBeHidden();
}

test('a laurel is made of layers and a drawn shape, worn, and opened again from the Library', async ({
	page
}) => {
	await open(page);
	await page.getByRole('textbox', { name: /^Name/ }).fill('Night watch');

	await addLayer(page, 'Ring of shapes');
	await settings(page)
		.getByRole('textbox', { name: /^Layer name/ })
		.fill('Lanterns');
	await settings(page).getByRole('button', { name: 'Flame', exact: true }).tap();
	await expect(settings(page).getByRole('button', { name: 'Flame', exact: true })).toHaveAttribute(
		'aria-pressed',
		'true'
	);

	// Drawn by hand: half of it, and the other half comes out the same.
	await settings(page).getByRole('button', { name: 'Draw a shape' }).tap();
	const dialog = page.getByRole('dialog', { name: 'Draw a shape' });
	await expect(dialog.getByRole('button', { name: 'Confirm' })).toBeDisabled();
	const box = (await dialog.getByTestId('shape-pad').boundingBox())!;
	const at = (x: number, y: number) => [box.x + box.width * x, box.y + box.height * y] as const;
	await page.mouse.move(...at(0.5, 0.1));
	await page.mouse.down();
	for (const [x, y] of [
		[0.7, 0.35],
		[0.9, 0.5],
		[0.7, 0.7],
		[0.5, 0.9]
	])
		await page.mouse.move(...at(x, y), { steps: 5 });
	await page.mouse.up();
	await dialog.getByRole('button', { name: 'Confirm' }).tap();
	await expect(dialog).toBeHidden();
	await expect(settings(page).getByRole('button', { name: 'Your shape 1' })).toHaveAttribute(
		'aria-pressed',
		'true'
	);
	await expect(sample(page)).toBeInViewport({ ratio: 0.9 });
	await closeSettings(page);
	await expect(layers(page).first()).toContainText('Lanterns');

	// Wearing it saves it first.
	await page.getByTestId('builder-more').tap();
	await page.getByRole('menuitem', { name: 'Use as your laurel' }).tap();
	await expect(page.getByTestId('builder-save')).toBeDisabled();
	await expect
		.poll(() => page.evaluate(() => localStorage.getItem('grim-games:player-settings:v1')))
		.toMatch(/"frame":"l;[^"]+;r0;#M[^"]+-gold"/);

	await page.goto('/library');
	await page
		.getByTestId('library-table')
		.getByRole('button', { name: /^Night watch/ })
		.tap();
	const pane = page
		.getByRole('dialog', { name: 'Night watch' })
		.or(page.getByRole('region', { name: 'Night watch' }));
	await pane.getByRole('button', { name: 'Edit' }).tap();
	await expect(page).toHaveURL(/\/laurel-builder$/);
	await expect(page.getByRole('textbox', { name: /^Name/ })).toHaveValue('Night watch');
	await expect(layers(page).first()).toContainText('Lanterns');
});

test('a shape comes from an SVG file, without the square behind it or anything else in it', async ({
	page
}) => {
	await open(page);
	await addLayer(page, 'Single piece');
	const file = (name: string, text: string) =>
		settings(page)
			.getByLabel('SVG file')
			.setInputFiles({ name, mimeType: 'image/svg+xml', buffer: Buffer.from(text) });
	await file('words.svg', '<p>not a drawing</p>');
	await expect(page.getByText('We can’t read a shape in that file.')).toBeVisible();
	await file(
		'kite.svg',
		`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 20 20" onload="window.ran = true">
			<script>window.ran = true</script>
			<path d="M0 0h20v20H0z"/>
			<g transform="translate(4 2)"><path d="M6 0L12 6L6 16L0 6Z"/></g>
		</svg>`
	);
	await expect(settings(page).getByRole('button', { name: 'Your shape 1' })).toHaveAttribute(
		'aria-pressed',
		'true'
	);
	expect(await page.evaluate(() => 'ran' in window)).toBe(false);
	// The kite by itself, as tall as the grid: four corners and its close.
	const d = await settings(page)
		.getByRole('button', { name: 'Your shape 1' })
		.locator('path')
		.first()
		.getAttribute('d');
	expect(d?.match(/[MLZ]/g)?.join('')).toBe('MLLLZ');
});
