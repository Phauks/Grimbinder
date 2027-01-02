import { expect, test, type Page } from '@playwright/test';
import { chooseScript, toBoard } from './new-game.ts';

// A game left half way keeps its room for 30 days (plan M259; Trevor, 2027-01-01: "Make sure that
// players can save mid-game and return later?"), whatever its host's device plays meanwhile.

const NAME_KEY = 'grim-games-room-name';
const HOST_KEY = 'grim-games-room-host';

/** The code of the room this device runs now. */
const roomNow = (page: Page) =>
	page.evaluate(
		(key) => (JSON.parse(localStorage.getItem(key) ?? '{}') as { code?: string }).code,
		HOST_KEY
	);

/** As if everyone had gone home a day ago. */
const aDayOn = (page: Page) =>
	page.evaluate((key) => {
		const room = JSON.parse(localStorage.getItem(key)!) as Record<string, unknown>;
		const before = Date.now() - 24 * 60 * 60 * 1000;
		localStorage.setItem(key, JSON.stringify({ ...room, seen: before, here: before }));
	}, HOST_KEY);

test(
	'a table left half way is there again after another game',
	{ tag: '@data-check' },
	async ({ page }) => {
		test.slow();
		await page.addInitScript(
			([key, name]) => localStorage.setItem(key, JSON.stringify(name)),
			[NAME_KEY, 'Ann']
		);
		await page.goto('/open-table');
		await page.getByTestId('open-table-add').tap();
		const sheet = page.getByRole('dialog', { name: 'Add a piece' });
		await sheet.getByRole('textbox', { name: 'Words on it' }).fill('Harbour');
		await sheet.getByRole('button', { name: 'Add', exact: true }).tap();
		const card = page.getByTestId('open-table-surface').getByRole('button', { name: 'Harbour' });
		await expect(card).toBeVisible();
		const code = await roomNow(page);
		expect(code).toMatch(/^\d{6}$/);

		// A look in the Room changes nothing: its code may be shared already.
		await page.goto('/room');
		await expect(page.getByTestId('room-open-table')).toBeVisible();
		await expect(page.getByTestId('room-code').first()).toHaveText(
			new RegExp(`${code!.slice(0, 3)} ${code!.slice(3)}`)
		);

		// Another game, a day later, gets a room of its own.
		await page.goto('/');
		await aDayOn(page);
		await page.goto('/new-game');
		await chooseScript(page, 'First Round');
		await page.getByRole('button', { name: 'Create game' }).tap();
		await toBoard(page);
		await page.goto(`${new URL(page.url()).pathname}/room`);
		await expect(page.getByTestId('share-code')).toHaveText(/^\d{3} \d{3}$/);
		expect(await roomNow(page)).not.toBe(code);

		// The table is in the list, by its name, and opens with its pieces.
		await page.goto('/join-game');
		await page
			.getByTestId('recent-rooms')
			.getByRole('button', { name: /Open table/ })
			.tap();
		await expect(card).toBeVisible();
		await expect(page.getByTestId('open-table-add')).toBeEnabled();
		expect(await roomNow(page)).toBe(code);
	}
);
