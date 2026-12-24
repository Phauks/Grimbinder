import { expect, test, type Browser, type Page } from '@playwright/test';
import type { ForumThread } from '../src/lib/core/forum/forum.ts';
import { FORUM_RULES_AT } from '../src/lib/core/forum/forum.ts';
import { listedAdmin, signIn } from './admin.ts';
import { expectNothingCovered } from './occlusion.ts';
import { goTo, menuAt } from './shell.ts';
import { newUsername, signInQuietly } from './sign-in.ts';

// The forum (Trevor, 2026-12-23: "A: In the app, one list"). Admins only until it opens
// (core/forum/forum.ts `FORUM_OPEN`). Who may do what is in worker/forum/forum.test.ts; these
// are the screens.

const posts = (page: Page) => page.getByTestId('forum-posts').getByRole('listitem');
const replies = (page: Page) => page.getByTestId('forum-replies').getByRole('listitem');

test('nobody but an admin sees the forum before it opens', async ({ page }) => {
	await page.goto('/forum');
	await expect(page.getByText('The forum isn’t open yet.')).toBeVisible();
	const menu = await menuAt(page, 'Play');
	await expect(menu.getByRole('link', { name: 'Forum' })).toHaveCount(0);
	await expect(menu.getByRole('tab', { name: 'Admin' })).toHaveCount(0);
});

test('someone starts a post, answers in it and marks what settled it', async ({
	page
}, testInfo) => {
	test.slow();
	await signIn(page, listedAdmin(testInfo, 12));
	await goTo(page, 'Admin', 'Forum');
	await expect(page).toHaveURL(/\/forum$/);

	// The first time, it asks for 18 or over before there is anything to read, and for the rules
	// before anything is typed. A local server reused between runs has the answers already.
	const age = page.getByRole('button', { name: 'Say you are 18 or over' });
	await expect(age.or(page.getByRole('button', { name: 'New post' })).first()).toBeVisible();
	if (await age.isVisible()) {
		await expect(page.getByText('The forum is for people 18 or over')).toBeVisible();
		await age.tap();
		const adult = page.getByRole('alertdialog', { name: 'Are you 18 or over?' });
		await expect(adult).toContainText('In the forum you read and write with people you don’t know');
		await adult.getByText('I am 18 or over').tap();
		await adult.getByRole('button', { name: 'Confirm' }).tap();
	}
	const title = `Two votes tie ${Date.now()}`;
	await page.getByRole('button', { name: 'New post' }).tap();
	const form = page.getByRole('dialog', { name: 'New post' });
	const rules = page.getByRole('dialog', { name: 'Rules' });
	await expect(form.or(rules).first()).toBeVisible();
	if (await rules.isVisible()) {
		await expect(rules).toContainText('Be kind.');
		await rules.getByRole('button', { name: 'Accept' }).tap();
	}
	await expect(form.getByRole('button', { name: 'Post' })).toBeDisabled();
	await form.getByLabel('Title').fill(title);
	await form
		.getByRole('textbox', { name: 'Post' })
		.fill('Who dies?\n\nSee https://example.com/tie');
	await form.getByRole('combobox', { name: 'Board' }).tap();
	await page.getByRole('option', { name: 'Rulings' }).tap();
	await form.getByRole('button', { name: 'Post' }).tap();

	// Its own page, where a new account's address is only words.
	await expect(page).toHaveURL(/\/forum\/\d+$/);
	await expect(page.getByRole('heading', { level: 1 })).toHaveText(title);
	await expect(page.getByRole('navigation', { name: 'Where this page is' })).toContainText(
		'Rulings'
	);
	await expect(page.getByRole('link', { name: 'https://example.com/tie' })).toHaveCount(0);

	await page.getByRole('textbox', { name: 'Your reply' }).fill('Nobody.');
	await page.getByRole('button', { name: 'Reply', exact: true }).tap();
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
	await page.getByRole('menuitem', { name: 'This settled it' }).tap();
	await expect(replies(page).first()).toContainText('Settled it');
	await expectNothingCovered(page);

	// Back in the list: settled, with both replies counted, and found by its words.
	await page.getByRole('link', { name: 'Forum' }).last().tap();
	await page.getByRole('searchbox', { name: 'Search posts' }).fill(title);
	await expect(posts(page)).toHaveCount(1);
	await expect(posts(page)).toContainText('Rulings');
	await expect(posts(page)).toContainText('Settled');
	await expect(posts(page)).toContainText('2 replies');
	await expectNothingCovered(page);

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
	await expect(page).toHaveURL(/\/forum$/);
	await expect(page.getByTestId('forum-posts')).toHaveCount(0);
});

