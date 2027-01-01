import { openPlace } from './group-page.ts';
import { pageAction } from './page-actions.ts';
import { expect, test, type Page } from '@playwright/test';
import { adult, sayAdult, signedIn, unique } from './friends.ts';
import { fakePush } from './push.ts';

// Games scheduled ahead (plan M117; Trevor, 2026-12-18, option B): anyone signed in schedules a
// game from Join game's Coming up, people say they're going on its page, someone else can host
// it, and its host opens it from New game, which gives everyone going a Join.

const PNG = Buffer.from(
	'iVBORw0KGgoAAAANSUhEUgAAAAMAAAACCAIAAAASFvFNAAAAEElEQVR4nGMQCVgAQQxwFgA5vAYZJsxGQwAAAABJRU5ErkJggg==',
	'base64'
);

/** Schedules a game from Join game's Private tab; its page's address. */
async function schedule(
	page: Page,
	name: string,
	{ host = 'Me', visibility = [] as string[], cover = false } = {}
): Promise<string> {
	await page.goto('/join-game');
	const form = page.getByTestId('schedule-form');
	await page.getByRole('tab', { name: 'Private' }).tap();
	// Schedule is off until the page knows this device is signed in.
	await page.getByTestId('schedule-game').tap();
	await form.getByLabel('Name').fill(name);
	if (cover) {
		await form
			.getByTestId('schedule-cover-file')
			.setInputFiles({ name: 'table.png', mimeType: 'image/png', buffer: PNG });
		await expect(form.getByRole('button', { name: 'Remove cover picture' })).toBeVisible();
	}
	// Tomorrow, so it is never near enough to say who is here yet.
	await form.getByRole('combobox', { name: 'Date' }).tap();
	await page.getByRole('option', { name: 'Tomorrow', exact: true }).tap();
	if (host !== 'Me') {
		await form.getByRole('combobox', { name: 'Host' }).tap();
		await page.getByRole('option', { name: host, exact: true }).tap();
	}
	await form.getByRole('combobox', { name: 'Location' }).tap();
	await page.getByRole('option', { name: 'In person', exact: true }).tap();
	await form.getByLabel('Place').fill('The back room');
	if (visibility.length) {
		await form.getByRole('combobox', { name: 'Visibility' }).tap();
		for (const v of visibility) await page.getByRole('option', { name: v, exact: true }).tap();
		await page.keyboard.press('Escape');
	}
	await page.getByRole('button', { name: 'Schedule', exact: true }).tap();
	await expect(page).toHaveURL(/\/scheduled\/[a-z0-9]{10}$/);
	await expect(page.getByRole('heading', { level: 1 })).toHaveText(name);
	return new URL(page.url()).pathname;
}

test('a public scheduled game: someone finds it, goes, and joins once its host opens it', async ({
	browser
}) => {
	test.slow();
	const host = await signedIn(browser, 'sched');
	await adult(host.page);
	const name = unique('Thursday town ');
	const path = await schedule(host.page, name, { visibility: ['Public'] });
	const facts = host.page.locator('dl');
	await expect(facts).toContainText('In person, The back room');
	await expect(facts).toContainText('Public');
	await expect(host.page.getByTestId('scheduled-count')).toHaveText('1 of 12');

	// Someone else finds it on Join game's Public tab and says they're going.
	const player = await signedIn(browser, 'goer');
	await player.page.goto('/join-game');
	await player.page.getByRole('tab', { name: 'Public' }).tap();
	const row = player.page.getByTestId('coming-up').locator('li').filter({ hasText: name });
	await expect(row).toContainText(`${host.username} · 1 of 12 going`);
	await row.getByRole('link', { name }).tap();
	await expect(player.page).toHaveURL(new RegExp(`${path}$`));
	const theirFacts = player.page.locator('dl');
	await expect(theirFacts).toContainText('Shown to people the poster picks');
	await expect(player.page.getByText('Shown once you’re going')).toBeVisible();
	const going = player.page.getByTestId('scheduled-going').getByRole('radio', { name: 'Going' });
	await expect(going).not.toBeChecked();
	await player.page.getByTestId('scheduled-going').getByText('Going', { exact: true }).tap();
	// A public game is for people 18 or over: asked once, then the change goes ahead.
	await sayAdult(player.page);
	await expect(going).toBeChecked();
	await expect(player.page.getByTestId('scheduled-count')).toHaveText('2 of 12');
	await expect(player.page.getByTestId('scheduled-people')).toContainText(player.username);
	// The poster picks who going sees a public game's place.
	await expect(theirFacts).not.toContainText('The back room');
	await host.page.reload();
	const goer = host.page
		.getByTestId('scheduled-people')
		.locator('li')
		.filter({ hasText: player.username });
	await goer.getByText('Sees the place').tap();
	await expect(goer.getByRole('checkbox')).toBeChecked();
	await player.page.reload();
	await expect(theirFacts).toContainText('In person, The back room');
	// Now on their own Coming up, on the Private tab.
	await player.page.goto('/join-game');
	await player.page.getByRole('tab', { name: 'Private' }).tap();
	await expect(
		player.page.getByRole('tabpanel', { name: 'Private' }).getByTestId('coming-up')
	).toContainText(name);

	// The host opens it from New game: the room opens, and Join takes its people there.
	await host.page.getByTestId('scheduled-open').tap();
	await expect(host.page).toHaveURL(/\/new-game$/);
	// The host's New game opens the room and then tells the scheduled game its code, and the
	// page asks again only every 20 s: look until the code is there, as someone going would.
	const join = player.page.getByTestId('scheduled-join');
	await expect(async () => {
		await player.page.goto(path);
		await expect(join).toBeEnabled({ timeout: 3000 });
	}).toPass({ timeout: 30_000 });
	await join.tap();
	await expect(player.page).toHaveURL(/\/join\/[A-Z0-9]{6}$/);
});

