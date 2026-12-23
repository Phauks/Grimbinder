import { pageAction } from './page-actions.ts';
import { expect, test, type Page } from '@playwright/test';
import { adult, sayAdult, signedIn, unique } from './friends.ts';

// Games scheduled ahead (plan M117; Trevor, 2026-12-18, option B): anyone signed in schedules a
// game from Join game's Coming up, people say they're going on its page, someone else can host
// it, and its host opens it from New game, which gives everyone going a Join.

/** Schedules a game from Join game's Private tab; its page's address. */
async function schedule(
	page: Page,
	name: string,
	{ host = 'Me', visibility = [] as string[] } = {}
): Promise<string> {
	await page.goto('/join');
	const form = page.getByTestId('schedule-form');
	await page.getByRole('tab', { name: 'Private' }).tap();
	// Schedule is off until the page knows this device is signed in.
	await page.getByTestId('schedule-game').tap();
	await form.getByLabel('Name').fill(name);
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
	await player.page.goto('/join');
	await player.page.getByRole('tab', { name: 'Public' }).tap();
	const row = player.page.getByTestId('coming-up').locator('li').filter({ hasText: name });
	await expect(row).toContainText(`${host.username} · 1 of 12 going`);
	await row.getByRole('link', { name }).tap();
	await expect(player.page).toHaveURL(new RegExp(`${path}$`));
	const going = player.page.getByTestId('scheduled-going').getByRole('checkbox');
	await expect(going).not.toBeChecked();
	await player.page.getByTestId('scheduled-going').getByText("I'm going").tap();
	// A public game is for people 18 or over: asked once, then the change goes ahead.
	await sayAdult(player.page);
	await expect(going).toBeChecked();
	await expect(player.page.getByTestId('scheduled-count')).toHaveText('2 of 12');
	await expect(player.page.getByTestId('scheduled-people')).toContainText(player.username);
	// Now on their own Coming up, on the Private tab.
	await player.page.goto('/join');
	await player.page.getByRole('tab', { name: 'Private' }).tap();
	await expect(
		player.page.getByRole('tabpanel', { name: 'Private' }).getByTestId('coming-up')
	).toContainText(name);

	// The host opens it from New game: the room opens, and Join takes its people there.
	await host.page.getByTestId('scheduled-open').tap();
	await expect(host.page).toHaveURL(/\/new$/);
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
	await page.getByTestId('scheduled-going').getByText("I'm going").tap();
	await expect(page.getByRole('dialog', { name: 'Sign in or sign up' })).toBeVisible();

	const taker = await signedIn(browser, 'taker');
	await taker.page.goto(path);
	await taker.page.getByTestId('scheduled-be-host').tap();
	await expect(taker.page.getByTestId('scheduled-open')).toBeVisible();
	await expect(taker.page.locator('dl')).toContainText(taker.username);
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

	// Cancelled, its page says so.
	await (await pageAction(poster.page, 'Cancel this game')).tap();
	await poster.page
		.getByRole('alertdialog', { name: 'Cancel this game?' })
		.getByRole('button', { name: 'Confirm' })
		.tap();
	await expect(poster.page).toHaveURL(/\/join$/);
	await taker.page.reload();
	await expect(taker.page.getByText('This game is no longer scheduled.')).toBeVisible();
});

test("a game scheduled from a group's page shows in that group's Coming up", async ({
	browser
}) => {
	test.slow();
	const ann = await signedIn(browser, 'grouper');
	await ann.page.goto('/groups');
	await ann.page.getByRole('button', { name: 'Add a group' }).tap();
	await ann.page.getByRole('menuitem', { name: 'New group' }).tap();
	const group = ann.page.getByRole('dialog', { name: 'New group' });
	await group.getByLabel('Name').fill('Board Game Cafe');
	await group.getByRole('button', { name: 'Create' }).tap();
	await expect(ann.page).toHaveURL(/\/groups\/[A-Z2-9]{8}$/);
	const groupPage = ann.page.url();

	// Scheduled from the group's own Coming up, it shows in that group to begin with.
	const name = unique('Cafe night ');
	await ann.page.getByTestId('schedule-game').tap();
	const form = ann.page.getByTestId('schedule-form');
	await form.getByLabel('Name').fill(name);
	await expect(form.getByRole('combobox', { name: 'Visibility' })).toHaveText(/Board Game Cafe/);
	await ann.page.getByRole('button', { name: 'Schedule', exact: true }).tap();
	await expect(ann.page).toHaveURL(/\/scheduled\/[a-z0-9]{10}$/);
	await expect(ann.page.locator('dl')).toContainText('Board Game Cafe');

	await ann.page.goto(groupPage);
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
		await ann.page.getByRole('button', { name: 'Add a group' }).tap();
		await ann.page.getByRole('menuitem', { name: 'New group' }).tap();
		const group = ann.page.getByRole('dialog', { name: 'New group' });
		await group.getByLabel('Name').fill('Board Game Cafe');
		await group.getByRole('button', { name: 'Create' }).tap();
		await expect(ann.page).toHaveURL(/\/groups\/[A-Z2-9]{8}$/);
		const groupPage = ann.page.url();
		await bob.page.goto('/groups');
		await bob.page.getByRole('button', { name: 'Add a group' }).tap();
		await bob.page.getByRole('menuitem', { name: 'Join a group' }).tap();
		const join = bob.page.getByRole('dialog', { name: 'Join a group' });
		await join.getByLabel('Join code').fill(groupPage.slice(-8));
		await join.getByRole('button', { name: 'Ask to join' }).tap();
		await expect(join).toBeHidden();
		await ann.page.reload();
		await ann.page.getByTestId('group-requests').getByRole('button', { name: 'Approve' }).tap();
		await expect(ann.page.getByTestId('group-members').getByRole('listitem')).toHaveCount(2);

		const name = unique('Cafe night ');
		const path = await schedule(bob.page, name, { visibility: ['Board Game Cafe'] });
		await ann.page.reload();
		await expect(ann.page.getByTestId('coming-up')).toContainText(name);

		await ann.page.getByRole('button', { name: `Actions for ${bob.username}` }).tap();
		await ann.page.getByRole('menuitem', { name: 'Remove from the group' }).tap();
		await expect(ann.page.getByTestId('group-members').getByRole('listitem')).toHaveCount(1);
		await ann.page.reload();
		await expect(ann.page.getByTestId('group-requests-none')).toBeVisible();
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
