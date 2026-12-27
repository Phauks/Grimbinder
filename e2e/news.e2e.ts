import { readFileSync } from 'node:fs';
import { expect, test, type Locator, type Page } from '@playwright/test';
import { listedAdmin, signIn } from './admin.ts';
import { goTo, menuAt } from './shell.ts';

// News (plan M211; Trevor, 2026-12-27: "where we can post the videos to be watched", with
// "scheduling news items"): an admin writes a post with its video, now, on a date or as a draft,
// and anyone reads and watches it, signed in or not.

/** Three seconds in VP9, which the tests' Chromium plays. */
const VIDEO = readFileSync(new URL('./news-video.mp4', import.meta.url));

/** The local server is kept between runs, so each run's titles are its own. */
const named = (title: string) => `${title} ${Date.now().toString(36)}`;

const form = (page: Page, title = 'New post') => page.getByRole('dialog', { name: title });

async function chooseFile(page: Page, name: string, file: Parameters<typeof give>[1]) {
	await form(page)
		.getByRole('button', { name: `Choose ${name}` })
		.tap();
	await give(page, file);
}
const give = (page: Page, file: { name: string; mimeType: string; buffer: Buffer }) =>
	page.getByTestId('news-file').setInputFiles(file);

async function pickTime(page: Page, choice: string) {
	await form(page).getByRole('combobox', { name: 'Goes live' }).tap();
	await page.getByRole('option', { name: choice }).tap();
}

test('an admin posts a video, and anyone watches it', async ({ page, browser }, testInfo) => {
	await signIn(page, listedAdmin(testInfo, 28));
	await goTo(page, 'App', 'News');
	await page.getByRole('button', { name: 'New post' }).tap();
	const title = named('Watch this');
	const post = form(page);
	await expect(post.getByRole('button', { name: 'Post', exact: true })).toBeDisabled();
	await post.getByLabel('Title').fill(title);
	await post.getByLabel('Text').fill('First words.\n\nMore at https://example.com/more.');
	await expect(post.getByRole('button', { name: 'Choose Captions' })).toBeDisabled();

	await chooseFile(page, 'Video', { name: 'v.mp4', mimeType: 'video/mp4', buffer: VIDEO });
	await expect(post.getByRole('listitem').filter({ hasText: 'From the video' })).toBeVisible();
	await expect(post.getByRole('listitem').first()).toContainText('0:03');
	await chooseFile(page, 'Captions', {
		name: 'launch.vtt',
		mimeType: 'text/vtt',
		buffer: Buffer.from('WEBVTT\n\n00:00.000 --> 00:02.000\nHello')
	});
	await expect(post.getByText('launch.vtt')).toBeVisible();
	await post.getByRole('button', { name: 'Post', exact: true }).tap();
	await expect(post).toBeHidden();
	await expect(page.getByTestId('news-lead')).toContainText('First words.');

	// Someone signed out, on a device that hasn't opened News.
	const context = await browser.newContext();
	const reader = await context.newPage();
	const asked: string[] = [];
	reader.on('request', (request) => asked.push(request.url()));
	await reader.goto('/');
	await goTo(reader, 'App', 'News');
	const lead = reader.getByTestId('news-lead');
	// Tests at once may post after this one, so its row or the top of the page.
	const mine = lead
		.filter({ hasText: title })
		.or(reader.getByRole('row').filter({ hasText: title }));
	await mine.getByRole('link').first().tap();
	await expect(reader.getByRole('heading', { level: 1, name: title })).toBeVisible();
	await expect(reader.getByRole('link', { name: 'https://example.com/more' })).toBeVisible();
	await expect(reader.getByRole('button', { name: 'New post' })).toHaveCount(0);
	expect(asked.filter((url) => url.endsWith('.mp4'))).toEqual([]);

	const play = reader.getByRole('button', { name: `Play ${title}` });
	expect((await play.boundingBox())!.height).toBeGreaterThanOrEqual(44);
	await play.tap();
	const video = reader.locator('video');
	await expect
		.poll(() => video.evaluate((v: HTMLVideoElement) => v.currentTime))
		.toBeGreaterThan(0.2);
	await expect(video.locator('track')).toHaveCount(1);
	// Moving to a place in it needs an answer with only that stretch.
	await video.evaluate((v: HTMLVideoElement) => (v.currentTime = 2.5));
	await expect
		.poll(() => video.evaluate((v: HTMLVideoElement) => v.currentTime))
		.toBeGreaterThanOrEqual(2.5);
	await context.close();
});