test('a game posted with its host needed: someone going takes it', async ({ browser, page }) => {
	test.slow();
	const poster = await signedIn(browser, 'poster');
	const name = unique('Cafe game ');
	const path = await schedule(poster.page, name, { host: 'Needed' });
	await expect(poster.page.locator('dl')).toContainText('Needed');
	await expect(poster.page.locator('dl')).toContainText('Only its link');
	await expect(poster.page.getByTestId('scheduled-count')).toHaveText('0 of 12');

	// Its link is how it is shared: signed out, the page shows; saying you're going asks to sign in.
	await page.goto(path);
	await expect(page.getByRole('heading', { level: 1 })).toHaveText(name);
	await expect(page.locator('dl')).toContainText('Shown to people going');
	await page.getByTestId('scheduled-going').getByText('Going', { exact: true }).tap();
	await expect(page).toHaveURL(new RegExp(`/sign-in#${path}$`));
	await expect(page.getByTestId('sign-in')).toBeVisible();

	const taker = await signedIn(browser, 'taker');
	await taker.page.goto(path);
	await taker.page.getByTestId('scheduled-be-host').tap();
	await expect(taker.page.getByTestId('scheduled-open')).toBeVisible();
	await expect(taker.page.locator('dl')).toContainText(taker.username);
	await expect(taker.page.locator('dl')).toContainText('In person, The back room');
	await expect(taker.page.locator('dl')).toContainText(
		new RegExp(`Posted by\\s*${poster.username}`)
	);
	await expect(taker.page.getByTestId('scheduled-count')).toHaveText('1 of 12');

	// Its poster can still change it, but not its host.
	await poster.page.reload();
	await (await pageAction(poster.page, 'Edit')).tap();
	const form = poster.page.getByTestId('schedule-form');
	await expect(form.getByRole('combobox', { name: 'Host' })).toBeDisabled();
	await form.getByLabel('Name').fill(`${name} 2`);
	await poster.page.getByRole('button', { name: 'Save', exact: true }).tap();
	await expect(poster.page.getByRole('heading', { level: 1 })).toHaveText(`${name} 2`);

	// Cancelled, its page says so to the one who was going.
	await (await pageAction(poster.page, 'Cancel this game')).tap();
	await poster.page
		.getByRole('alertdialog', { name: 'Cancel this game?' })
		.getByRole('button', { name: 'Confirm' })
		.tap();
	await expect(poster.page).toHaveURL(/\/join-game$/);
	await taker.page.reload();
	await expect(taker.page.locator('dl')).toContainText('Cancelled');
	await expect(taker.page.getByTestId('scheduled-open')).toBeDisabled();
});

