import { expect, test, type Page } from '@playwright/test';
import { pickOption } from './new-game.ts';

// The Character builder's Icon window (Trevor, 2026-12-24: "filters so we make icons
// blue/red/other"): choose an emoji, upload a picture or link one, then colour it.

// A page's own requests, so page.route sees the linked pictures.
test.use({ serviceWorkers: 'block' });

/** 4 × 4 pixels, black to white. */
const PNG = Buffer.from(
	'iVBORw0KGgoAAAANSUhEUgAAAAQAAAAECAIAAAAmkwkpAAAAFUlEQVR4nGNgQAYBSIBhARJg+I8EAFoVFzUD/ac3AAAAAElFTkSuQmCC',
	'base64'
);

async function openIcon(page: Page) {
	await page.getByTestId('character-icon').getByRole('button', { name: 'Edit icon' }).tap();
	const window = page.getByRole('dialog', { name: 'Icon' });
	await expect(window.getByTestId('icon-tokens')).toBeVisible();
	return window;
}

/** The saved draft's picture and colour. */
const saved = (page: Page) =>
	page.evaluate(() => {
		const { fields } = JSON.parse(localStorage.getItem('grim-games:character-builder') ?? '{}');
		return { image: fields?.image, colour: fields?.imageColour };
	});

test('an emoji takes the colour of its player’s team', async ({ page }) => {
	await page.goto('/character-builder');
	const window = await openIcon(page);
	const looks = window.getByTestId('icon-looks');
	// Nothing to colour yet.
	await expect(looks.getByRole('radio', { name: 'Team' })).toBeDisabled();

	await window.getByRole('searchbox', { name: 'Search emoji' }).fill('fox');
	await window.getByRole('img', { name: 'fox', exact: true }).tap();
	// How far the colours are below the emoji, as a phone's sheet scrolls to what is pressed.
	const apart = async () => {
		const [emoji, colours] = [window.getByTestId('icon-emoji'), looks];
		return (await colours.boundingBox())!.y - (await emoji.boundingBox())!.y;
	};
	const before = await apart();
	await looks.getByText('Team', { exact: true }).tap();
	const tokens = window.getByTestId('icon-tokens').locator('img, image');
	await expect(tokens).toHaveCount(2);
	const shown = () =>
		tokens.evaluateAll((all) => all.map((i) => i.getAttribute('src') ?? i.getAttribute('href')));
	await expect.poll(async () => new Set(await shown()).size).toBe(2);
	// Choosing a colour moves nothing.
	expect(await apart()).toBeCloseTo(before);

	await window.getByRole('button', { name: 'Confirm' }).tap();
	await expect(window).toBeHidden();
	expect(await saved(page)).toEqual({
		image: '/data/icons/emoji/fox.svg',
		colour: { colour: 'team' }
	});

	// It opens again as it was left, and Cancel changes nothing.
	const again = await openIcon(page);
	await expect(again.getByTestId('icon-looks').getByRole('radio', { name: 'Team' })).toBeChecked();
	await again.getByTestId('icon-looks').getByText('Red').tap();
	await again.getByRole('button', { name: 'Cancel' }).tap();
	await expect(again).toBeHidden();
	expect((await saved(page)).colour).toEqual({ colour: 'team' });
});

