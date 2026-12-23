import { expect, test, type Locator, type Page } from '@playwright/test';
import moon from '../src/lib/core/nomination-clock/full-moon.fixture.json' with { type: 'json' };
import { demoRoom, join } from './demo-room.ts';
import { signedIn } from './friends.ts';
import { pageAction } from './page-actions.ts';
import { closePane } from './players.ts';
import { sayNoAi } from './publish-dialog.ts';
import { openBoardTheme } from './theme.ts';

// Trevor, 2026-12-22: "Allow workshop item to replace the clock for nominations"; of the mockups
// he picked "A to start", a creator's own face and hand. What a clock file may hold is
// clock-file.test.ts's.

const file = (name: string, picture: string) => ({
	name: `${name}.webp`,
	mimeType: 'image/webp',
	buffer: Buffer.from(picture.split(',')[1], 'base64')
});

const styleOf = (part: Locator, property: 'backgroundImage' | 'borderImageSource') =>
	part.evaluate((el, name) => getComputedStyle(el)[name], property);
const dial = (page: Page) => page.getByTestId('nomination-vote').locator('.dial');
const hand = (page: Page) => page.getByTestId('vote-clock-hand');

test('a clock made from pictures is on the board and on the phones', async ({
	page,
	browser
}, info) => {
	test.slow();
	const code = await demoRoom(page);
	const board = page.url();
	await page.goto('/library');
	await (await pageAction(page, 'New nomination clock')).tap();
	const maker = page.getByRole('dialog', { name: 'New nomination clock' });
	const confirm = maker.getByRole('button', { name: 'Confirm' });
	await maker.getByRole('textbox', { name: 'Name' }).fill('Full moon');
	await maker.getByTestId('clock-face-file').setInputFiles(file('face', moon.face));
	await expect.poll(() => styleOf(dial(page), 'backgroundImage')).toContain('data:image/');
	// A clock needs both of its pictures.
	await expect(confirm).toBeDisabled();
	await maker.getByTestId('clock-hand-file').setInputFiles(file('hand', moon.hand.picture));
	await expect.poll(() => styleOf(hand(page), 'borderImageSource')).toContain('data:image/');
	// Nothing in its rows is wider than the screen.
	const rows = maker.getByTestId('clock-maker');
	expect(await rows.evaluate((el) => el.scrollWidth - el.clientWidth)).toBeLessThanOrEqual(0);
	await maker.getByLabel('Numbers', { exact: true }).fill('#1b2440');
	await maker.getByText('Hand ticks from seat to seat', { exact: true }).tap();
	await page.screenshot({ path: `test-results/clock-maker-${info.project.name}.png` });
	await confirm.tap();
	await expect(maker).toBeHidden();
	const opened = page
		.getByRole('dialog', { name: 'Full moon' })
		.or(page.getByRole('region', { name: 'Full moon' }));
	await expect(opened.getByTestId('clock-preview')).toBeVisible();

	await page.goto(board);
	const theme = await openBoardTheme(page, 'Board');
	await theme.getByRole('combobox', { name: 'Nomination clock' }).tap();
	await page.getByRole('option', { name: 'Full moon' }).tap();
	await closePane(page);
	const id = new URL(board).pathname.split('/')[2];
	await page.evaluate(
		(key) => localStorage.setItem(key, JSON.stringify({ phoneVotes: true })),
		`grim-games:game-settings:v1:${id}`
	);
	await page.reload();
	const cat = await join(browser, info.project.use, code, 'Cat');
	await page.getByTestId('seat').nth(4).getByTestId('nomination-marks').tap();
	await page
		.getByRole('dialog', { name: 'Who did Eve nominate?' })
		.getByText('Gus', { exact: true })
		.tap();
	for (const screen of [page, cat]) {
		await expect.poll(() => styleOf(dial(screen), 'backgroundImage')).toContain('data:image/');
		await expect.poll(() => styleOf(hand(screen), 'borderImageSource')).toContain('data:image/');
		await expect(dial(screen)).toHaveCSS('color', 'rgb(27, 36, 64)');
		await expect(screen.getByTestId('vote-count')).toContainText('0');
	}
	// The app's own count still runs on it.
	await cat.getByRole('button', { name: 'Raise hand' }).tap();
	await page.getByRole('button', { name: 'Start the count' }).tap();
	await expect(cat.getByTestId('vote-count')).toContainText('1', { timeout: 15_000 });
	await page.screenshot({ path: `test-results/clock-board-${info.project.name}.png` });
	await cat.screenshot({ path: `test-results/clock-phone-${info.project.name}.png` });

	// Back to the app's own, on every screen.
	const again = await openBoardTheme(page, 'Board');
	await again.getByRole('combobox', { name: 'Nomination clock' }).tap();
	await page.getByRole('option', { name: 'Built in' }).tap();
	await expect.poll(() => styleOf(dial(cat), 'backgroundImage')).not.toContain('data:');
});

test(
	'a clock is published, seen at work on its page and used by someone else',
	{ tag: '@data-check' },
	async ({ browser }) => {
		const author = await signedIn(browser, 'clockmaker');
		const name = `Full moon ${Date.now().toString(36)}`;
		await author.page.goto('/library');
		await author.page.getByLabel('Script file').setInputFiles({
			name: 'moon.json',
			mimeType: 'application/json',
			buffer: Buffer.from(JSON.stringify({ ...moon, name }))
		});
		const opened = author.page
			.getByRole('dialog', { name })
			.or(author.page.getByRole('region', { name }));
		await expect(opened.getByTestId('clock-preview')).toBeVisible();
		await opened.getByRole('button', { name: 'Publish to the Workshop' }).tap();
		const publish = author.page.getByRole('dialog', { name: `Publish ${name}` });
		await publish.getByLabel("What's new").fill('First version.');
		await sayNoAi(publish);
		await publish.getByRole('button', { name: 'Publish', exact: true }).tap();
		await expect(author.page).toHaveURL(/\/workshop\/[a-z0-9]{10}$/);

		const { page } = await signedIn(browser, 'timekeeper');
		await page.goto(new URL(author.page.url()).pathname);
		await expect(page.getByTestId('clock-preview')).toBeVisible();
		await expect.poll(() => styleOf(dial(page), 'backgroundImage')).toContain('data:image/');
		await page.getByRole('button', { name: 'Use on the board' }).tap();
		await expect(page.getByText('Now the clock for every nomination vote you run')).toBeVisible();
		const looks = () => page.evaluate(() => localStorage.getItem('grim.boardLooks'));
		expect(await looks()).toContain('"clock":"full-moon"');
		// Kept in the Library, where deleting it gives the board the app's own again.
		await page.goto('/library');
		const row = page.getByTestId('library-table').getByRole('button', { name, exact: true });
		await expect(row).toHaveAttribute('data-kind', 'clock');
		await row.tap();
		await row.tap();
		const pane = page.getByRole('dialog', { name }).or(page.getByRole('region', { name }));
		await pane.getByRole('button', { name: `Delete ${name}` }).tap();
		await page
			.getByRole('alertdialog')
			.getByRole('button', { name: /^(Delete|Confirm)$/ })
			.tap();
		await expect(row).toBeHidden();
		expect(await looks()).toContain('"clock":""');
	}
);
