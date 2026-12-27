import { itemAction, libraryAdd, rowAction } from './library-actions.ts';
import { expect, test, type Locator, type Page } from '@playwright/test';
import moon from '../src/lib/core/nomination-clock/full-moon.fixture.json' with { type: 'json' };
import { demoRoom, join } from './demo-room.ts';
import { signedIn } from './friends.ts';
import { closePane } from './players.ts';
import { recording, silence } from './recordings.ts';
import { sayNoAi } from './publish-dialog.ts';
import { openBoardTheme } from './theme.ts';

// Trevor, 2026-12-22: "Allow workshop item to replace the clock for nominations"; of the mockups
// he picked "A to start", a creator's own face and hand, then "Both, A first": every other part
// of the clock. What a clock file may hold is clock-file.test.ts's.

const file = (name: string, picture: string) => ({
	name: `${name}.webp`,
	mimeType: 'image/webp',
	buffer: Buffer.from(picture.split(',')[1], 'base64')
});

const styleOf = (part: Locator, property: 'backgroundImage' | 'borderImageSource') =>
	part.evaluate((el, name) => getComputedStyle(el)[name], property);
const dial = (page: Page) => page.getByTestId('nomination-vote').locator('.dial');
const hand = (page: Page) => page.getByTestId('vote-clock-hand');

/** Puts a clock of the Library on the demo game's board, whose nominations open a vote. */
async function useClock(page: Page, board: string, name: string) {
	await page.goto(board);
	const theme = await openBoardTheme(page, 'Board');
	await theme.getByRole('combobox', { name: 'Nomination clock' }).tap();
	await page.getByRole('option', { name }).tap();
	await closePane(page);
	const id = new URL(board).pathname.split('/')[2];
	await page.evaluate(
		(key) => localStorage.setItem(key, JSON.stringify({ phoneVotes: true })),
		`grim-games:game-settings:v1:${id}`
	);
	await page.reload();
}

/** Eve nominates Gus, which opens the vote. */
async function nominate(page: Page) {
	await page.getByTestId('seat').nth(4).getByTestId('nomination-marks').tap();
	await page
		.getByRole('dialog', { name: 'Who did Eve nominate?' })
		.getByText('Gus', { exact: true })
		.tap();
}