/** Someone who may write in the forum, on a device of their own, asking the server directly. */
async function member(browser: Browser, email: string) {
	const page = await (await browser.newContext()).newPage();
	await page.goto('/account');
	await signInQuietly(page, email, newUsername());
	const headers = { Origin: new URL(page.url()).origin, 'Content-Type': 'application/json' };
	const send = async (path: string, data: object) => {
		const answer = await page.request.post(path, { headers, data });
		expect(answer.ok(), await answer.text()).toBe(true);
		return answer;
	};
	const adult = await page.request.put('/api/account/adult', { headers, data: { adult: true } });
	expect(adult.ok()).toBe(true);
	await send('/api/forum/rules', { at: FORUM_RULES_AT });
	return { page, send };
}

test('three people report a post, and it is hidden until an admin looks', async ({
	browser,
	page
}, testInfo) => {
	test.slow();
	const title = `Rude ${Date.now()}`;
	const writer = await member(browser, listedAdmin(testInfo, 17));
	const post = { board: 'general', title, text: 'You are all fools.' };
	const started = (await (await writer.send('/api/forum/posts', post)).json()) as ForumThread;
	const { n } = started.post;

	// Reported from its menu, saying what is wrong.
	const reporter = await member(browser, listedAdmin(testInfo, 14));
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

	// Two more people do, and it is gone for everyone but its writer and the admins (every account
	// here is an admin until the forum opens; worker/forum/forum.test.ts has the others).
	for (const n16 of [15, 16]) {
		const other = await member(browser, listedAdmin(testInfo, n16));
		await other.send('/api/reports', {
			kind: 'removal',
			title: 'Rude',
			body: 'Rude',
			rule: 'harassment',
			message: { chat: 'forum', line: String(n) }
		});
	}
	await writer.page.goto(`/forum/${n}`);
	await expect(writer.page.getByText('Hidden, because 3 people reported it.')).toBeVisible();
	await expect(writer.page.getByText('Nobody can reply until an admin')).toBeVisible();
	await expectNothingCovered(writer.page);

	// It waits for the admins in the menu, on the forum's list and on Reports.
	await page.goto('/account');
	await signIn(page, listedAdmin(testInfo, 12));
	const menu = await menuAt(page, 'Admin');
	await expect(menu.getByTestId('forum-count')).toBeVisible();
	await menu.getByRole('link', { name: 'Forum' }).tap();
	const age = page.getByRole('button', { name: 'Say you are 18 or over' });
	const board = page.getByRole('combobox', { name: 'Board' });
	await expect(age.or(board).first()).toBeVisible();
	if (await age.isVisible()) {
		await age.tap();
		const adult = page.getByRole('alertdialog', { name: 'Are you 18 or over?' });
		await adult.getByText('I am 18 or over').tap();
		await adult.getByRole('button', { name: 'Confirm' }).tap();
	}
	await board.tap();
	await page.getByRole('option', { name: /^Hidden by reports \(\d+\)$/ }).tap();
	const row = posts(page).filter({ hasText: title });
	await expect(row).toContainText('Hidden by reports');
	await expectNothingCovered(page);

	// Put back by an admin, for whoever reported it to see again; the writer hears of both.
	await row.getByRole('link', { name: title }).tap();
	await page.getByRole('button', { name: /^More for / }).tap();
	await page.getByRole('menuitem', { name: 'Put back' }).tap();
	await page.getByRole('alertdialog').getByRole('button', { name: 'Confirm' }).tap();
	await expect(page.getByText('Hidden, because 3 people reported it.')).toHaveCount(0);
	await writer.page.reload();
	const told = writer.page.getByRole('dialog', {
		name: 'Something you wrote in the forum is hidden'
	});
	await told.getByRole('button', { name: 'Done' }).tap();
	const back = writer.page.getByRole('dialog', { name: 'What you wrote in the forum is back' });
	await expect(back).toContainText('An admin looked at it');
	await back.getByRole('button', { name: 'Done' }).tap();

	// Deleted by an admin, it takes a reason.
	await page.getByRole('button', { name: /^More for / }).tap();
	await page.getByRole('menuitem', { name: 'Delete' }).tap();
	const sheet = page.getByRole('dialog', { name: /^Delete what .* wrote\?$/ });
	await expect(sheet.getByRole('button', { name: 'Delete' })).toBeDisabled();
	await sheet.getByRole('combobox', { name: 'Rule broken' }).tap();
	await page.getByRole('option', { name: 'Harassment, threats or hate' }).tap();
	await sheet.getByRole('textbox', { name: 'What happened, for them to read' }).fill('An insult.');
	await sheet.getByRole('button', { name: 'Delete' }).tap();
	await expect(page).toHaveURL(/\/forum$/);
});