test('an uploaded picture, then no icon', async ({ page }) => {
	await page.goto('/character-builder');
	const window = await openIcon(page);
	await window.getByRole('tab', { name: 'Upload' }).tap();
	const file = window.locator('input[type="file"]');
	await file.setInputFiles({ name: 'a.png', mimeType: 'image/png', buffer: Buffer.from('no') });
	await expect(window.getByText('Couldn’t read that picture. Try another one.')).toBeVisible();
	await file.setInputFiles({ name: 'a.png', mimeType: 'image/png', buffer: PNG });
	await window.getByTestId('icon-looks').getByText('Custom').tap();
	await expect(window.getByLabel('Custom colour')).toBeEnabled();
	await window.getByLabel('Custom colour').fill('#336699');
	await window.getByRole('button', { name: 'Confirm' }).tap();
	await expect(window).toBeHidden();
	const kept = await saved(page);
	expect(kept.image).toMatch(/^data:image\//);
	expect(kept.colour).toEqual({ colour: '#336699' });

	const again = await openIcon(page);
	await again.getByRole('button', { name: 'Remove icon' }).tap();
	await again.getByRole('button', { name: 'Confirm' }).tap();
	await expect(again).toBeHidden();
	expect(await saved(page)).toEqual({ image: '', colour: undefined });
});

test('a linked picture is copied once coloured, where its site allows it', async ({ page }) => {
	await page.route('https://pictures.example.test/**', (route) =>
		// A site that says nothing about other apps: the picture shows, but can't be read.
		route.request().url().endsWith('/closed.png') && route.request().resourceType() === 'fetch'
			? route.abort()
			: route.fulfill({ contentType: 'image/png', body: PNG })
	);
	await page.goto('/character-builder');
	const window = await openIcon(page);
	await window.getByRole('tab', { name: 'Link' }).tap();
	const link = window.getByTestId('icon-link');
	const looks = window.getByTestId('icon-looks');

	await link.fill('https://pictures.example.test/closed.png');
	await expect(window.getByText('This site blocks changes to its pictures')).toBeVisible();
	await expect(looks.getByRole('radio', { name: 'Blue' })).toBeDisabled();

	await link.fill('https://pictures.example.test/open.png');
	await expect(window.getByText('This site blocks changes to its pictures')).toBeHidden();
	await expect(looks.getByRole('radio', { name: 'Blue' })).toBeEnabled();
	await looks.getByText('Blue').tap();
	await window.getByRole('button', { name: 'Confirm' }).tap();
	await expect(window).toBeHidden();
	const kept = await saved(page);
	expect(kept.image).toMatch(/^data:image\//);
	expect(kept.colour).toEqual({ colour: '#1f6fb8' });
});

test('each team has its own colour, and so does having no team', async ({ page }) => {
	await page.goto('/character-builder');
	await pickOption(page, page.getByRole('combobox', { name: 'Character type' }), 'Stranger');
	const window = await openIcon(page);
	const teams = window.getByRole('radiogroup', { name: 'Colour for' });
	const looks = window.getByTestId('icon-looks');
	await expect(teams.getByRole('radio', { name: 'Evil' })).toBeDisabled();
	await window.getByRole('searchbox', { name: 'Search emoji' }).fill('fox');
	await window.getByRole('img', { name: 'fox', exact: true }).tap();
	const tokens = window.getByTestId('icon-tokens');
	await expect(tokens.locator('figcaption')).toHaveText(['No team', 'Good', 'Evil']);
	const shown = () =>
		tokens
			.locator('img, image')
			.evaluateAll((all) => all.map((i) => i.getAttribute('src') ?? i.getAttribute('href')));

	await looks.getByText('Team', { exact: true }).tap();
	await expect.poll(async () => new Set(await shown()).size).toBe(3);
	const [purple, blue, red] = await shown();
	const apart = async () => (await looks.boundingBox())!.y - (await teams.boundingBox())!.y;
	const before = await apart();
	await teams.getByText('No team').tap();
	await looks.getByText('Original').tap();
	await expect.poll(shown).toEqual(['/data/icons/emoji/fox.svg', blue, red]);
	await teams.getByText('Evil').tap();
	await expect(looks.getByRole('radio', { name: 'Team' })).toBeChecked();
	await looks.getByText('Purple').tap();
	await expect.poll(shown).toEqual(['/data/icons/emoji/fox.svg', blue, purple]);
	// They differ, so none is everyone's.
	await teams.getByText('All teams').tap();
	await expect(looks.getByRole('radio', { checked: true })).toHaveCount(0);
	expect(await apart()).toBeCloseTo(before);
	await window.getByRole('button', { name: 'Confirm' }).tap();
	await expect(window).toBeHidden();
	expect((await saved(page)).colour).toEqual({
		colour: 'team',
		noTeam: 'original',
		teams: { evil: '#7d3f98' }
	});

	// It opens again as it was left, and one colour for all teams replaces theirs.
	const again = await openIcon(page);
	await again.getByRole('radiogroup', { name: 'Colour for' }).getByText('Evil').tap();
	await expect(again.getByRole('radio', { name: 'Purple' })).toBeChecked();
	await again.getByRole('radiogroup', { name: 'Colour for' }).getByText('All teams').tap();
	await again.getByTestId('icon-looks').getByText('Green').tap();
	await again.getByRole('button', { name: 'Confirm' }).tap();
	await expect(again).toBeHidden();
	expect((await saved(page)).colour).toEqual({ colour: '#2e7d3a' });
});
