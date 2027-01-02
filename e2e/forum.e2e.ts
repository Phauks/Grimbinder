import { expect, test, type Page } from '@playwright/test';
import {
	POSTS_A_PAGE,
	type ForumList,
	type ForumListRequest,
	type ForumThread
} from '../src/lib/core/forum/forum.ts';
import { listedAdmin, signIn } from './admin.ts';
import { expectNothingCovered } from './occlusion.ts';
import { forumEmail, mayWrite, member, sayAdult } from './forum-people.ts';
import { goTo, menuAt } from './shell.ts';

// The forum (Trevor, 2026-12-23: "A: In the app, one list"), for everyone signed in and old
// enough. Who may do what is in worker/forum/forum.test.ts; these are the screens.

const posts = (page: Page) => page.getByTestId('forum-posts').getByRole('listitem');
/** Every reply on the page, the answer first. */
const replies = (page: Page) => page.getByTestId(/^forum-(answer|replies)$/).getByRole('listitem');

test('the forum is in the menu, and asks someone signed out to sign in', async ({ page }) => {
	await page.goto('/');
	await goTo(page, 'Social', 'Forum');
	await expect(page).toHaveURL(/\/forum$/);
	await expect(page.getByTestId('sign-in')).toContainText(
		'Sign in to read and write in the forum.'
	);
	await expect(page.getByRole('button', { name: 'New post' })).toHaveCount(0);
	await expectNothingCovered(page);
});

