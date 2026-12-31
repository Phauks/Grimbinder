import { libraryItem, libraryTable } from './library-actions.ts';
import { expect, test, type Page } from '@playwright/test';
import { toBoard } from './new-game.ts';
import { openTab } from './tabs.ts';

// Trevor (2026-12-18): files a Storyteller uses that aren't on the Workshop need "special
// consent", a way to "inspect the files before they take it", and players may "keep them as
// well"; 2026-12-19 "Yes." to the game's own script asking the same. Until its player trusts
// it, a phone shows none of the script's pictures and keeps nothing in its Library.

// A service worker would fetch the picture itself, past page.route.
test.use({ serviceWorkers: 'block' });

const PNG = Buffer.from(
	'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==',
	'base64'
);
const SVG = `data:image/svg+xml;base64,${Buffer.from(
	'<svg xmlns="http://www.w3.org/2000/svg" width="400" height="400"><circle cx="200" cy="200" r="150"/></svg>'
).toString('base64')}`;
const PICTURE = 'https://images.example.test/lampkeeper.png';

const lampkeeperIcon = (page: Page) =>
	page
		.locator('[data-character="lampkeeper"]')
		.getByRole('button', { name: /Lampkeeper/ })
		.locator('img');

test("a game's own script is inspected and trusted before its pictures load or it is kept", async ({
	page,
	browser
}, testInfo) => {
	test.slow();
	const name = `Own Brew ${Date.now()}`;
	await page.goto('/library');
	await page.getByLabel('Script file').setInputFiles({
		name: 'own-brew.json',
		mimeType: 'application/json',
		buffer: Buffer.from(
			JSON.stringify([
				{ id: '_meta', name, author: 'Tester' },
				'cardcounter',
				{
					id: 'lampkeeper',
					name: 'Lampkeeper',
					team: 'townsfolk',
					ability: 'Each night, learn something.',
					image: PICTURE
				},
				'outlaw'
			])
		)
	});
	await expect(libraryItem(page, name)).toBeVisible();
	await libraryItem(page, name).getByRole('button', { name: 'Play', exact: true }).tap();
	await page.getByRole('button', { name: 'Create game' }).tap();
	await toBoard(page);
	const board = new URL(page.url()).pathname;
	await page.goto(`${board}/room`);
	await expect(page.getByRole('status').filter({ hasText: 'Connected' })).toBeVisible();
	const code = (await page.getByTestId('share-code').textContent())!.replace(/\s/g, '');

	const phone = await (
		await browser.newContext({ ...testInfo.project.use, serviceWorkers: 'block' })
	).newPage();
	const asked: string[] = [];
	await phone.route('https://images.example.test/**', (route) => {
		asked.push(route.request().url());
		return route.fulfill({ contentType: 'image/png', body: PNG });
	});
	await phone.goto(`/join/${code}`);
	const ask = phone.getByRole('dialog', { name: 'This game uses' });
	const own = ask.getByTestId('room-own-files');
	await expect(own).toContainText(name);
	await expect(own).toContainText('Script');
	await expect(own).toContainText('Links images.example.test');

	// Inspected first: the file, and its checksum checked.
	await own.getByRole('button', { name: `Inspect ${name}` }).tap();
	const inspect = phone.getByRole('dialog', { name });
	await expect(inspect.getByTestId('own-file-check')).toHaveText(
		'Unchanged since the Storyteller offered it'
	);
	await expect(inspect.getByTestId('own-file-text')).toContainText('"id": "lampkeeper"');
	await phone.keyboard.press('Escape');
	await expect(inspect).toBeHidden();

	// Nothing from the outside site yet, and both buttons wait for trust.
	await expect(ask.getByRole('button', { name: 'Add to Library' })).toBeDisabled();
	await expect(ask.getByRole('button', { name: 'Add for this Session' })).toBeDisabled();
	expect(asked).toEqual([]);
	await ask.getByText('I trust these files from the Storyteller').tap();
	await ask.getByRole('button', { name: 'Add to Library' }).tap();
	await expect(ask).toBeHidden();
	await expect(phone.getByText('Added to your Library')).toBeVisible();

	// Trusted: its pictures load, and it is kept on this device.
	await openTab(phone, 'Script');
	await expect(lampkeeperIcon(phone)).toHaveAttribute('src', PICTURE);
	await phone.goto('/library');
	await expect(phone.getByText(name, { exact: true }).first()).toBeVisible();
});

test("a game's own script played for this session only stays out of the Library @data-check", async ({
	page,
	browser
}, testInfo) => {
	test.slow();
	const name = `Session Brew ${Date.now()}`;
	await page.goto('/library');
	await page.getByLabel('Script file').setInputFiles({
		name: 'session-brew.json',
		mimeType: 'application/json',
		buffer: Buffer.from(
			JSON.stringify([
				{ id: '_meta', name, author: 'Tester' },
				'cardcounter',
				{
					id: 'lampkeeper',
					name: 'Lampkeeper',
					team: 'townsfolk',
					ability: 'Each night, learn something.',
					image: SVG
				},
				'outlaw'
			])
		)
	});
	await expect(libraryItem(page, name)).toBeVisible();
	await libraryItem(page, name).getByRole('button', { name: 'Play', exact: true }).tap();
	await page.getByRole('button', { name: 'Create game' }).tap();
	await toBoard(page);
	const board = new URL(page.url()).pathname;
	await page.goto(`${board}/room`);
	await expect(page.getByRole('status').filter({ hasText: 'Connected' })).toBeVisible();
	const code = (await page.getByTestId('share-code').textContent())!.replace(/\s/g, '');

	const phone = await (await browser.newContext({ ...testInfo.project.use })).newPage();
	await phone.goto(`/join/${code}`);
	const ask = phone.getByRole('dialog', { name: 'This game uses' });
	await expect(ask.getByTestId('room-own-files')).toContainText(name);
	await ask.getByText('I trust these files from the Storyteller').tap();
	await ask.getByRole('button', { name: 'Add for this Session' }).tap();
	await expect(ask).toBeHidden();
	await openTab(phone, 'Script');
	// Its SVG reaches the player too, as the plain picture the Storyteller's device drew of it.
	await expect(lampkeeperIcon(phone)).toHaveAttribute('src', /^data:image\/(webp|png);base64,/);
	await phone.goto('/library');
	// Nothing in the Library's one folder, Home.
	await expect(libraryTable(phone)).toContainText('No items');
	await expect(phone.getByText(name, { exact: true })).toHaveCount(0);
});