test('maybe, can’t go and a co-host who changes it and stops', async ({ browser }) => {
	test.slow();
	const host = await signedIn(browser, 'runner');
	const friend = await signedIn(browser, 'helper');
	const name = unique('Maybe night ');
	const path = await schedule(host.page, name);
	const answers = friend.page.getByTestId('scheduled-going');
	const choose = (answer: string) => answers.getByText(answer, { exact: true }).tap();

	await friend.page.goto(path);
	await choose('Maybe');
	await expect(friend.page.getByTestId('scheduled-maybe')).toContainText(friend.username);
	await expect(friend.page.getByTestId('scheduled-count')).toHaveText('1 of 12');
	// Only those running it see who can't go.
	await choose('Can’t go');
	await expect(answers.getByRole('radio', { name: 'Can’t go' })).toBeChecked();
	await expect(friend.page.getByTestId('scheduled-declined')).toHaveCount(0);
	await host.page.reload();
	await expect(host.page.getByTestId('scheduled-declined')).toContainText(friend.username);

	// Going, the host makes them a co-host, who may change all but who hosts and who sees it.
	await choose('Going');
	await expect(friend.page.getByTestId('scheduled-count')).toHaveText('2 of 12');
	await host.page.reload();
	await host.page.getByRole('button', { name: `Actions for ${friend.username}` }).tap();
	await host.page.getByRole('menuitem', { name: 'Make co-host' }).tap();
	await expect(host.page.getByTestId('scheduled-people')).toContainText('Co-host');
	await friend.page.reload();
	await expect(friend.page.getByTestId('scheduled-open')).toBeVisible();
	await (await pageAction(friend.page, 'Edit')).tap();
	const form = friend.page.getByTestId('schedule-form');
	await expect(form.getByRole('combobox', { name: 'Host' })).toBeDisabled();
	await expect(form.getByRole('combobox', { name: 'Visibility' })).toBeDisabled();
	await form.getByLabel('Place').fill('Upstairs');
	await friend.page.getByRole('button', { name: 'Save', exact: true }).tap();
	await expect(friend.page.locator('dl')).toContainText('Upstairs');
	await (await pageAction(friend.page, 'Stop co-hosting')).tap();
	await expect(friend.page.getByTestId('scheduled-open')).toHaveCount(0);

	// The same answer from its row in Coming up, and taken back.
	await friend.page.goto('/join-game');
	await friend.page.getByRole('tab', { name: 'Private' }).tap();
	const row = friend.page.getByTestId('coming-up').locator('li').filter({ hasText: name });
	const answer = row.getByTestId('coming-up-answer');
	await expect(answer).toHaveText(/Going/);
	await answer.tap();
	await friend.page.getByRole('option', { name: 'Maybe' }).tap();
	await expect(answer).toHaveText(/Maybe/);
	await answer.tap();
	await friend.page.getByRole('option', { name: 'No answer' }).tap();
	await expect(row).toHaveCount(0);
});

test('a cover picture: anyone with the link sees it and may report it', async ({
	browser,
	page
}) => {
	test.slow();
	const host = await signedIn(browser, 'cover');
	const name = unique('Covered night ');
	const path = await schedule(host.page, name, { cover: true });
	const cover = host.page.getByTestId('scheduled-cover').getByRole('img');
	await expect(cover).toHaveJSProperty('complete', true);
	await expect(cover).not.toHaveJSProperty('naturalWidth', 0);

	// Signed out, the link shows it, with Report in the page's own menu.
	await page.goto(path);
	await expect(page.getByTestId('scheduled-cover')).toBeVisible();
	await (await pageAction(page, 'Report')).tap();
	await expect(page.getByRole('dialog').getByLabel('Title')).toHaveValue(`${name}: `);
	await expect(page.getByRole('dialog')).toContainText('The scheduled game');

	// Its poster takes it out again.
	await (await pageAction(host.page, 'Edit')).tap();
	const form = host.page.getByTestId('schedule-form');
	await form.getByRole('button', { name: 'Remove cover picture' }).tap();
	await host.page.getByRole('button', { name: 'Save', exact: true }).tap();
	await expect(host.page.getByTestId('scheduled-cover')).toHaveCount(0);
});