test('a clock made from pictures is on the board and on the phones', async ({
	page,
	browser
}, info) => {
	test.slow();
	const code = await demoRoom(page);
	const board = page.url();
	await page.goto('/library');
	await (await libraryAdd(page, 'New nomination clock')).tap();
	const maker = page.getByRole('dialog', { name: 'New nomination clock' });
	const confirm = maker.getByRole('button', { name: 'Confirm' });
	await maker.getByRole('textbox', { name: 'Name' }).fill('Full moon');
	await maker.getByTestId('clock-face-file').setInputFiles(file('face', moon.face));
	await expect.poll(() => styleOf(dial(page), 'backgroundImage')).toContain('data:image/');
	// A clock needs both of its pictures.
	await expect(confirm).toBeDisabled();
	await maker.getByTestId('clock-hand-file').setInputFiles(file('hand', moon.hand.picture));
	await expect.poll(() => styleOf(hand(page), 'borderImageSource')).toContain('data:image/');
	// The parts it can do without: chosen, taken away again, and one of them kept.
	const remove = maker.getByRole('button', { name: 'Remove Behind the clock' });
	await expect(remove).toBeDisabled();
	await maker.getByTestId('clock-behind-file').setInputFiles(file('sky', moon.face));
	await expect(page.getByTestId('vote-clock-behind')).toBeVisible();
	await remove.tap();
	await expect(page.getByTestId('vote-clock-behind')).toHaveCount(0);
	await maker.getByTestId('clock-counted-file').setInputFiles(file('star', moon.face));
	await expect(maker.locator('.slot.own')).toHaveCount(3);
	const hear = maker.getByRole('button', { name: 'Play Each vote' });
	await expect(hear).toBeDisabled();
	await maker.getByTestId('clock-vote-sound-file').setInputFiles(recording('tick.wav'));
	await expect(hear).toBeEnabled();
	// Nothing in its rows is wider than the screen.
	const rows = maker.getByTestId('clock-maker');
	expect(await rows.evaluate((el) => el.scrollWidth - el.clientWidth)).toBeLessThanOrEqual(0);
	await maker.getByLabel('Numbers', { exact: true }).fill('#1b2440');
	await maker.getByText('Hand ticks from seat to seat', { exact: true }).tap();
	// A bulb for each player round its edge, in place of a line.
	await expect(page.getByTestId('vote-rim')).toHaveAttribute('data-rim', 'lines');
	await maker.getByText('Bulbs', { exact: true }).tap();
	await expect(page.getByTestId('vote-rim')).toHaveAttribute('data-rim', 'bulbs');
	await maker.getByText('Segments', { exact: true }).tap();
	await page.screenshot({ path: `test-results/clock-maker-${info.project.name}.png` });
	await confirm.tap();
	await expect(maker).toBeHidden();
	const opened = page
		.getByRole('dialog', { name: 'Full moon' })
		.or(page.getByRole('region', { name: 'Full moon' }));
	await expect(opened.getByTestId('clock-preview')).toBeVisible();

	await useClock(page, board, 'Full moon');
	const cat = await join(browser, info.project.use, code, 'Cat');
	await nominate(page);
	for (const screen of [page, cat]) {
		await expect.poll(() => styleOf(dial(screen), 'backgroundImage')).toContain('data:image/');
		await expect(dial(screen)).toHaveCSS('color', 'rgb(27, 36, 64)');
		await expect(screen.getByTestId('vote-rim')).toHaveAttribute('data-rim', 'segments');
		await expect(screen.getByTestId('saloon-clock')).toHaveCount(0);
		await expect(screen.getByTestId('vote-count')).toContainText('0');
	}
	// The app's own count still runs on it.
	await cat.getByRole('button', { name: 'Raise hand' }).tap();
	await page.getByRole('button', { name: 'Start the count' }).tap();
	await expect(cat.getByTestId('vote-count')).toContainText('1', { timeout: 15_000 });
	// The hand is out while it counts.
	for (const screen of [page, cat])
		await expect.poll(() => styleOf(hand(screen), 'borderImageSource')).toContain('data:image/');
	await page.screenshot({ path: `test-results/clock-board-${info.project.name}.png` });
	await cat.screenshot({ path: `test-results/clock-phone-${info.project.name}.png` });

	await expect(cat.locator('.slot.own')).toHaveCount(1);

	// Back to the app's own, on every screen.
	const again = await openBoardTheme(page, 'Board');
	await again.getByRole('combobox', { name: 'Nomination clock' }).tap();
	await page.getByRole('option', { name: 'Built in' }).tap();
	await expect(cat.getByTestId('saloon-clock')).toBeVisible();
});

test('every part of a clock is on the board and the phones, and the Town Square plays its sounds', async ({
	page,
	browser
}, info) => {
	test.slow();
	const code = await demoRoom(page);
	const board = page.url();
	const audio = `data:audio/wav;base64,${silence().toString('base64')}`;
	await page.goto('/library');
	await page.getByLabel('Script file').setInputFiles({
		name: 'moon.json',
		mimeType: 'application/json',
		buffer: Buffer.from(
			JSON.stringify({
				...moon,
				behind: moon.face,
				enough: { face: moon.hand.picture, numbers: '#ff0000' },
				plate: { ...moon.hand, text: '#00ff00' },
				marks: {
					raised: moon.face,
					counted: moon.hand.picture,
					nominator: moon.face,
					nominated: moon.face
				},
				sounds: { vote: audio }
			})
		)
	});
	await expect(page.getByTestId('clock-preview')).toBeVisible();
	await useClock(page, board, 'Full moon');

	const cat = await join(browser, info.project.use, code, 'Cat');
	const town = await (await browser.newContext(info.project.use)).newPage();
	// Counts what plays, as a page can't hear itself.
	await town.addInitScript(() => {
		const start = AudioBufferSourceNode.prototype.start;
		AudioBufferSourceNode.prototype.start = function (...args) {
			document.documentElement.dataset.played = 'yes';
			return start.apply(this, args);
		};
	});
	await town.goto(`/town/${code}`);
	await expect(town.getByTestId('grim-seat')).toHaveCount(8);
	await town.getByTestId('public-town').tap();

	await nominate(page);
	for (const screen of [page, cat, town]) {
		await expect(screen.getByTestId('vote-clock-behind')).toBeVisible();
		const name = screen.locator('.nominee.plated .player-badge');
		await expect(name).toContainText('Gus');
		await expect(name).toHaveCSS('color', 'rgb(0, 255, 0)');
		// The plate's ends leave the name its room.
		const cut = (el: Element) => el.scrollWidth - el.clientWidth;
		expect(await name.locator('.trim').evaluate(cut)).toBeLessThanOrEqual(0);
	}
	await cat.getByRole('button', { name: 'Raise hand' }).tap();
	await expect(town.locator('.slot.own')).toHaveCount(3);
	await expect(town.locator('html')).not.toHaveAttribute('data-played');
	await page.getByRole('button', { name: 'Start the count' }).tap();
	await expect(town.getByTestId('vote-count')).toContainText('1', { timeout: 15_000 });
	await expect(town.locator('html')).toHaveAttribute('data-played', 'yes');
	for (const [at, screen] of Object.entries({ board: page, phone: cat, town }))
		await screen.screenshot({ path: `test-results/clock-parts-${at}-${info.project.name}.png` });
});

