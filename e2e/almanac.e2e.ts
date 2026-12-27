/**
 * A Bloodstar save brings each character's almanac and who made it, shown with the character's
 * details (Trevor, 2026-12-25, layout A: a row for each section).
 */
import { expect, test } from '@playwright/test';
import { libraryItem } from './library-actions.ts';
import { botcHas, sitesInWorkshop } from './script-sites.ts';

const SAVE = {
	meta: { name: 'Harbour Nights', author: 'Sam' },
	links: { almanac: 'https://bloodstar.clocktica.com/p/sam/harbour/almanac.html' },
	firstNightOrder: ['lampkeeper'],
	characterList: [
		{
			id: 'lampkeeper',
			name: 'Lampkeeper',
			team: 'townsfolk',
			ability: 'Each night, learn who is awake.',
			firstNightReminder: 'Show who is awake.',
			almanac: {
				howToRun: '<p>Wake the Lampkeeper.</p><p>Point to each player.</p>',
				tip: '<p>Stay quiet at dusk.</p>'
			}
		},
		{ id: 'tidewatcher', name: 'Tidewatcher', team: 'demon', ability: 'You watch the tide.' }
	]
};

test.beforeEach(async ({ page }) => {
	await botcHas(page);
	await sitesInWorkshop(page);
	await page.route('**/api/workshop/items', (route) => route.fulfill({ json: { items: [] } }));
});

test("a Bloodstar save's almanac and credit show with the character", async ({ page }) => {
	await page.goto('/library');
	await page.getByLabel('Script file').setInputFiles({
		name: 'harbour.json',
		mimeType: 'application/json',
		buffer: Buffer.from(JSON.stringify(SAVE))
	});
	// The Library opens what was added, with its characters.
	const sheet = libraryItem(page, 'Harbour Nights');
	await sheet
		.getByRole('button', { name: /Lampkeeper/ })
		.first()
		.tap();

	const dialog = page.getByRole('dialog', { name: 'Lampkeeper' });
	const credit = dialog.getByTestId('character-credit');
	await expect(credit).toContainText('Made by Sam');
	const link = credit.getByRole('link', { name: 'See it on Bloodstar Clocktica' });
	await expect(link).toHaveAttribute('href', SAVE.links.almanac);
	expect((await link.boundingBox())!.height).toBeGreaterThanOrEqual(43.5);

	// Only the sections its maker wrote have a row.
	const rows = dialog.getByRole('navigation', { name: 'About this character' });
	await expect(rows.getByRole('button', { name: 'Examples' })).toHaveCount(0);
	await rows.getByRole('button', { name: 'How to run' }).tap();
	const page1 = dialog.getByTestId('almanac-section');
	await expect(page1.getByRole('paragraph')).toHaveText([
		'Wake the Lampkeeper.',
		'Point to each player.'
	]);
	const overflow = await page.evaluate(
		() => document.documentElement.scrollWidth - document.documentElement.clientWidth
	);
	expect(overflow).toBeLessThanOrEqual(0);
});
