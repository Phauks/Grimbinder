import { expect, test, type Page } from '@playwright/test';
import { listedAdmin, signIn } from './admin.ts';
import { expectNothingCovered } from './occlusion.ts';
import { goTo, menuAt } from './shell.ts';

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

	// The first time, it asks for 18 or over and then the rules, before anything is typed. A local
	// server reused between runs has the answers already.
	const title = `Two votes tie ${Date.now()}`;
	await page.getByRole('button', { name: 'New post' }).tap();
	const form = page.getByRole('dialog', { name: 'New post' });
	const adult = page.getByRole('alertdialog', { name: 'Are you 18 or over?' });
	const rules = page.getByRole('dialog', { name: 'Rules' });
	await expect(form.or(adult).or(rules).first()).toBeVisible();
	if (await adult.isVisible()) {
		await expect(adult).toContainText('The forum is read by people you don’t know');
		await adult.getByText('I am 18 or over').tap();
		await adult.getByRole('button', { name: 'Confirm' }).tap();
		await expect(form.or(rules).first()).toBeVisible();
	}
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
