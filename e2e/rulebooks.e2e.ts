import { expect, test, type Page } from '@playwright/test';
import { expectAccessible } from './accessible.ts';
import { openTableSession, openTableView } from './table-rooms.ts';

/**
 * A rulebook's PDF read beside the open table (plan M262; Trevor, 2027-01-01: "Let's look into
 * adding PDF functionality support to the app"). What the room keeps of it is checked in
 * worker/room-table.test.ts.
 */
const LINK = 'https://rules.example/harbour.pdf';
const LAPTOP = { width: 1440, height: 900 };

/** Five pages, each a heading and a line, the fourth with a word split over two lines. */
async function rulebook(page: Page): Promise<Buffer> {
	const maker = await page.context().newPage();
	const lines = [
		'Harbour is a game for two.',
		'Take a boat.',
		'Draw a card.',
		'<span style="display:block;width:min-content">Build a light- house.</span>',
		'The most boats wins.'
	];
	await maker.setContent(
		lines
			.map((line, at) => `<h1 style="break-before:page">Part ${at + 1}</h1><p>${line}</p>`)
			.join('')
	);
	const pdf = await maker.pdf({ format: 'A5' });
	await maker.close();
	return pdf;
}

const named = (page: Page, name: string) =>
	page.addInitScript(
		(me) => localStorage.setItem('grim-games-room-name', JSON.stringify(me)),
		name
	);

/** Opens the table from Ana's Room, and gives the room's code. */
async function openTable(page: Page): Promise<string> {
	await named(page, 'Ana');
	await page.goto('/room');
	const shown = page.getByTestId('room-code').first();
	await expect(shown).toHaveText(/^\s*\d{3} \d{3}\s*$/);
	const code = (await shown.textContent())!.replace(/\s/g, '');
	await page.getByTestId('room-open-table').tap();
	await expect(page.getByTestId('open-table-add')).toBeEnabled();
	return code;
}

/** As the host, from the Rules tab with nothing in it. */
async function addBook(page: Page, name: string, link = LINK): Promise<void> {
	await openTableView(page, 'Rules');
	await page.getByRole('button', { name: 'Add a rulebook' }).tap();
	const sheet = page.getByRole('dialog', { name: 'Rulebooks' });
	await sheet.getByTestId('rulebook-link').fill(link);
	await sheet.getByTestId('rulebook-name').fill(name);
	await sheet.getByRole('button', { name: 'Add a rulebook' }).tap();
	await expect(sheet.getByRole('button', { name: `Remove ${name}` })).toBeVisible();
	await sheet.getByRole('button', { name: 'Cancel' }).tap();
}

const reading = (page: Page) => page.getByTestId('rulebook');
const pageOf = (page: Page, number: number) =>
	reading(page)
		.getByTestId('rulebook-pages')
		.getByRole('region', { name: `Page ${number}` });

test('the host adds a rulebook, and its pages turn, zoom and can be searched', async ({ page }) => {
	const pdf = await rulebook(page);
	await page.route(LINK, (route) =>
		route.fulfill({
			body: pdf,
			contentType: 'application/pdf',
			headers: { 'Access-Control-Allow-Origin': '*' }
		})
	);
	await openTable(page);
	await addBook(page, 'Harbour');
	const rules = reading(page);
	await expect(rules.getByRole('heading', { name: 'Harbour' })).toBeVisible();
	await expect(pageOf(page, 1)).toHaveAttribute('data-drawn', { timeout: 30_000 });
	// The words lie over the picture, for a screen reader and to select.
	await expect(pageOf(page, 1)).toContainText('Harbour is a game for two.');
	await expectAccessible(page);

	await rules.getByRole('button', { name: 'Next page' }).tap();
	await expect(rules.getByTestId('rulebook-page')).toContainText('2 of 5');
	await expect(pageOf(page, 2)).toBeInViewport();

	const wide = async () => (await pageOf(page, 2).boundingBox())!.width;
	const before = await wide();
	await rules.getByRole('button', { name: 'Zoom in' }).tap();
	await expect.poll(wide).toBeGreaterThan(before * 1.2);
	await rules.getByRole('button', { name: 'Zoom out' }).tap();

	await rules.getByRole('button', { name: 'All pages' }).tap();
	await rules.getByRole('button', { name: 'Page 5' }).tap();
	await expect(rules.getByTestId('rulebook-page')).toContainText('5 of 5');
	await expect(pageOf(page, 5)).toBeInViewport();

	await rules.getByRole('button', { name: 'Search the rules' }).tap();
	await rules.getByTestId('rulebook-search').fill('lighthouse');
	const found = rules.getByTestId('rulebook-found').getByRole('button');
	await expect(found).toHaveCount(1);
	await found.tap();
	await expect(rules.getByTestId('rulebook-page')).toContainText('4 of 5');
	await expect(pageOf(page, 4).locator('mark')).toHaveText(['light-', 'house']);
});

