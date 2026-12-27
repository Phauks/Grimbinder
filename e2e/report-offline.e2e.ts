import { expect, test, type Page } from '@playwright/test';
import { signIn } from './admin.ts';
import { openFeedback } from './shell.ts';
import type { ForumList } from '../src/lib/core/forum/forum.ts';

// These tests need the app's service worker, which the config blocks for every other test.
test.use({ serviceWorkers: 'allow' });

async function openReportForm(page: Page) {
	await openFeedback(page);
	const form = page.getByRole('dialog', { name: 'Feedback' });
	await expect(form).toBeVisible();
	return form;
}

test('a report filed offline is kept through a restart and sent once when back online', async ({
	page,
	context
}) => {
	// The service worker first keeps the whole app, more than a busy machine can always fit in 30
	// seconds with the rest.
	test.slow();
	// Trevor, 2026-10-27: "bug reports can be submitted offline, and will truly submit when
	// back on network". Signed in, so the stored reports can be counted afterwards.
	// The whole app is saved for offline first, some 500 files: 19 s of the 30 on a busy CI runner.
	test.slow();
	const title = `Offline ${Date.now()}`;
	await signIn(page, `offline-${Date.now()}@example.com`);
	await page.goto('/');
	await page.evaluate(() => navigator.serviceWorker.ready);
	await expect.poll(() => page.evaluate(() => !!navigator.serviceWorker.controller)).toBe(true);

	let form = await openReportForm(page);
	await form.getByRole('textbox', { name: 'Title' }).fill(title);
	await form.getByRole('textbox', { name: 'Post' }).fill('Filed with no signal.');
	await context.setOffline(true);
	await form.getByRole('button', { name: 'Send' }).tap();
	await expect(form.getByTestId('feedback-sent')).toContainText('You’re offline.');

	// The app is closed and opened again, still offline: the report is still waiting.
	await page.close();
	page = await context.newPage();
	await page.goto('/');
	form = await openReportForm(page);
	const outbox = form.getByTestId('report-outbox');
	const entry = outbox.locator('li', { hasText: title });
	await expect(entry).toContainText('Waiting to send');

	// Back online, the first send reaches the Worker but its answer is lost on the way back.
	let dropped!: () => void;
	const answerDropped = new Promise<void>((resolve) => (dropped = resolve));
	await page.route(
		'**/api/reports',
		async (route) => {
			await route.fetch();
			await route.abort('connectionreset');
			dropped();
		},
		{ times: 1 }
	);
	await context.setOffline(false);
	await answerDropped;
	await expect(entry).toContainText('Waiting to send');

	// Tried again when the connection returns: sent, and stored once.
	await context.setOffline(true);
	await context.setOffline(false);
	await expect(entry).toContainText(/Sent as #\d+/);
	const answer = await page.request.post('/api/forum/list', {
		headers: { Origin: new URL(page.url()).origin },
		data: { board: 'requests', page: 1 }
	});
	const { posts } = (await answer.json()) as ForumList;
	expect(posts.map((post) => post.title)).toEqual([title]);
	await expect(entry).toContainText(`#${posts[0].n}`);
});
