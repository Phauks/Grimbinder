import { expect, test, type Browser, type Page, type TestInfo } from '@playwright/test';
import { listedAdmin, sayWhy, signIn } from './admin.ts';
import { chooseScript, toBoard } from './new-game.ts';
import { openPane } from './players.ts';
import { openTab } from './tabs.ts';
import { toCall, toTable } from './table-rooms.ts';

// Streaming a game (plan M175): the Storyteller allows it, a player agrees and gets the link for
// OBS, and everyone else is asked and sees the mark. Which voices the page is sent is tested in
// worker/room-stream*.test.ts; there is no call service here.

/** A game the Storyteller, on `page`, lets be streamed, and the player's phone about to. */
async function allowedGame(page: Page, browser: Browser, testInfo: TestInfo) {
	await page.goto('/new-game');
	await chooseScript(page, 'First Round');
	await page.getByRole('button', { name: 'Create game' }).tap();
	await toBoard(page);
	const board = new URL(page.url()).pathname;
	await page.goto(`${board}/room`);
	await expect(page.getByRole('status').filter({ hasText: 'Connected' })).toBeVisible();
	const code = (await page.getByTestId('share-code').textContent())!.replace(/\s/g, '');
	await page.goto(board);

	const context = await browser.newContext({ ...testInfo.project.use });
	const phone = await context.newPage();
	await phone.goto(`/join/${code}`);

	const session = await openPane(page, 'Call');
	await openTab(phone, 'Call');
	const stream = phone.getByTestId('stream-this');
	await expect(stream).toBeDisabled();
	await session.getByText('Voice', { exact: true }).tap();
	await session.getByText('Streaming', { exact: true }).tap();
	await expect(stream).toBeEnabled();
	return { context, phone, code, session };
}

/** The player on `phone` agrees, and has their link. */
async function startStream(phone: Page) {
	await phone.getByTestId('stream-this').tap();
	const agree = phone.getByRole('dialog', { name: 'Stream this game' });
	await expect(agree).toContainText('Stream that page only');
	await agree.getByRole('button', { name: 'I agree, make the link' }).tap();
	const adult = phone.getByRole('alertdialog', { name: 'Are you 18 or over?' });
	await adult.getByText('I’m 18 or over').tap();
	await adult.getByRole('button', { name: 'Confirm' }).tap();
}

test('a player streams the game: agreement, link, the question and the mark for all', async ({
	page,
	browser
}, testInfo) => {
	test.setTimeout(90_000);
	const { context, phone, code } = await allowedGame(page, browser, testInfo);
	await startStream(phone);
	const yours = phone.getByRole('dialog', { name: 'Your stream' });
	await yours.getByRole('button', { name: 'Show link' }).tap();
	await expect(yours.getByTestId('stream-link')).toHaveText(
		new RegExp(`/stream#${code}\\.[0-9a-f]{64}$`)
	);
	await expect(yours.getByRole('button', { name: 'End stream' })).toBeInViewport({ ratio: 1 });

	// How to set up OBS, with the link to copy, then back to the stream.
	await yours.getByRole('button', { name: 'Set up OBS' }).tap();
	const guide = phone.getByRole('dialog', { name: 'Set up OBS' });
	await expect(guide.getByRole('listitem')).toHaveCount(6);
	await expect(guide.getByRole('button', { name: 'Copy stream link' })).toBeEnabled();
	await expect(guide.getByTestId('obs-checked')).toContainText(/in OBS \d+\.\d+\.\d+ on /);
	await guide.getByRole('button', { name: 'Done' }).tap();
	await expect(guide).toBeHidden();

	// The Storyteller is asked for their own voice and camera, both off, and sees the mark.
	const ask = page.getByTestId('streamed-you');
	await expect(ask.getByRole('checkbox', { name: 'Stream my voice' })).not.toBeChecked();
	await expect(ask.getByRole('checkbox', { name: 'Stream my camera' })).not.toBeChecked();
	await page.getByRole('button', { name: 'Done' }).tap();
	await expect(page.getByTestId('stream-mark')).toBeVisible();

	// Someone about to join is told first.
	const newcomer = await context.newPage();
	await newcomer.goto('/join-game');
	await newcomer.getByRole('textbox', { name: 'Room Code' }).fill(code);
	await expect(newcomer.getByTestId('game-streamed')).toHaveText('Streamed live');

	await yours.getByRole('button', { name: 'End stream' }).tap();
	await expect(phone.getByTestId('live-mark')).toHaveCount(0);
	await expect(page.getByTestId('live-mark')).toHaveCount(0);
	await context.close();
});