test('going to two games at about the same time asks first', async ({ browser }) => {
	test.slow();
	const host = await signedIn(browser, 'double');
	const first = unique('Early town ');
	const second = unique('Late town ');
	const paths = [await schedule(host.page, first), await schedule(host.page, second)];

	const player = await signedIn(browser, 'busy');
	const answers = player.page.getByTestId('scheduled-going');
	await player.page.goto(paths[0]);
	await answers.getByText('Going', { exact: true }).tap();
	await expect(answers.getByRole('radio', { name: 'Going' })).toBeChecked();
	// Your own games come late here: an answer waits for them, so it never skips the question.
	await player.page.route('**/api/scheduled', async (route) => {
		await new Promise((done) => setTimeout(done, 2000));
		await route.continue();
	});
	await player.page.goto(paths[1]);
	const dialog = player.page.getByRole('alertdialog', { name: 'Go to both?' });
	await answers.getByText('Going', { exact: true }).tap();
	await expect(dialog).toContainText(`You’re also going to ${first} at`);
	await player.page.unroute('**/api/scheduled');
	await dialog.getByRole('button', { name: 'Cancel' }).tap();
	await expect(answers.getByRole('radio', { name: 'Going' })).not.toBeChecked();
	await answers.getByText('Maybe', { exact: true }).tap();
	await expect(answers.getByRole('radio', { name: 'Maybe' })).toBeChecked();

	// The list marks the clash, and asks there too.
	await player.page.goto('/join-game');
	await player.page.getByRole('tab', { name: 'Private' }).tap();
	const row = player.page
		.getByTestId('coming-up')
		.getByRole('listitem')
		.filter({ hasText: second });
	await expect(row.getByRole('img', { name: `Clashes with ${first}` })).toBeVisible();
	await row.getByTestId('coming-up-answer').tap();
	await player.page.getByRole('option', { name: 'Going', exact: true }).tap();
	await dialog.getByRole('button', { name: 'Confirm' }).tap();
	await expect(row.getByTestId('coming-up-answer')).toContainText('Going');
	await expect(row.getByTestId('schedule-clash')).toHaveCount(0);
});

test("a game scheduled from a group's page shows in that group's Coming up", async ({
	browser
}) => {
	test.slow();
	const ann = await signedIn(browser, 'grouper');
	await ann.page.goto('/groups');
	await ann.page.getByRole('button', { name: 'Add group' }).tap();
	await ann.page.getByRole('menuitem', { name: 'New group' }).tap();
	const group = ann.page.getByRole('dialog', { name: 'New group' });
	await group.getByLabel('Name').fill('Board Game Cafe');
	await group.getByRole('button', { name: 'Create' }).tap();
	await expect(ann.page).toHaveURL(/\/groups\/[A-Z2-9]{8}$/);
	const groupPage = ann.page.url();

	// Scheduled from the group's own Coming up, it shows in that group to begin with.
	const name = unique('Cafe night ');
	await openPlace(ann.page, 'Games and polls');
	await ann.page.getByTestId('schedule-game').tap();
	const form = ann.page.getByTestId('schedule-form');
	await form.getByLabel('Name').fill(name);
	await expect(form.getByRole('combobox', { name: 'Visibility' })).toHaveText(/Board Game Cafe/);
	await ann.page.getByRole('button', { name: 'Schedule', exact: true }).tap();
	await expect(ann.page).toHaveURL(/\/scheduled\/[a-z0-9]{10}$/);
	await expect(ann.page.locator('dl')).toContainText('Board Game Cafe');

	await ann.page.goto(groupPage);
	await openPlace(ann.page, 'Games and polls');
	await expect(ann.page.getByTestId('coming-up')).toContainText(name);
});

