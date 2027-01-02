import { expect, test, type Page } from '@playwright/test';
import { workshopChecksum } from '../src/lib/core/workshop/workshop.ts';
import { expectAccessible } from './accessible.ts';
import { adult, liveRoom, sayAdult, signedIn } from './friends.ts';
import { chooseCustom, chooseScript, toBoard, openGameTab } from './new-game.ts';
import { expectInRoom } from './player-status.ts';
import { openListing, openPane, settingsWindow } from './players.ts';
import { goTo } from './shell.ts';
import { openConduct } from './storyteller-chat.ts';
import { openTab } from './tabs.ts';
import { letIn } from './waiting.ts';
import { crampedTables } from './tables.ts';
import { tapStartGame } from './start-game.ts';

// Public games (online play, lobbies step 1; Trevor 2026-12-17): a signed-in Storyteller lists
// their game from the game's Session, and anyone finds it on Join game's Public tab (Trevor,
// 2026-12-18: one screen) and on its own page, with the seats as the game has them (Trevor:
// "seats should be able to change whenever from within the app"). Joining needs an account.

test('a listed game shows in Public games and on its own page', async ({ browser, page }) => {
	test.slow();
	const host = await signedIn(browser, 'lister');
	const { board, code } = await liveRoom(host.page);
	await host.page.goto(board);
	const errors: string[] = [];
	host.page.on('pageerror', (error) => errors.push(error.message));
	const dialog = await openListing(host.page);
	// Off until listed: nothing to fill in yet.
	await expect(dialog.getByLabel('Name')).toBeDisabled();
	await dialog.getByText('Listed in Public games', { exact: true }).tap();
	const name = `Town ${code}`;
	await dialog.getByLabel('Name').fill(name);
	// Who it is for is one choice, then the tags (Trevor, 2026-12-23: the tags review).
	await dialog.getByRole('combobox', { name: 'Players' }).tap();
	await host.page.getByRole('option', { name: 'New players welcome' }).tap();
	await dialog.getByRole('button', { name: 'Recorded or streamed' }).tap();
	await dialog.getByRole('button', { name: 'LGBTQ+ friendly' }).tap();
	// Rules players accept before joining (plan M128; Trevor, 2026-12-18: "Also allow rules to be
	// set for lobbies and public rooms").
	await dialog.getByLabel('Rules', { exact: true }).fill('Be kind.\n- No phones at the table');
	// The room's language, so people find rooms in theirs (Trevor, 2026-12-23).
	await dialog.getByRole('combobox', { name: 'Language' }).tap();
	await host.page.getByRole('option', { name: 'Deutsch' }).tap();
	await dialog.getByRole('button', { name: 'Save' }).tap();
	// Public games are for people 18 or over (Trevor, 2026-12-22): asked once, before the first.
	await sayAdult(host.page);
	await expect(dialog).toBeHidden();

	// A stranger, not signed in, finds it.
	await page.goto('/join-game');
	// Private, the room code, until Public is picked; then Public is the tab Join game opens on.
	await expect(page.getByRole('tab', { name: 'Private' })).toHaveAttribute('aria-selected', 'true');
	await page.getByRole('tab', { name: 'Public' }).tap();
	const row = page.getByTestId('public-games').getByRole('row').filter({ hasText: name });
	await expect(row).toBeVisible();
	await expect(row).toContainText('0 of 8');
	// Every language at first, each row saying which (a column, or a phone row's second line).
	await expect(row).toContainText('Deutsch');
	expect(await crampedTables(page)).toEqual([]);
	// Search finds a game by its tags' words too.
	const search = page.getByRole('searchbox', { name: 'Search games' });
	await search.fill('streamed');
	await expect(row).toBeVisible();
	await search.fill('');
	await row
		.getByRole('link', { name: new RegExp(name) })
		.first()
		.tap();
	await expect(page).toHaveURL(new RegExp(`/public-games/${code}$`));
	await expect(page.getByRole('heading', { level: 1 })).toHaveText(name);
	await expect(page.getByTestId('public-game-code')).toHaveText(
		`${code.slice(0, 3)} ${code.slice(3)}`
	);
	await expect(page.getByText('New players welcome')).toBeVisible();
	await expect(page.getByText('Recorded or streamed')).toBeVisible();
	await expect(page.getByText('LGBTQ+ friendly')).toBeVisible();
	await expect(page.getByTestId('join-rules')).toContainText('No phones at the table');
	// Joining asks for an account first.
	await page.getByTestId('public-game-join').tap();
	await expect(page).toHaveURL(new RegExp(`/sign-in#/public-games/${code}$`));
	await expect(page.getByTestId('sign-in')).toBeVisible();
	await page.goto('/join-game');
	await expect(page.getByRole('tab', { name: 'Public' })).toHaveAttribute('aria-selected', 'true');
	await expect(row).toBeVisible();

	// Signed in, joining shows the rules first, and that the game may be recorded or streamed
	// (Trevor, 2026-12-24: "consent before joining"); agreeing goes on to the game.
	const player = await signedIn(browser, 'rulereader');
	await player.page.goto(`/public-games/${code}`);
	await player.page.getByTestId('public-game-join').tap();
	await sayAdult(player.page);
	const rules = player.page.getByRole('dialog', { name: 'Rules' });
	await expect(rules.getByTestId('join-rules')).toContainText('Be kind.');
	await expect(rules.getByTestId('accept-recorded')).toContainText('recorded or streamed');
	await rules.getByRole('button', { name: 'Agree and join' }).tap();
	await expect(player.page.getByRole('dialog', { name: 'Rules' })).toBeHidden();
	// A public game has its waiting room on (Trevor, 2026-12-23). Someone with no name can't be let
	// in, so the screen goes on asking for one.
	await player.page
		.getByRole('dialog', { name: 'Your name' })
		.getByRole('button', { name: 'Cancel' })
		.tap();
	await expect(
		player.page.getByText('The Storyteller needs your name to let you in')
	).toBeVisible();
	await player.page.getByRole('button', { name: 'Add your name' }).tap();
	await letIn(host.page, player.page, 'Reader');
	await expect(player.page).toHaveURL(new RegExp(`/join/${code}`));
	await expectInRoom(player.page);

	// Joining by the code alone asks the same before the room lets them in.
	const coder = await signedIn(browser, 'codereader');
	coder.page.on('pageerror', (error) => errors.push(error.message));
	await coder.page.goto(`/join/${code}`);
	await sayAdult(coder.page);
	const asked = coder.page.getByRole('dialog', { name: 'Rules' });
	await expect(asked.getByTestId('join-rules')).toContainText('No phones at the table');
	await expect(asked.getByTestId('accept-recorded')).toBeVisible();
	await asked.getByRole('button', { name: 'Agree and join' }).tap();
	await expect(asked).toBeHidden();
	await letIn(host.page, coder.page, 'Coder');
	await expectInRoom(coder.page);

	// What they accepted stays under the room's chats, after the app is opened again too
	// (Trevor, 2026-12-22: "always be able to see the rules of conduct they accepted").
	await coder.page.reload();
	await expectInRoom(coder.page);
	await openTab(coder.page, 'Chat');
	const chats = coder.page.getByTestId('chat-panel');
	const conduct = await openConduct(chats);
	await expect(conduct).toContainText('Accepted');
	await expect(conduct.getByTestId('join-rules')).toContainText('No phones at the table');
	// The Storyteller has them in the same place, as they set them.
	const hostChats = (await openPane(host.page, 'Chat')).getByTestId('chat-panel');
	await expect(await openConduct(hostChats)).toContainText('Be kind.');
	// Opening the listing (2026-12-22) and being asked their age by the room (2026-12-23) used to
	// run their own effect for ever.
	expect(errors).toEqual([]);

	// Taken off the list, its page says so.
	await openListing(host.page);
	await dialog.getByText('Listed in Public games', { exact: true }).tap();
	await dialog.getByRole('button', { name: 'Save' }).tap();
	await expect(dialog).toBeHidden();
	await page.goto(`/public-games/${code}`);
	await expect(page.getByText('This game is no longer listed.')).toBeVisible();
	// Its way back is Join game's Public tab.
	await page.getByRole('link', { name: 'Public games' }).tap();
	await expect(page).toHaveURL(/\/join-game#public$/);
	await expect(page.getByRole('tab', { name: 'Public' })).toHaveAttribute('aria-selected', 'true');
});

// Other sites and apps read the public games as schema.org Events (plan M199; Trevor, 2026-12-23).
// Trevor, 2027-01-02, picked "Yes, ask everyone inside".
test('people already in a room that goes public sign in and say they are 18 to go back in', async ({
	browser
}) => {
	test.slow();
	const host = await signedIn(browser, 'turnspublic');
	await adult(host.page);
	const { board, code } = await liveRoom(host.page);
	await host.page.goto(board);
	const bob = await signedIn(browser, 'insideyoung');
	const cat = await signedIn(browser, 'insideadult');
	await adult(cat.page);
	const guest = await browser.newContext({ ...test.info().project.use });
	const dan = await guest.newPage();
	for (const phone of [bob.page, cat.page, dan]) {
		await phone.goto(`/join/${code}`);
		await expectInRoom(phone);
	}

	const listing = await openListing(host.page);
	await listing.getByText('Listed in Public games', { exact: true }).tap();
	await listing.getByLabel('Name').fill(`Turned ${code}`);
	await listing.getByRole('button', { name: 'Save' }).tap();
	await expect(listing).toBeHidden();

	// Cat may be in a public room, so she stays and hears of it.
	await expect(cat.page.getByText('This Room is now public')).toBeVisible();
	await expectInRoom(cat.page);

	// Bob is asked his age, and comes back past the waiting room, as he was let in before.
	await expect(bob.page.getByRole('alert')).toContainText('This Room is now public');
	await expect(bob.page).toHaveURL(new RegExp(`/join/${code}$`));
	await expectAccessible(bob.page);
	await bob.page.getByRole('button', { name: 'Go back in' }).tap();
	await sayAdult(bob.page);
	await expectInRoom(bob.page);

	// Dan has no account, so he is asked for one.
	await expect(dan.getByRole('alert')).toContainText('This Room is now public');
	await dan.getByRole('button', { name: 'Go back in' }).tap();
	await expect(dan.getByTestId('sign-in')).toBeVisible();
	await guest.close();
});

test(
	'another site can read the public games',
	{ tag: '@data-check' },
	async ({ browser, page }) => {
		test.slow();
		const host = await signedIn(browser, 'feedlister');
		const { board, code } = await liveRoom(host.page);
		await host.page.goto(board);
		const dialog = await openListing(host.page);
		await dialog.getByText('Listed in Public games', { exact: true }).tap();
		const name = `Feed ${code}`;
		await dialog.getByLabel('Name').fill(name);
		await dialog.getByRole('button', { name: 'LGBTQ+ friendly' }).tap();
		await dialog.getByRole('button', { name: 'Save' }).tap();
		await sayAdult(host.page);
		await expect(dialog).toBeHidden();

		// A page on another site (127.0.0.1 is another origin than localhost) reads the feed.
		const app = new URL(test.info().project.use.baseURL!);
		await page.goto(`http://127.0.0.1:${app.port}/api/health`);
		const read = () =>
			page.evaluate(async (address) => {
				const response = await fetch(address);
				return (await response.json()) as {
					'@type': string;
					itemListElement: {
						name: string;
						url: string;
						keywords: string[];
						maximumAttendeeCapacity: number;
						remainingAttendeeCapacity: number;
					}[];
				};
			}, `${app.origin}/api/open-games`);
		// Each copy of the server keeps the feed a minute, so a new game can take that long.
		await expect
			.poll(async () => (await read()).itemListElement.some((e) => e.name === name), {
				timeout: 75_000,
				intervals: [5_000]
			})
			.toBe(true);
		const feed = await read();
		expect(feed['@type']).toBe('ItemList');
		const event = feed.itemListElement.find((e) => e.name === name)!;
		expect(event.url).toBe(`${app.origin}/public-games/${code}`);
		expect(event.keywords).toContain('LGBTQ+ friendly');
		expect(event.remainingAttendeeCapacity).toBe(event.maximumAttendeeCapacity);
	}
);

// Trevor (2026-12-18): show "what dependencies and items are necessary to join a room, so users
// can know if they may be asked to install or add more to their account during the game", then
// "Just give two options, 'Add to Library', 'Add for this Session'".
test('a game lists the Workshop items it uses, and each player chooses how to add them', async ({
	browser
}) => {
	test.slow();
	const host = await signedIn(browser, 'brewer');
	await adult(host.page);
	const scriptName = `Brew ${Date.now() % 100000}`;
	const file = [
		{ id: '_meta', name: scriptName, author: 'brewer' },
		'barkeep',
		'cardcounter',
		'outlaw'
	];
	const publish = await host.page.request.post('/api/workshop/publish', {
		headers: { Origin: new URL(host.page.url()).origin },
		data: {
			kind: 'script',
			name: scriptName,
			about: '',
			game: 'wildheart-last-orders',
			tags: [],
			ai: [],
			notes: 'First version.',
			access: 'link',
			needs: [],
			file,
			checksum: await workshopChecksum(file, undefined)
		}
	});
	const { id } = (await publish.json()) as { id: string };

	// The Storyteller plays it from the Workshop and lists the game.
	await host.page.goto(`/workshop/${id}`);
	await host.page.getByRole('button', { name: 'Add to Library' }).tap();
	await expect(host.page.getByRole('button', { name: 'In your Library' })).toBeVisible();
	await host.page.goto('/new-game');
	await chooseCustom(host.page);
	await chooseScript(host.page, scriptName);
	await host.page.getByRole('button', { name: 'Create game' }).tap();
	await toBoard(host.page);
	const board = new URL(host.page.url()).pathname;
	await host.page.goto(`${board}/room`);
	await expect(host.page.getByRole('status').filter({ hasText: 'Connected' })).toBeVisible();
	const code = (await host.page.getByTestId('share-code').textContent())!.replace(/\s/g, '');
	await host.page.goto(board);
	const dialog = await openListing(host.page);
	await dialog.getByText('Listed in Public games', { exact: true }).tap();
	await dialog.getByLabel('Name').fill(`Needs ${code}`);
	await dialog.getByRole('button', { name: 'Save' }).tap();
	await expect(dialog).toBeHidden();

	// A player sees what the game uses before joining, and adds it for this session only.
	const visitor = await signedIn(browser, 'visitor');
	await adult(visitor.page);
	await visitor.page.goto(`/public-games/${code}`);
	const needs = visitor.page.getByTestId('room-needs');
	await expect(needs.getByRole('link', { name: new RegExp(scriptName) })).toContainText(
		'Version 1.0'
	);
	await expect(needs).toContainText('Not in your Library');
	await visitor.page.getByTestId('public-game-join').tap();
	const ask = visitor.page.getByRole('dialog', { name: 'This game uses' });
	await ask.getByRole('button', { name: 'Add for this Session' }).tap();
	await letIn(host.page, visitor.page, 'Visitor');
	await expect(visitor.page).toHaveURL(new RegExp(`/join/${code}`));
	await expect(visitor.page.getByText(scriptName).first()).toBeVisible();
	// Answered already, so the game doesn't ask again.
	await expect(visitor.page.getByRole('dialog', { name: 'This game uses' })).toBeHidden();
	await visitor.page.goto(`/workshop/${id}`);
	await expect(visitor.page.getByRole('button', { name: 'Add to Library' })).toBeVisible();

	// Another joins by the code alone: the game asks on their phone, and they keep it.
	const keeper = await signedIn(browser, 'keeper');
	await adult(keeper.page);
	await keeper.page.goto(`/join/${code}`);
	await letIn(host.page, keeper.page, 'Keeper');
	const asked = keeper.page.getByRole('dialog', { name: 'This game uses' });
	await expect(asked.getByTestId('room-needs')).toContainText(scriptName);
	await asked.getByRole('button', { name: 'Add to Library' }).tap();
	await expect(asked).toBeHidden();
	await expect(keeper.page.getByText('Added to your Library')).toBeVisible();
	await keeper.page.goto(`/workshop/${id}`);
	await expect(keeper.page.getByRole('button', { name: 'In your Library' })).toBeVisible();
});

// Every age rule in one place, with your own answer to give or take back (Trevor, 2026-12-22:
// "a consolidated space to identify age requirements", its own page; asked once, kept as a yes
// and its date).
test('Age requirements lists every age, and your yes is given and taken back there and in Account', async ({
	browser
}) => {
	const { page } = await signedIn(browser, 'aged');
	await page.goto('/');
	await goTo(page, 'Legal', 'Age Requirements');
	await expect(page).toHaveURL(/\/age-requirements$/);
	const part = (age: string) =>
		page.locator('.page-section', { has: page.getByRole('heading', { name: `${age} or over` }) });
	await expect(part('13').getByRole('listitem').first()).toHaveText('Make an account');
	await expect(part('13')).toContainText('a parent has to agree');
	await expect(part('18')).toContainText('List or join public games');
	await expect(part('18')).toContainText('Show everyone your Storyteller rating, links or flags');
	const answer = page.getByTestId('account-adult');
	await expect(answer).toHaveText('Not confirmed yet');
	await page.getByRole('button', { name: 'I’m 18 or over' }).tap();
	await expect(answer).toContainText('Confirmed on');

	await page.goto('/account');
	await expect(answer).toContainText('Confirmed on');
	await page.getByRole('button', { name: 'Withdraw your answer?' }).tap();
	await page
		.getByRole('alertdialog', { name: 'Withdraw your answer?' })
		.getByRole('button', { name: 'Confirm' })
		.tap();
	await expect(answer).toHaveText('Not confirmed yet');
	await page.reload();
	await expect(answer).toHaveText('Not confirmed yet');

	// In the Profile too, before anything asks (Trevor, 2026-12-25: "Age should be settable under
	// profile?").
	await page.goto('/profile');
	await expect(answer).toHaveText('Not confirmed yet. Not shown on your profile.');
	await page.getByRole('button', { name: 'I’m 18 or over' }).tap();
	await expect(answer).toContainText('Confirmed on');
	await page.goto('/account');
	await expect(answer).toContainText('Confirmed on');
	await page.context().close();
});

test('without an account, the Profile keeps the 18 or over answer on the device', async ({
	page
}) => {
	await page.goto('/profile');
	const answer = page.getByTestId('account-adult');
	await expect(answer).toHaveText('Not confirmed yet. Not shown on your profile.');
	await page.getByRole('button', { name: 'I’m 18 or over' }).tap();
	await expect(answer).toContainText('Confirmed on');
	await page.goto('/age-requirements');
	await expect(answer).toContainText('Confirmed on');
	await page.getByRole('button', { name: 'Withdraw your answer?' }).tap();
	await page
		.getByRole('alertdialog', { name: 'Withdraw your answer?' })
		.getByRole('button', { name: 'Confirm' })
		.tap();
	await expect(answer).toHaveText('Not confirmed yet');
	await page.goto('/profile');
	await expect(page.getByRole('button', { name: 'I’m 18 or over' })).toBeEnabled();
	await expect(answer).toContainText('Not confirmed yet');
});

// Trevor (2026-12-23): "Allow ppl to select language of room so ppl can find rooms in their
// language". New game's Visibility card has it under Public, off while the game is Private.
test("New game's Visibility card sets the room's language once it is Public", async ({
	browser
}) => {
	const host = await signedIn(browser, 'linguist');
	await adult(host.page);
	await host.page.evaluate(() =>
		localStorage.setItem(
			'grimbinder-public-listing',
			JSON.stringify({
				v: 1,
				listing: { name: 'Stammtisch', description: '', tags: [], language: 'en', talk: 'voice' },
				startsIn: 'now'
			})
		)
	);
	await host.page.goto('/new-game');
	await openGameTab(host.page, 'Settings');
	const language = host.page.getByRole('combobox', { name: 'Language' });
	await expect(language).toBeDisabled();
	await host.page.getByText('Public', { exact: true }).tap();
	await expect(language).toBeEnabled();
	await language.tap();
	await host.page.getByRole('option', { name: 'Deutsch' }).tap();
	await expect(language).toHaveText(/Deutsch/);
	// The listing keeps it: the Public listing dialog shows the same.
	await host.page.getByRole('button', { name: 'Public listing' }).tap();
	await expect(
		host.page.getByRole('dialog', { name: 'Public listing' }).getByRole('combobox', {
			name: 'Language'
		})
	).toHaveText(/Deutsch/);
});

// Trevor (2026-12-25): "I pressed public toggle, it told me to login in, I backed out, and public
// toggle was active". Backing out of sign-in, or of the age question, leaves it off.
test("New game's Public stays off when sign-in or the age question is backed out of", async ({
	browser,
	page
}) => {
	const publicSwitch = (on: Page) =>
		on.getByRole('checkbox', { name: 'Public', exact: true, includeHidden: true });
	await page.goto('/new-game');
	await openGameTab(page, 'Settings');
	await page.getByText('Public', { exact: true }).tap();
	await expect(page.getByTestId('sign-in')).toBeVisible();
	await page.getByRole('button', { name: 'Back', exact: true }).tap();
	await expect(page.getByTestId('sign-in')).toBeHidden();
	await expect(publicSwitch(page)).not.toBeChecked();
	await expect(page.getByRole('combobox', { name: 'Language' })).toBeDisabled();

	// Signed in but not yet asked their age: cancelling that question leaves it off too.
	const host = await signedIn(browser, 'backedout');
	await host.page.goto('/new-game');
	await openGameTab(host.page, 'Settings');
	await host.page.getByText('Public', { exact: true }).tap();
	const asked = host.page.getByRole('alertdialog', { name: 'Are you 18 or over?' });
	await asked.getByRole('button', { name: 'Cancel' }).tap();
	await expect(asked).toBeHidden();
	await expect(publicSwitch(host.page)).not.toBeChecked();
	await expect(host.page.getByRole('combobox', { name: 'Language' })).toBeDisabled();
});

// Trevor (2026-12-23): "Rooms should notify if they allow non-playing spectators or not"; he
// picked A, a Spectators column. Off, the room turns away someone new who could only watch.
test('a room that keeps out spectators says so, and turns away someone new once the game has begun', async ({
	browser,
	page
}) => {
	test.slow();
	const host = await signedIn(browser, 'keeper');
	await adult(host.page);
	const { board, code } = await liveRoom(host.page);
	await host.page.goto(board);
	const dialog = await openListing(host.page);
	await dialog.getByText('Listed in Public games', { exact: true }).tap();
	const name = `Closed ${code}`;
	await dialog.getByLabel('Name').fill(name);
	await dialog.getByRole('button', { name: 'Save' }).tap();
	await expect(dialog).toBeHidden();

	// Session's Who can come in, beside "Spectators can message".
	const settings = await settingsWindow(host.page, 'Who can come in');
	const join = settings.getByRole('checkbox', { name: 'Spectators can join', includeHidden: true });
	await expect(join).toBeChecked();
	await settings.getByText('Spectators can join', { exact: true }).tap();
	await expect(join).not.toBeChecked();

	// Public games says so: a crossed-out eye by the name, or a Spectators column on the widest
	// tables (a laptop's).
	await page.goto('/join-game#public');
	const row = page.getByTestId('public-games').getByRole('row').filter({ hasText: name });
	await expect(row.getByRole('img', { name: 'No spectators' })).toBeVisible();
	expect(await crampedTables(page)).toEqual([]);
	await page.goto(`/public-games/${code}`);
	await expect(page.getByRole('definition').filter({ hasText: 'Not allowed' })).toBeVisible();

	// Once the game has begun, someone new could only watch, so the room turns them away.
	// One character, so the bank offers Start game.
	await host.page.goto(board);
	await host.page.getByRole('button', { name: /^Seat 1:/ }).tap();
	const sheet = host.page.locator('[data-scope="drawer"][data-part="content"]');
	await sheet.getByRole('button', { name: 'Choose' }).first().tap();
	await host.page
		.getByRole('dialog', { name: 'Character for Seat 1' })
		.getByRole('button', { name: 'Outlaw', exact: true })
		.tap();
	await host.page.keyboard.press('Escape');
	await expect(sheet).toBeHidden();
	await tapStartGame(
		host.page,
		host.page
			.getByRole('list', { name: 'Reminder bank' })
			.locator('..')
			.getByRole('button', { name: 'Start game', exact: true })
	);
	const late = await signedIn(browser, 'latecomer');
	await adult(late.page);
	await late.page.goto(`/join/${code}`);
	await expect(late.page.getByRole('alert')).toContainText('doesn’t allow spectators');
});