test('someone starts a post, answers in it and marks what settled it', async ({ page }) => {
	test.slow();
	await signIn(page, forumEmail());
	await goTo(page, 'Social', 'Forum');
	await expect(page).toHaveURL(/\/forum$/);

	// The first time, it asks for 18 or over before there is anything to read, and for the rules
	// before anything is typed.
	await expect(page.getByText('The forum is for people 18 or over')).toBeVisible();
	await expect(page.getByRole('button', { name: 'New post' })).toHaveCount(0);
	await page.getByRole('button', { name: 'Say you are 18 or over' }).tap();
	const adult = page.getByRole('alertdialog', { name: 'Are you 18 or over?' });
	await expect(adult).toContainText('You’ll be reading and writing with people you don’t know');
	await adult.getByText('I’m 18 or over').tap();
	await adult.getByRole('button', { name: 'Confirm' }).tap();
	const title = `Two votes tie ${Date.now()}`;
	await page.getByRole('button', { name: 'New post' }).tap();
	const form = page.getByRole('dialog', { name: 'New post' });
	const rules = page.getByRole('dialog', { name: 'Rules' });
	await expect(rules).toContainText('Be kind.');
	const terms = rules.getByTestId('forum-terms').getByRole('link');
	await expect(terms).toHaveCount(4);
	await rules.getByRole('button', { name: 'Accept' }).tap();
	// Its button shows what is missing.
	await form.getByRole('button', { name: 'Post' }).tap();
	const titleBox = form.getByRole('textbox', { name: 'Title' });
	await expect(titleBox).toBeFocused();
	await expect(titleBox).toHaveAttribute('aria-invalid', 'true');
	await titleBox.fill(title);
	await form
		.getByRole('textbox', { name: 'Post' })
		.fill('Who dies?\n\nSee https://example.com/tie');
	await form.getByRole('combobox', { name: 'Board' }).tap();
	await page.getByRole('option', { name: 'Rulings' }).tap();
	// Closed before it was sent, it is all still there.
	await form.getByRole('button', { name: 'Cancel' }).tap();
	await page.getByRole('button', { name: 'New post' }).tap();
	await expect(titleBox).toHaveValue(title);
	await expect(form.getByRole('combobox', { name: 'Board' })).toContainText('Rulings');
	await form.getByRole('button', { name: 'Post' }).tap();

	// Its own page, where a new account's address is only words.
	await expect(page).toHaveURL(/\/forum\/\d+$/);
	await expect(page.getByRole('heading', { level: 1 })).toHaveText(title);
	await expect(page.getByTestId('page-facts')).toContainText('Rulings');
	await expect(page.getByRole('link', { name: 'https://example.com/tie' })).toHaveCount(0);

	// Reply in the top bar goes to the box, and what is typed there outlives a reload.
	const box = page.getByRole('textbox', { name: 'Your reply' });
	await page.getByTestId('page-actions').getByRole('button', { name: 'Reply' }).tap();
	await expect(box).toBeFocused();
	await box.fill('Nobody.');
	await page.reload();
	await expect(box).toHaveValue('Nobody.');
	await page.getByRole('button', { name: 'Reply', exact: true }).last().tap();
	await expect(box).toHaveValue('');
	await expect(replies(page)).toHaveCount(1);
	await replies(page)
		.getByRole('button', { name: /^Reply to / })
		.tap();
	const under = page.getByRole('dialog', { name: /^Reply to / });
	await under.getByRole('textbox', { name: 'Your reply' }).fill('Thank you.');
	await under.getByRole('button', { name: 'Reply' }).tap();
	await expect(replies(page)).toHaveText([/Nobody\./, /Thank you\./]);

	await replies(page)
		.first()
		.getByRole('button', { name: /^More for / })
		.tap();
	await page.getByRole('menuitem', { name: 'Mark as the answer' }).tap();
	await expect(page.getByTestId('forum-answer').getByRole('listitem')).toHaveText([
		/Answer.*Nobody\./s,
		/Thank you\./
	]);
	await expectNothingCovered(page);

	// Back in the list: settled, with both replies counted, and found by its words.
	await page.getByRole('link', { name: 'Forum' }).last().tap();
	await page.getByRole('searchbox', { name: 'Search posts' }).fill(title);
	await expect(posts(page)).toHaveText([new RegExp(title)]);
	await expect(posts(page)).toContainText('Rulings');
	await expect(posts(page)).toContainText('Answered');
	await expect(posts(page)).toContainText('2 replies');
	await expectNothingCovered(page);
	await page.getByRole('searchbox', { name: 'Search posts' }).fill('');
	await page.getByRole('combobox', { name: 'Board' }).tap();
	await page.getByRole('option', { name: 'Your posts' }).tap();
	await expect(page).toHaveURL(/#board=mine$/);
	await expect(posts(page)).toHaveText([new RegExp(title)]);

	// Deleted by whoever wrote it: the reply goes, and the post with everything in it.
	await posts(page).getByRole('link', { name: title }).tap();
	for (const left of [1, 0]) {
		await replies(page)
			.last()
			.getByRole('button', { name: /^More for / })
			.tap();
		await page.getByRole('menuitem', { name: 'Delete' }).tap();
		const sure = page.getByRole('alertdialog', { name: 'Delete this reply?' });
		await sure.getByRole('button', { name: 'Confirm' }).tap();
		await expect(replies(page)).toHaveCount(left);
	}
	await page.getByRole('button', { name: /^More for / }).tap();
	await page.getByRole('menuitem', { name: 'Delete' }).tap();
	await page
		.getByRole('alertdialog', { name: 'Delete this post?' })
		.getByRole('button', { name: 'Confirm' })
		.tap();
	await expect(page).toHaveURL(/\/forum(#|$)/);
	await expect(page.getByTestId('forum-posts')).toHaveCount(0);
});

test('the pages of the list are at the bottom of the screen, however many posts there are', async ({
	page
}) => {
	test.slow();
	await signIn(page, forumEmail());
	await mayWrite(page);
	let count = 947;
	const asked: ForumListRequest[] = [];
	await page.route('**/api/forum/list', async (route) => {
		const ask = route.request().postDataJSON() as ForumListRequest;
		asked.push(ask);
		const from = (ask.page - 1) * POSTS_A_PAGE;
		const list = Array.from({ length: Math.min(POSTS_A_PAGE, count - from) }, (_, i) => ({
			n: count - from - i,
			board: 'general' as const,
			title: `Post ${from + i + 1}`,
			at: 1,
			lastAt: 1,
			replies: 6,
			pinned: false,
			closed: false,
			settled: false
		}));
		const pages = Math.ceil(count / POSTS_A_PAGE);
		const json = { posts: list, page: ask.page, pages, count, asOf: 5, accepted: true };
		await route.fulfill({ json: json satisfies ForumList });
	});
	// Read here when it had four replies.
	const { user } = await (await page.request.get('/api/auth/session')).json();
	await page.evaluate(
		(seen) => localStorage.setItem('grim-games:forum-seen', JSON.stringify(seen)),
		{ by: user.id, posts: [['947', 4]] }
	);
	await page.goto('/forum');
	const foot = page.getByTestId('page-foot');
	const atBottom = async () => {
		const box = (await foot.boundingBox())!;
		expect(Math.round(box.y + box.height)).toBe(page.viewportSize()!.height);
	};
	await expect(posts(page).first()).toContainText('2 new');
	await expect(posts(page).nth(1)).not.toContainText('new');
	await atBottom();
	await expectNothingCovered(page);

	// Any page in two presses, from the top of the list, with nothing hidden under the bar.
	await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
	await expect(posts(page).last()).toBeInViewport({ ratio: 1 });
	await atBottom();
	const jump = foot.getByRole('combobox', { name: 'Pages' });
	if (await jump.isVisible()) {
		await jump.tap();
		await page.getByRole('option', { name: 'Page 48 of 48' }).tap();
	} else await foot.getByRole('button', { name: 'Page 48' }).tap();
	await expect(posts(page)).toHaveCount(7);
	await expect(posts(page).first()).toBeInViewport({ ratio: 1 });
	await expect(foot.getByRole('button', { name: 'Next page' })).toBeDisabled();
	expect(asked.at(-1)).toEqual({ page: 48, asOf: 5 });
	await atBottom();

	// The address has the page: the browser's own Back and a reload keep it.
	await foot.getByRole('button', { name: 'Previous page' }).tap();
	await expect(posts(page).first()).toContainText('Post 921');
	await expect(page).toHaveURL(/#page=47$/);
	await page.goBack();
	await expect(posts(page).first()).toContainText('Post 941');
	await page.reload();
	await expect(posts(page).first()).toContainText('Post 941');

	// A page that can't be loaded leaves these posts.
	await page.route('**/api/forum/list', (route) => route.abort());
	await foot.getByRole('button', { name: 'Previous page' }).tap();
	await expect(page.getByText('Couldn’t load the forum')).toBeVisible();
	await expect(posts(page).first()).toContainText('Post 941');
	await page.unroute('**/api/forum/list');

	// With a few, it is in the same place, and only counts them.
	count = 4;
	await page.route('**/api/forum/list', (route) =>
		route.fulfill({
			json: { posts: [], page: 1, pages: 1, count, asOf: 5, accepted: true } satisfies ForumList
		})
	);
	await page.goto('/forum');
	await expect(foot).toHaveText('4 posts');
	await atBottom();
});

test('a long post has its answer first and its replies in pages', async ({ page }) => {
	await signIn(page, forumEmail());
	await mayWrite(page);
	const words = { writer: { username: 'priya', icon: null }, at: 1, links: true, mine: false };
	const thread = {
		post: {
			n: 5,
			board: 'rulings',
			title: 'A long one',
			writer: words.writer,
			at: 1,
			lastAt: 1,
			replies: 120,
			pinned: false,
			closed: false,
			settled: true
		},
		accepted: true,
		words: { ...words, text: 'Who dies?' },
		replies: Array.from({ length: 120 }, (_, i) => ({
			...words,
			id: `r${i + 1}`,
			text: `Reply number ${i + 1}.`,
			settled: i === 80
		}))
	} satisfies ForumThread;
	await page.route('**/api/forum/posts/5', (route) => route.fulfill({ json: thread }));
	await page.goto('/forum/5');
	await expect(page.getByTestId('forum-answer')).toContainText('Reply number 81.');
	await expect(page.getByRole('heading', { name: 'Other replies' })).toContainText('119');
	const others = page.getByTestId('forum-replies').getByRole('listitem');
	await expect(others).toHaveCount(50);
	const foot = page.getByTestId('page-foot');
	await foot.getByRole('button', { name: 'Next page' }).tap();
	await expect(others.first()).toContainText('Reply number 51.');
	await expect(others.first()).toBeInViewport({ ratio: 1 });
	await expect(page).toHaveURL(/\/forum\/5#page=2$/);
	await foot.getByRole('button', { name: 'Next page' }).tap();
	await expect(others).toHaveCount(19);
	await page.reload();
	await expect(others).toHaveCount(19);
	await page.getByTestId('page-actions').getByRole('button', { name: 'Reply' }).tap();
	await expect(page.getByRole('textbox', { name: 'Your reply' })).toBeInViewport({ ratio: 1 });
	await expectNothingCovered(page);
});

test('three people report a post, and it is hidden until an admin looks', async ({
	browser,
	page
}, testInfo) => {
	test.slow();
	const title = `Rude ${Date.now()}`;
	const writer = await member(browser);
	const post = { board: 'general', title, text: 'You are all fools.' };
	const started = (await (await writer.send('/api/forum/posts', post)).json()) as ForumThread;
	const { n } = started.post;

	// Reported from its menu, saying what is wrong.
	const reporter = await member(browser);
	await reporter.page.goto(`/forum/${n}`);
	await reporter.page.getByRole('button', { name: /^More for / }).tap();
	await reporter.page.getByRole('menuitem', { name: 'Report' }).tap();
	const form = reporter.page.getByTestId('report-form');
	await expect(form.getByLabel('Description')).toHaveValue(/You are all fools\./);
	await form.getByRole('combobox', { name: 'What is wrong' }).tap();
	await reporter.page.getByRole('option', { name: 'Harassment, threats or hate' }).tap();
	await reporter.page
		.getByRole('dialog', { name: 'Report' })
		.getByRole('button', { name: 'Confirm' })
		.tap();
	await expect(reporter.page.getByTestId('report-sent')).toBeVisible();

	// Two more people do, and it is gone for everyone but its writer and the admins.
	for (let more = 0; more < 2; more++) {
		const other = await member(browser);
		await other.send('/api/reports', {
			kind: 'removal',
			title: 'Rude',
			body: 'Rude',
			rule: 'harassment',
			message: { chat: 'forum', line: String(n) }
		});
	}
	await reporter.page.goto(`/forum/${n}`);
	await expect(reporter.page.getByText('This post is no longer here.')).toBeVisible();
	await writer.page.goto(`/forum/${n}`);
	await expect(writer.page.getByText('Hidden because 3 people reported it.')).toBeVisible();
	await expect(writer.page.getByText('Nobody can reply until we’ve looked')).toBeVisible();
	await expectNothingCovered(writer.page);

	// It waits for the admins in the menu, on the forum's list and on Reports.
	await page.goto('/account');
	await signIn(page, listedAdmin(testInfo, 12));
	const menu = await menuAt(page, 'Social');
	await expect(menu.getByTestId('forum-count')).toBeVisible();
	await menu.getByRole('link', { name: 'Forum' }).tap();
	const age = page.getByRole('button', { name: 'Say you are 18 or over' });
	const board = page.getByRole('combobox', { name: 'Board' });
	await expect(age.or(board).first()).toBeVisible();
	if (await age.isVisible()) {
		await age.tap();
		await sayAdult(page);
	}
	await board.tap();
	await page.getByRole('option', { name: 'Hidden by reports' }).tap();
	const row = posts(page).filter({ hasText: title });
	await expect(row).toContainText('Hidden by reports');
	await expectNothingCovered(page);

	// Put back by an admin, for whoever reported it to see again; the writer hears of both.
	await row.getByRole('link', { name: title }).tap();
	await page.getByRole('button', { name: /^More for / }).tap();
	await page.getByRole('menuitem', { name: 'Put back' }).tap();
	await page.getByRole('alertdialog').getByRole('button', { name: 'Confirm' }).tap();
	await expect(page.getByText('Hidden because 3 people reported it.')).toHaveCount(0);
	await writer.page.reload();
	const told = writer.page.getByRole('dialog', {
		name: 'Something you wrote in the forum is hidden'
	});
	await told.getByRole('button', { name: 'Done' }).tap();
	const back = writer.page.getByRole('dialog', { name: 'What you wrote in the forum is back' });
	await expect(back).toContainText('found nothing against our rules');
	await back.getByRole('button', { name: 'Done' }).tap();

	// Deleted by an admin, it takes a reason.
	await page.getByRole('button', { name: /^More for / }).tap();
	await page.getByRole('menuitem', { name: 'Delete' }).tap();
	const sheet = page.getByRole('dialog', { name: /^Delete what .* wrote\?$/ });
	await expect(sheet.getByRole('button', { name: 'Delete' })).toBeDisabled();
	await sheet.getByRole('combobox', { name: 'Rule broken' }).tap();
	await page.getByRole('option', { name: 'Harassment, threats or hate' }).tap();
	await sheet.getByRole('textbox', { name: 'What happened' }).fill('An insult.');
	await sheet.getByRole('button', { name: 'Delete' }).tap();
	await expect(page).toHaveURL(/\/forum#board=hidden$/);
});

test('each link under the forum rules opens the Terms at the section it names', async ({
	page
}) => {
	// Several pages to open, each slow on a busy runner.
	test.slow();
	await signIn(page, forumEmail());
	await mayWrite(page);
	await page.goto('/forum');
	await page.getByRole('button', { name: 'Forum rules' }).tap();
	const links = page.getByTestId('forum-terms').getByRole('link');
	for (const [name, title] of [
		['What isn’t allowed', 'What is not allowed'],
		['Words we stop', 'Words we stop'],
		['Ask for something to be removed', 'Ask for something to be removed'],
		['What we may do', 'What we may do']
	]) {
		const link = links.filter({ hasText: name });
		const [terms] = await Promise.all([page.waitForEvent('popup'), link.tap()]);
		const heading = terms.getByRole('heading', { name: title, exact: true });
		await expect(heading).toBeInViewport({ ratio: 1 });
		const top = async () => (await heading.boundingBox())!.y;
		await expect.poll(top).toBeGreaterThan(24);
		// It stays there when the text above it wraps differently, as when the font loads late, in
		// a browser that doesn't hold the text in place itself.
		await terms.evaluate(() => {
			document.documentElement.style.overflowAnchor = 'none';
			document.querySelector('main')!.style.letterSpacing = '0.1em';
		});
		await terms.evaluate(() => new Promise((done) => setTimeout(done, 300)));
		expect(await top()).toBeGreaterThan(24);
		await expect(heading).toBeInViewport({ ratio: 1 });
		await terms.close();
	}
	await expect(page.getByRole('dialog', { name: 'Rules' })).toBeVisible();
});