test(
	'a game leaves the group with the member who posted it, who can still edit it',
	{
		tag: '@data-check'
	},
	async ({ browser }) => {
		test.slow();
		const ann = await signedIn(browser, 'owner');
		const bob = await signedIn(browser, 'poster');
		await ann.page.goto('/groups');
		await ann.page.getByRole('button', { name: 'Add group' }).tap();
		await ann.page.getByRole('menuitem', { name: 'New group' }).tap();
		const group = ann.page.getByRole('dialog', { name: 'New group' });
		await group.getByLabel('Name').fill('Board Game Cafe');
		await group.getByRole('button', { name: 'Create' }).tap();
		await expect(ann.page).toHaveURL(/\/groups\/[A-Z2-9]{8}$/);
		const groupPage = ann.page.url();
		await bob.page.goto('/groups');
		await bob.page.getByRole('button', { name: 'Add group' }).tap();
		await bob.page.getByRole('menuitem', { name: 'Join a group' }).tap();
		const join = bob.page.getByRole('dialog', { name: 'Join a group' });
		await join.getByLabel('Join code').fill(groupPage.slice(-8));
		await join.getByRole('button', { name: 'Next' }).tap();
		const asking = bob.page.getByRole('alertdialog', { name: 'Ask to join Board Game Cafe?' });
		await asking.getByRole('button', { name: 'Confirm' }).tap();
		await expect(asking).toBeHidden();
		await ann.page.reload();
		await openPlace(ann.page, 'About and rules');
		await ann.page.getByTestId('group-requests').getByRole('button', { name: 'Approve' }).tap();
		await expect(ann.page.getByTestId('group-members').getByRole('listitem')).toHaveCount(2);

		const name = unique('Cafe night ');
		const path = await schedule(bob.page, name, { visibility: ['Board Game Cafe'] });
		await ann.page.reload();
		await openPlace(ann.page, 'Games and polls');
		await expect(ann.page.getByTestId('coming-up')).toContainText(name);

		await openPlace(ann.page, 'About and rules');
		await ann.page.getByRole('button', { name: `Actions for ${bob.username}` }).tap();
		await ann.page.getByRole('menuitem', { name: 'Remove from the group' }).tap();
		await expect(ann.page.getByTestId('group-members').getByRole('listitem')).toHaveCount(1);
		await ann.page.reload();
		await openPlace(ann.page, 'Games and polls');
		await expect(ann.page.getByTestId('group-games-none')).toBeVisible();
		await expect(ann.page.getByText(name)).toHaveCount(0);

		await bob.page.goto(path);
		await expect(bob.page.locator('dl')).not.toContainText('Board Game Cafe');
		await (await pageAction(bob.page, 'Edit')).tap();
		const form = bob.page.getByTestId('schedule-form');
		await form.getByLabel('Place').fill('Upstairs');
		await bob.page.getByRole('button', { name: 'Save', exact: true }).tap();
		await expect(bob.page.locator('dl')).toContainText('Upstairs');
	}
);

test.describe('with the service worker, which notifications need', () => {
	test.use({ serviceWorkers: 'allow' });

	test('a full game: a place on its waiting list, then a seat, a reminder and its cancelling', async ({
		browser
	}) => {
		test.slow();
		const [host, ann, bob] = await Promise.all([
			signedIn(browser, 'fuller'),
			signedIn(browser, 'seated'),
			signedIn(browser, 'waiter', { serviceWorkers: 'allow' })
		]);
		const post = async (page: Page, path: string, data: object = {}) => {
			const headers = { Origin: new URL(page.url()).origin };
			return (await page.request.post(`/api/scheduled${path}`, { headers, data })).json();
		};
		const name = unique('Full house ');
		const { id } = await post(host.page, '', {
			draft: {
				name,
				games: ['wildheart-last-orders'],
				host: 'me',
				about: '',
				tags: [],
				at: Date.now() + 5 * 60 * 60 * 1000,
				repeats: 'never',
				seats: 3,
				location: 'online',
				place: '',
				visibility: []
			}
		});
		const dev = await signedIn(browser, 'third');
		for (const { page } of [ann, dev]) await post(page, `/${id}/going`, { going: true });

		await fakePush(bob.page);
		await bob.page.goto(`/scheduled/${id}`);
		const remind = bob.page.getByRole('combobox', { name: 'Remind me' });
		await expect(remind).toBeDisabled();
		const going = bob.page.getByTestId('scheduled-going');
		await going.getByText('Waiting list').tap();
		await expect(bob.page.getByText('Your place: 1')).toBeVisible();
		await expect(bob.page.getByTestId('scheduled-waiting')).toContainText(bob.username);

		// A day before is already past for a game this evening; an hour before is not.
		await bob.page.evaluate(async () => void (await navigator.serviceWorker.ready));
		await remind.tap();
		await expect(bob.page.getByRole('option', { name: '1 day before' })).toBeDisabled();
		await bob.page.getByRole('option', { name: '1 hour before' }).tap();
		await expect(remind).toHaveText(/1 hour before/);

		await post(ann.page, `/${id}/going`, { going: false });
		await expect(async () => {
			await bob.page.reload();
			await expect(going.getByRole('radio', { name: 'Going' })).toBeChecked({
				timeout: 3000
			});
		}).toPass({ timeout: 30_000 });
		await expect(remind).toHaveText(/1 hour before/);

		const file = bob.page.waitForEvent('download');
		await bob.page.getByTestId('scheduled-calendar').tap();
		await bob.page.getByRole('menuitem', { name: 'Calendar file' }).tap();
		expect((await file).suggestedFilename()).toMatch(/\.ics$/);

		await post(host.page, `/${id}/cancel`);
		await bob.page.reload();
		await expect(bob.page.locator('dl')).toContainText('Cancelled');
		await expect(remind).toBeDisabled();
	});
});