test('the host shares a PDF from their device, and shows everyone a page of it', async ({
	page,
	browser
}, testInfo) => {
	test.setTimeout(60_000);
	const pdf = await rulebook(page);
	const code = await openTable(page);
	await openTableView(page, 'Rules');
	await page.getByRole('button', { name: 'Add a rulebook' }).tap();
	const sheet = page.getByRole('dialog', { name: 'Rulebooks' });
	const file = sheet.getByTestId('rulebook-file');
	await file.setInputFiles({
		name: 'x.pdf',
		mimeType: 'application/pdf',
		buffer: Buffer.from('no')
	});
	await expect(page.getByText("This file isn't a PDF.")).toBeVisible();
	await file.setInputFiles({ name: 'Harbour_rules.pdf', mimeType: 'application/pdf', buffer: pdf });
	await expect(sheet.getByTestId('rulebook-name')).toHaveValue('Harbour rules');
	await expectAccessible(page);
	await sheet.getByRole('button', { name: 'Add a rulebook' }).tap();
	await expect(sheet.getByRole('button', { name: 'Remove Harbour rules' })).toBeVisible();
	await sheet.getByRole('button', { name: 'Cancel' }).tap();
	await expect(pageOf(page, 1)).toHaveAttribute('data-drawn', { timeout: 30_000 });

	const bob = await (await browser.newContext({ ...testInfo.project.use })).newPage();
	await named(bob, 'Bob');
	await bob.goto(`/join/${code}`);
	const gold = bob.getByTestId('shown-page');
	await expect(bob.getByTestId('open-table-people')).toContainText(/Ana.*Bob/s);
	await expect(gold).toBeHidden();
	const names = () =>
		bob.getByTestId('open-table-people').getByText('Bob', { exact: true }).boundingBox();
	const before = await names();

	await reading(page).getByRole('button', { name: 'Next page' }).tap();
	const show = reading(page).getByRole('button', { name: 'Show everyone' });
	await show.tap();
	await expect(show).toHaveAttribute('aria-pressed', 'true');
	// Nothing moves on Bob's screen, who goes there when they like.
	await expect(gold).toHaveText('Page 2');
	expect(await names()).toEqual(before);
	await expect(reading(bob)).toBeHidden();
	await gold.tap();
	await expect(pageOf(bob, 2)).toBeInViewport({ timeout: 30_000 });
	await expect(pageOf(bob, 2)).toContainText('Take a boat.');

	await show.tap();
	await expect(gold).toBeHidden();
	await bob.context().close();
});

test('on a laptop the rulebook opens wide, and can be made narrow', async ({ page }) => {
	await page.setViewportSize(LAPTOP);
	const pdf = await rulebook(page);
	await page.route(LINK, (route) =>
		route.fulfill({ body: pdf, headers: { 'Access-Control-Allow-Origin': '*' } })
	);
	await openTable(page);
	const table = page.getByTestId('open-table-surface');
	const room = async () => (await table.boundingBox())!.width;
	const usual = await room();
	await addBook(page, 'Harbour');
	await expect(pageOf(page, 1)).toHaveAttribute('data-drawn', { timeout: 30_000 });
	await expect.poll(room).toBeLessThan(usual - 200);
	await page.getByTestId('rulebook-wide').tap();
	await expect.poll(room).toBe(usual);
	await page.getByTestId('rulebook-wide').tap();
	await expect.poll(room).toBeLessThan(usual - 200);
	// Any other tab has the sidebar's own width.
	await openTableView(page, 'Log');
	await expect.poll(room).toBe(usual);
});

test('a rulebook whose site lets no other site load it opens in a tab of its own', async ({
	page
}) => {
	await page.route(LINK, (route) => route.abort());
	await openTable(page);
	await addBook(page, 'Harbour');
	await expect(reading(page)).toContainText('This rulebook only opens in its own tab.');
	await expect(reading(page).getByRole('link', { name: 'Open in new tab' })).toHaveAttribute(
		'href',
		LINK
	);
	// The host takes it away again from Session.
	await openTableSession(page);
	await page.getByTestId('open-table-rulebooks').tap();
	const sheet = page.getByRole('dialog', { name: 'Rulebooks' });
	await sheet.getByRole('button', { name: 'Remove Harbour' }).tap();
	await expect(sheet).toContainText('No rulebook');
});