test('a scheduled post and a draft wait where only admins see them', async ({
	page,
	browser
}, testInfo) => {
	await signIn(page, listedAdmin(testInfo, 29));
	await page.goto('/news');
	const [later, draft] = [named('Later'), named('Draft')];
	const open = async (title: string) => {
		await page.getByRole('button', { name: 'New post' }).tap();
		await form(page).getByLabel('Title').fill(title);
		await form(page).getByLabel('Text').fill('Words');
	};

	await open(later);
	const date = form(page).getByLabel('Date', { exact: true });
	await expect(date).toBeDisabled();
	await pickTime(page, 'On a date');
	await expect(date).toBeEnabled();
	await date.fill('2020-01-01');
	const schedule = form(page).getByRole('button', { name: 'Schedule' });
	await expect(schedule).toBeDisabled();
	await date.fill('2099-01-08');
	await schedule.tap();
	await expect(form(page)).toBeHidden();

	await open(draft);
	await pickTime(page, 'Not yet');
	await form(page).getByRole('button', { name: 'Save draft' }).tap();
	await expect(form(page)).toBeHidden();

	const waiting = page.getByTestId('news-waiting');
	await expect(waiting.getByRole('row').filter({ hasText: later })).toContainText('9:00');
	await expect(waiting.getByRole('row').filter({ hasText: draft })).toContainText('Draft');

	const context = await browser.newContext();
	const reader = await context.newPage();
	const id = later.toLowerCase().replaceAll(' ', '-');
	await reader.goto(`/news/${id}`);
	await expect(reader.getByText('This post is gone.')).toBeVisible();

	// Posted early.
	await waiting.getByRole('button', { name: `Edit ${later}` }).tap();
	const edit = form(page, 'Edit post');
	await expect(edit.getByLabel('Date', { exact: true })).toHaveValue('2099-01-08');
	await edit.getByRole('combobox', { name: 'Goes live' }).tap();
	await page.getByRole('option', { name: 'Now' }).tap();
	await edit.getByRole('button', { name: 'Post', exact: true }).tap();
	await expect(edit).toBeHidden();
	await reader.reload();
	await expect(reader.getByRole('heading', { level: 1, name: later })).toBeVisible();
	await context.close();

	await waiting.getByRole('link', { name: draft }).tap();
	await page.getByRole('button', { name: 'More actions' }).tap();
	await page.getByRole('menuitem', { name: 'Delete' }).tap();
	await page.getByRole('alertdialog').getByRole('button', { name: 'Confirm' }).tap();
	await expect(page).toHaveURL(/\/news$/);
	await expect(page.getByRole('link', { name: draft })).toHaveCount(0);
});

test('the menu counts news until it is opened @data-check', async ({ page }) => {
	const post = (id: string, at: number) => ({ id, title: id, text: 'Words', at });
	const posts = [post('newest', 2000), post('older', 1000)];
	await page.route('**/api/news', (route) => route.fulfill({ json: { posts } }));
	await page.goto('/about');
	const count = (menu: Locator) => menu.getByTestId('news-count');
	await expect(count(await menuAt(page, 'App'))).toHaveText('1');
	await goTo(page, 'App', 'News');
	await expect(page.getByTestId('news-lead')).toContainText('newest');
	await expect(page.getByRole('link', { name: 'older' })).toBeVisible();
	const menu = await menuAt(page, 'App');
	await expect(menu.getByRole('link', { name: /^News/ })).toBeVisible();
	await expect(count(menu)).toHaveCount(0);
});