test('a scene shows a picture for each stage of the vote, with a glow on the seat counted', async ({
	page
}, info) => {
	test.slow();
	await demoRoom(page);
	const board = page.url();
	await page.goto('/library');
	await (await libraryAdd(page, 'New nomination clock')).tap();
	const maker = page.getByRole('dialog', { name: 'New nomination clock' });
	const confirm = maker.getByRole('button', { name: 'Confirm' });
	await maker.getByRole('textbox', { name: 'Name' }).fill('The scales');
	await maker.getByRole('radiogroup').getByText('Scene', { exact: true }).tap();
	await expect(maker.getByTestId('clock-face-file')).toHaveCount(0);
	await maker.getByTestId('clock-none-file').setInputFiles(file('level', moon.face));
	await expect.poll(() => styleOf(dial(page), 'backgroundImage')).toContain('data:image/');
	const level = await styleOf(dial(page), 'backgroundImage');
	// It needs its first picture and its last.
	await expect(confirm).toBeDisabled();
	await maker
		.getByTestId('clock-enough-stage-file')
		.setInputFiles(file('tipped', moon.hand.picture));
	// The preview goes to the stage just chosen.
	await expect.poll(() => styleOf(dial(page), 'backgroundImage')).not.toBe(level);
	await page.screenshot({ path: `test-results/scene-maker-${info.project.name}.png` });
	await confirm.tap();
	await expect(maker).toBeHidden();

	await useClock(page, board, 'The scales');
	await nominate(page);
	await expect.poll(() => styleOf(dial(page), 'backgroundImage')).toBe(level);
	await expect(hand(page)).toHaveCount(0);
	await expect(page.getByTestId('vote-reached')).toHaveCount(0);
	await page.getByRole('button', { name: 'Start the count' }).tap();
	await expect(page.getByTestId('vote-reached')).toBeVisible();
	await page.screenshot({ path: `test-results/scene-board-${info.project.name}.png` });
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
		await (await itemAction(opened, 'Publish to the Workshop')).tap();
		const publish = author.page.getByRole('dialog', { name: `Publish ${name}` });
		await publish.getByLabel('Updates', { exact: true }).fill('First version.');
		await sayNoAi(publish);
		await publish.getByRole('button', { name: 'Publish', exact: true }).tap();
		await expect(author.page).toHaveURL(/\/workshop\/[a-z0-9]{10}$/);

		const { page } = await signedIn(browser, 'timekeeper');
		await page.goto(new URL(author.page.url()).pathname);
		await expect(page.getByTestId('clock-preview')).toBeVisible();
		await expect.poll(() => styleOf(dial(page), 'backgroundImage')).toContain('data:image/');
		await page.getByRole('button', { name: 'Use on the board' }).tap();
		await expect(
			page.getByText('This is now the clock for every nomination vote you run')
		).toBeVisible();
		const looks = () => page.evaluate(() => localStorage.getItem('grim.boardLooks'));
		expect(await looks()).toContain('"clock":"full-moon"');
		// Kept in the Library, where deleting it gives the board the app's own again.
		await page.goto('/library');
		const row = page
			.getByTestId('library-table')
			.getByRole('button', { name: new RegExp(`^${name}`) });
		await expect(row).toHaveAttribute('data-kind', 'clock');
		await (await rowAction(page, name, 'Delete')).tap();
		await page
			.getByRole('alertdialog')
			.getByRole('button', { name: /^(Delete|Confirm)$/ })
			.tap();
		await expect(row).toBeHidden();
		expect(await looks()).toContain('"clock":""');
	}
);