test('a card game on the open table streams, without anybody’s cards @data-check', async ({
	page,
	browser
}, testInfo) => {
	test.setTimeout(90_000);
	await page.addInitScript(() => localStorage.setItem('grim-games-room-name', '"Ana"'));
	await page.goto('/room');
	const shown = page.getByTestId('room-code').first();
	await expect(shown).toHaveText(/^\s*\d{3} \d{3}\s*$/);
	const code = (await shown.textContent())!.replace(/\s/g, '');
	await page.getByTestId('room-open-table').tap();
	await expect(page).toHaveURL(/\/open-table$/);

	const context = await browser.newContext({ ...testInfo.project.use });
	const phone = await context.newPage();
	await phone.addInitScript(() => localStorage.setItem('grim-games-room-name', '"Ben"'));
	await phone.goto(`/join/${code}`);
	await expect(phone.getByTestId('open-table-surface')).toBeVisible();
	const call = await toCall(page);
	await call.getByText('Voice', { exact: true }).tap();
	await call.getByText('Streaming', { exact: true }).tap();
	await toCall(phone);
	await startStream(phone);
	const yours = phone.getByRole('dialog', { name: 'Your stream' });
	await yours.getByRole('button', { name: 'Show link' }).tap();
	const link = (await yours.getByTestId('stream-link').textContent())!;
	await expect(page.getByRole('dialog', { name: 'Ben is streaming this game' })).toBeVisible();
	await page.getByRole('button', { name: 'Done' }).tap();

	const studio = await browser.newContext({ viewport: { width: 1920, height: 1080 } });
	const obs = await studio.newPage();
	await obs.goto(link);
	await expect(obs.getByTestId('stream-title')).toHaveText('Open table');
	await expect(obs.getByTestId('stream-seat')).toHaveText([/Player 1/, /Player 2/]);

	await toTable(page);
	await page.getByTestId('open-table-add').tap();
	const sheet = page.getByRole('dialog', { name: 'Add a piece' });
	await sheet.getByRole('textbox', { name: 'Words on it' }).fill('Queen');
	await sheet.getByRole('button', { name: 'Add', exact: true }).tap();
	await expect(obs.getByTestId('stream-piece')).toHaveText('Queen');
	await page.getByTestId('open-table-surface').getByRole('button', { name: /Queen/ }).tap();
	await page.getByRole('button', { name: 'To my hand' }).tap();
	await expect(obs.getByTestId('stream-piece')).toHaveCount(0);
	await expect(obs.getByTestId('stream-cards')).toHaveText('1');
	await expect(obs.getByText('Queen')).toHaveCount(0);

	await yours.getByRole('button', { name: 'End stream' }).tap();
	await expect(obs.getByTestId('stream-over')).toBeVisible();
	await studio.close();
	await context.close();
});

test('the FAQ leads to setting up OBS before a game', async ({ page }) => {
	await page.goto('/faq');
	await page.getByRole('link', { name: 'Set up OBS' }).tap();
	await expect(page).toHaveURL(/\/extensions\/obs-studio$/);
	const steps = page.getByTestId('obs-steps');
	await expect(steps.getByRole('listitem')).toHaveCount(6);
	// The link to copy comes with a game; OBS's own site is always there.
	await expect(steps.getByRole('button', { name: 'Copy stream link' })).toHaveCount(0);
	await expect(steps.getByRole('link', { name: 'OBS website' })).toHaveAttribute(
		'href',
		'https://obsproject.com'
	);
});

test('someone reports a stream, and an admin ends it from the report', async ({
	page,
	browser
}, testInfo) => {
	test.setTimeout(120_000);
	const { context, phone, code, session } = await allowedGame(page, browser, testInfo);
	await startStream(phone);
	await page.getByTestId('streamed-you').waitFor();
	await page.getByRole('button', { name: 'Done' }).tap();
	// Your own stream is ended, not reported.
	await phone
		.getByRole('dialog', { name: 'Your stream' })
		.getByRole('button', { name: 'Done' })
		.tap();
	await expect(phone.getByTestId('stream-report')).toBeDisabled();

	await session.getByTestId('stream-report').tap();
	const form = page.getByRole('dialog', { name: 'Report' });
	const title = `Live stream ${Date.now()}`;
	await form.getByRole('textbox', { name: 'Title' }).fill(title);
	await form.getByRole('textbox', { name: 'Description' }).fill('They show my name.');
	await form.getByRole('textbox', { name: 'Contact' }).fill('sender on Discord');
	await form.getByRole('combobox', { name: 'What is wrong' }).tap();
	await page.getByRole('option', { name: 'Private details or a secret recording' }).tap();
	await form.getByRole('button', { name: 'See what’s sent' }).tap();
	await expect(form).toContainText('Which game it is and when its stream started.');
	await form.getByRole('button', { name: 'Confirm' }).tap();
	await expect(form.getByTestId('report-sent')).toBeVisible();

	const desk = await browser.newContext({ ...testInfo.project.use });
	const admin = await desk.newPage();
	await signIn(admin, listedAdmin(testInfo, 6));
	await admin.goto('/reports');
	await admin.getByTestId('reports').getByRole('button', { name: title }).tap();
	const about = admin.getByTestId('report-message');
	await expect(about).toContainText(`${code.slice(0, 3)} ${code.slice(3)}, `);
	await admin
		.getByTestId('report-actions')
		.getByRole('button', { name: /^End the stream/ })
		.tap();
	await sayWhy(admin, 'End this stream?', 'End');
	await expect(about).toContainText('Ended: ');

	await expect(page.getByTestId('live-mark')).toHaveCount(0);
	await expect(phone.getByTestId('live-mark')).toHaveCount(0);
	await expect(phone.getByTestId('stream-this')).toBeDisabled();
	await desk.close();
	await context.close();
});
