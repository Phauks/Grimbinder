import { openTab } from './tabs.ts';
import { expect, test, type Page } from '@playwright/test';
import { renderSVG } from 'uqr';
import { aimCamera, qrSrc } from './camera.ts';
import { GAME_INFO, toBoard } from './new-game.ts';
import { openProfile, setPlayerName } from './player-name.ts';
import {
	befriend,
	cancelRequest,
	closeFriendSettings,
	expectSent,
	friendSettings,
	liveRoom,
	sayAdult,
	sendRequest,
	signedIn,
	unique,
	waiting
} from './friends.ts';
import { menuAt, goTo } from './shell.ts';
import { signInWithCode } from './sign-in.ts';
import { encodeSharedScript } from '../src/lib/features/scripts/share.ts';
import { FRIEND_SCRIPTS_API } from '../src/lib/core/protocol/friends/friend-scripts-protocol.ts';
import { paneButton, sessionSection } from './players.ts';

// Friends (plan F1): two accounts, each in its own browser, find each other by username.
// Local runs use the preview email sender, so each sign-in code is shown on screen.

/** Opens Friends from the menu's "You" group. */
async function openFriends(page: Page) {
	await goTo(page, 'Social', 'Friends');
	await expect(page).toHaveURL(/\/friends$/);
	await expect(page.getByRole('heading', { name: 'Friends', level: 1 })).toBeVisible();
}

test('signed out, Friends asks to sign in', async ({ page }) => {
	await page.goto('/');
	await goTo(page, 'Social', 'Friends');
	await expect(page).toHaveURL(/\/sign-in#\/friends$/);
	await expect(page.getByText('Sign in to add friends.')).toBeVisible();
	await expect(page.getByLabel('Email address')).toBeVisible();
});

test('asking by username, accepting, and removing a friend', async ({ browser }) => {
	const ann = await signedIn(browser, 'ann');
	const bob = await signedIn(browser, 'bob');

	await openFriends(ann.page);
	await expect((await friendSettings(ann.page)).getByTestId('friends-username')).toHaveText(
		ann.username
	);
	await closeFriendSettings(ann.page);
	await expect(ann.page.getByTestId('friend-list-none')).toHaveText('No friends');

	// A name nobody holds, and Ann's own, are refused in the dialog.
	let dialog = await sendRequest(ann.page, unique('nobody'));
	await expect(dialog.getByRole('status')).toHaveText('Nobody has that username.');
	await dialog.getByLabel('Username', { exact: true }).fill(ann.username);
	await dialog.getByRole('button', { name: 'Send request' }).tap();
	await expect(dialog.getByRole('status')).toHaveText('That’s your own username.');
	await dialog.getByRole('button', { name: 'Cancel' }).tap();

	// Usernames ignore case.
	dialog = await sendRequest(ann.page, bob.username.toUpperCase());
	await expect(dialog).toBeHidden();
	await expectSent(ann.page, bob.username);

	// Bob sees the request, counted beside Friends in the menu, and accepts it.
	await bob.page.goto('/');
	await expect((await menuAt(bob.page, 'Social')).getByTestId('friend-requests-count')).toHaveText(
		'1'
	);
	await bob.page.goto('/friends');
	const incoming = waiting(bob.page);
	await expect(incoming).toContainText(ann.username);
	await incoming.getByRole('button', { name: 'Accept' }).tap();
	await expect(bob.page.getByTestId('friend-list')).toContainText(ann.username);
	await expect(bob.page.getByTestId('friend-waiting-none')).toBeVisible();

	await ann.page.reload();
	await expect(ann.page.getByTestId('friend-list')).toContainText(bob.username);
	await expectSent(ann.page);

	// Removing ends it on both sides.
	await ann.page
		.getByTestId('friend-list')
		.getByRole('button', { name: `Actions for ${bob.username}` })
		.tap();
	await ann.page.getByRole('menuitem', { name: 'Remove friend' }).tap();
	await ann.page
		.getByRole('alertdialog', { name: `Remove ${bob.username}?` })
		.getByRole('button', { name: 'Confirm' })
		.tap();
	await expect(ann.page.getByTestId('friend-list-none')).toBeVisible();
	await bob.page.reload();
	await expect(bob.page.getByTestId('friend-list-none')).toBeVisible();
});

// The lists fill in one step, so a row never moves from under a finger as a later answer
// arrives above it; a failed answer for sent scripts doesn't keep friends from showing.
test('Friends shows its lists together, whether or not sent scripts load', async ({ browser }) => {
	const { page } = await signedIn(browser, 'ann');
	let answer = () => {};
	const held = new Promise<void>((resolve) => (answer = resolve));
	await page.route(`**${FRIEND_SCRIPTS_API}`, async (route) => {
		await held;
		await route.abort();
	});
	const loaded = page.waitForResponse((response) => response.url().endsWith('/api/friends'));
	await page.goto('/friends');
	await loaded;
	await expect(page.getByRole('region', { name: 'Waiting for you' })).toContainText('Loading');
	await expect(page.getByTestId('friend-list-none')).toHaveCount(0);
	answer();
	await expect(page.getByTestId('friend-waiting-none')).toBeVisible();
	await expect(page.getByTestId('friend-list-none')).toBeVisible();
	await page.context().close();
});

test('a block is silent, and hiding from search stops new requests', async ({ browser }) => {
	const ann = await signedIn(browser, 'ann');
	const bob = await signedIn(browser, 'bob');

	// Bob asks; Ann blocks him from the request.
	await bob.page.goto('/friends');
	await sendRequest(bob.page, ann.username);
	await expectSent(bob.page, ann.username);
	await ann.page.goto('/friends');
	// Bob's name opens his profile, whose ⋯ has Block.
	await waiting(ann.page).getByRole('link', { name: bob.username }).tap();
	await expect(ann.page).toHaveURL(new RegExp(`/u/${bob.username}$`));
	await ann.page.getByRole('button', { name: 'More actions' }).tap();
	await ann.page.getByRole('menuitem', { name: 'Block' }).tap();
	await ann.page
		.getByRole('alertdialog', { name: `Block ${bob.username}?` })
		.getByRole('button', { name: 'Confirm' })
		.tap();
	await ann.page.goto('/friends');
	await expect(ann.page.getByTestId('friend-waiting-none')).toBeVisible();
	const blocked = (await friendSettings(ann.page)).getByTestId('friend-blocked');
	await expect(blocked).toContainText(bob.username);

	// Bob is not told: asking again still reads as sent, and never reaches Ann.
	await cancelRequest(bob.page);
	await sendRequest(bob.page, ann.username);
	await expectSent(bob.page, ann.username);
	await ann.page.reload();
	await expect(ann.page.getByTestId('friend-waiting-none')).toBeVisible();

	// Unblocked, then hidden from search: Bob can't find her by name.
	await friendSettings(ann.page);
	await blocked.getByRole('button', { name: 'Unblock' }).tap();
	await expect(ann.page.getByTestId('friend-blocked-none')).toBeVisible();
	const findable = ann.page.getByRole('checkbox', {
		name: 'Let people find me by username',
		includeHidden: true
	});
	await expect(findable).toBeChecked();
	await ann.page.getByText('Let people find me by username', { exact: true }).tap();
	await expect(findable).not.toBeChecked();
	await cancelRequest(bob.page);
	const dialog = await sendRequest(bob.page, ann.username);
	await expect(dialog.getByRole('status')).toHaveText('Nobody has that username.');
});

test(
	'a declined request stays declined, until the one who declined asks',
	{
		tag: '@data-check'
	},
	async ({ browser }) => {
		const ann = await signedIn(browser, 'ann');
		const bob = await signedIn(browser, 'bob');
		await bob.page.goto('/friends');
		await sendRequest(bob.page, ann.username);
		await expectSent(bob.page, ann.username);
		await ann.page.goto('/friends');
		const incoming = waiting(ann.page);
		await incoming.getByRole('button', { name: 'Decline' }).tap();
		await expect(ann.page.getByTestId('friend-waiting-none')).toBeVisible();

		// Bob isn't told, and asking again, or cancelling and asking, never reaches Ann.
		await expect(await sendRequest(bob.page, ann.username)).toBeHidden();
		await cancelRequest(bob.page);
		await expect(await sendRequest(bob.page, ann.username)).toBeHidden();
		await expectSent(bob.page, ann.username);
		await ann.page.reload();
		await expect(ann.page.getByTestId('friend-waiting-none')).toBeVisible();
		// Ann's download says whom she declined; Bob's doesn't say that he was.
		const declinedBy = (page: Page) =>
			page.evaluate(async () =>
				(await (await fetch('/api/account/export')).json()).friends.declined.map(
					({ username }: { username: string }) => username
				)
			);
		expect(await declinedBy(ann.page)).toEqual([bob.username]);
		expect(await declinedBy(bob.page)).toEqual([]);

		// Ann changes her mind: asking Bob, who still waits, makes them friends.
		await expect(await sendRequest(ann.page, bob.username)).toBeHidden();
		await expect(ann.page.getByTestId('friend-list')).toContainText(bob.username);
	}
);

test(
	'a deleted account leaves nothing on the list of a friend who blocked it',
	{
		tag: '@data-check'
	},
	async ({ browser }) => {
		const ann = await signedIn(browser, 'ann');
		const bob = await signedIn(browser, 'bob');
		await befriend(ann, bob);
		await ann.page.reload();
		const id = await ann.page.evaluate(
			async () => (await (await fetch('/api/friends')).json()).friends[0].id as string
		);
		const act = (page: Page, path: string, method: string, body: object) =>
			page.evaluate(
				async ([path, method, body]) =>
					(await fetch(path, { method, headers: { 'Content-Type': 'application/json' }, body }))
						.status,
				[path, method, JSON.stringify(body)] as const
			);
		expect(await act(ann.page, '/api/friends/block', 'POST', { id })).toBe(200);
		expect(await act(bob.page, '/api/account', 'DELETE', {})).toBe(200);
		// Nothing is held about the account, so there is nothing to unblock.
		expect(await act(ann.page, '/api/friends/unblock', 'POST', { id })).toBe(404);
	}
);

test('a friend code, scanned or opened, fills in Add friend', async ({ browser }) => {
	const ann = await signedIn(browser, 'ann');
	const bob = await signedIn(browser, 'bob');

	// Ann's own code: a link with her username in the hash, her Profile avatar in the middle.
	await ann.page.goto('/friends');
	await ann.page.getByRole('button', { name: 'Your friend code' }).tap();
	const code = ann.page.getByRole('dialog', { name: 'Your friend code' });
	const link = ann.page.getByRole('textbox', { name: 'Link' });
	await expect(link).toHaveValue(new RegExp(`/friends#friend=${ann.username}$`));
	await expect(ann.page.getByRole('img', { name: 'QR code to add you as a friend' })).toBeVisible();
	// Its middle is her Profile's avatar, as Settings' Profile button shows it (2026-10-30).
	await expect(ann.page.getByTestId('profile-avatar')).toBeVisible();

	// Bob scans it from Add friend: her name is filled in, ready to send.
	await aimCamera(bob.page, qrSrc(renderSVG(await link.inputValue(), { border: 2 })));
	await bob.page.goto('/friends');
	await bob.page.getByRole('button', { name: 'Add friend' }).tap();
	const dialog = bob.page.getByRole('dialog', { name: 'Add friend' });
	await dialog.getByRole('button', { name: 'Scan a code' }).tap();
	await expect(dialog.getByLabel('Username', { exact: true })).toHaveValue(ann.username);
	await dialog.getByRole('button', { name: 'Send request' }).tap();
	await expectSent(bob.page, ann.username);

	// Opened as a link (the phone's own camera app), it opens Add friend the same way.
	await bob.page.goto(`/friends#friend=${ann.username}`);
	await expect(
		bob.page.getByRole('dialog', { name: 'Add friend' }).getByLabel('Username', { exact: true })
	).toHaveValue(ann.username);

	// Hidden from search, Ann has no code to show.
	await code.getByRole('button', { name: 'Close' }).tap();
	await friendSettings(ann.page);
	await ann.page.getByText('Let people find me by username', { exact: true }).tap();
	await expect(
		ann.page.getByRole('checkbox', { name: 'Let people find me by username' })
	).not.toBeChecked();
	await closeFriendSettings(ann.page);
	await ann.page.getByRole('button', { name: 'Your friend code' }).tap();
	await expect(ann.page.getByText("People can't find you by username right now.")).toBeVisible();
});

test('a friend code opened with no account signs in on Friends, then fills in Add friend', async ({
	browser
}) => {
	const ann = await signedIn(browser, 'ann');
	const context = await browser.newContext(test.info().project.use);
	const page = await context.newPage();
	const part = () => Math.floor(Math.random() * 254) + 1;
	await page.setExtraHTTPHeaders({ 'CF-Connecting-IP': `10.${part()}.${part()}.${part()}` });

	// Signed out, the link shows sign-in on Friends itself, not Add friend.
	await page.goto(`/friends#friend=${ann.username}`);
	await expect(page.getByText('Sign in to add friends.')).toBeVisible();
	await expect(page.getByLabel('Email address')).toBeVisible();
	await expect(page).toHaveURL(/\/friends$/);
	await expect(page.getByRole('dialog', { name: 'Add friend' })).toHaveCount(0);

	// The name waits on the device, so a reload keeps it.
	await page.reload();
	const email = `${unique('cat')}@example.com`;
	await signInWithCode(page, email);

	// A new account has its username from signing up, so Add friend opens with Ann's name in.
	const dialog = page.getByRole('dialog', { name: 'Add friend' });
	await expect(dialog.getByLabel('Username', { exact: true })).toHaveValue(ann.username);
	await dialog.getByRole('button', { name: 'Send request' }).tap();
	await expectSent(page, ann.username);

	// Sent, it no longer waits: Friends opens plainly next time.
	await page.reload();
	await expectSent(page, ann.username);
	await expect(page.getByRole('dialog', { name: 'Add friend' })).toHaveCount(0);
});

/** Names a seat on the board, which seats the phone with that name. */
async function nameSeat(page: Page, number: number, name: string) {
	await page.getByRole('link', { name: 'Binder' }).tap();
	await page.getByRole('button', { name: new RegExp(`^Seat ${number}:`) }).tap();
	const sheet = page.locator('[data-scope="drawer"][data-part="content"]');
	await sheet.getByRole('button', { name: 'Edit player name' }).tap();
	await sheet.getByRole('textbox', { name: 'Player name' }).fill(name);
	await sheet.getByRole('textbox', { name: 'Player name' }).press('Enter');
	await page.keyboard.press('Escape');
	await expect(sheet).toBeHidden();
}

test('a player in a live game is added, or blocked, from their profile', async ({ browser }) => {
	// Plan F2 (Trevor, 2026-10-29): a signed-in player's account is always linked to the room;
	// no phone ever learns another's account, only whether Add friend can be offered.
	test.slow();
	const ann = await signedIn(browser, 'ann');
	const bob = await signedIn(browser, 'bob');
	const { board, code } = await liveRoom(ann.page);

	await bob.page.goto(`/join/${code}`);
	await openProfile(bob.page);
	await setPlayerName(bob.page, 'Bob');
	await bob.page.keyboard.press('Escape');
	await expect(ann.page.getByTestId('status-players')).toHaveText('1 player');
	await nameSeat(ann.page, 3, 'Bob');
	await expect(bob.page.getByTestId('player-status-row')).toHaveAttribute('data-seat', '3');

	// The Storyteller opens Bob's profile from Players and asks him.
	await ann.page.goto(`${board}/players`);
	await ann.page
		.getByRole('list', { name: 'Players', exact: true })
		.getByRole('listitem')
		.filter({ hasText: 'Bob' })
		.getByTestId('sheet-avatar')
		.tap();
	const profile = ann.page.getByRole('dialog', { name: 'Bob', exact: true });
	const add = profile.getByTestId('seat-friend');
	await expect(add).toHaveAttribute('data-state', 'add');
	await expect(add).toHaveAccessibleName('Add friend');
	await add.tap();
	await expect(add).toHaveAttribute('data-state', 'requested');
	await expect(add).toHaveAccessibleName('Requested');
	await expect(add).toBeDisabled();

	// Bob's own seat says it is him, and the request waits on his Friends page.
	await openTab(bob.page, 'Grim');
	await bob.page.getByTestId('grim-seat').nth(2).tap();
	await bob.page.getByRole('dialog', { name: 'Seat 3 · Bob' }).getByTestId('sheet-avatar').tap();
	const own = bob.page.getByRole('dialog', { name: 'Bob', exact: true }).getByTestId('seat-friend');
	await expect(own).toHaveAttribute('data-state', 'self');
	await expect(own).toHaveAccessibleName('You');
	await bob.page.goto('/friends');
	await expect(waiting(bob.page)).toContainText(ann.username);

	// Blocked from the same profile, Bob is on her Blocked list and can't be asked again.
	await profile.getByTestId('seat-more').tap();
	await ann.page.getByRole('menuitem', { name: 'Block' }).tap();
	await ann.page.getByRole('button', { name: 'Confirm' }).tap();
	await expect(add).toHaveAttribute('data-state', 'unavailable');
	await ann.page.goto('/friends');
	await expect(await friendSettings(ann.page)).toContainText(bob.username);
});

test('a player adds the Storyteller from Game info', async ({ browser }) => {
	// Trevor, 2026-10-30: players open Game info from their grim's corner, and the Storyteller's
	// name there opens their profile, with Add friend.
	test.slow();
	const ann = await signedIn(browser, 'ann');
	const bob = await signedIn(browser, 'bob');
	// Ann's Profile laurel, which the room shares as a player's (Trevor, 2026-10-30).
	await ann.page.evaluate(() => {
		const key = 'grim-games:player-settings:v1';
		const settings = JSON.parse(localStorage.getItem(key) ?? '{}');
		localStorage.setItem(
			key,
			JSON.stringify({ ...settings, frame: 'ring-gold~m_pulse_1.8__0.05__' })
		);
	});
	const { code } = await liveRoom(ann.page, 'Ann the Storyteller');
	await bob.page.goto(`/join/${code}`);
	await openProfile(bob.page);
	await setPlayerName(bob.page, 'Bob');
	await bob.page.keyboard.press('Escape');

	await openTab(bob.page, 'Grim');
	// From the grim's top right: a phone's corner often has no room for the script's name.
	await bob.page.getByTestId('grim-game-info').tap();
	const info = bob.page.getByRole('dialog', { name: GAME_INFO });
	await expect(info).toContainText('First Round');
	await info.getByTestId('info-storyteller').tap();
	await expect(info).toBeHidden();
	const profile = bob.page.getByRole('dialog', { name: 'Ann the Storyteller', exact: true });
	// Her laurel, as a player's profile shows theirs.
	await expect(profile.locator('svg[data-frame="ring-gold~m_pulse_1.8__0.05__"]')).toBeAttached();
	await expect(profile).not.toContainText('None');
	const add = profile.getByTestId('seat-friend');
	await expect(add).toHaveAttribute('data-state', 'add');
	await add.tap();
	await expect(add).toHaveAttribute('data-state', 'requested');

	await ann.page.goto('/friends');
	await expect(waiting(ann.page)).toContainText(bob.username);
});

test('people from a finished game are on Recent players, with Add friend', async ({ browser }) => {
	// Plan F3: when a game ends, its signed-in Storyteller and seated players remember each
	// other, and each can ask from their Friends page.
	test.slow();
	const ann = await signedIn(browser, 'ann');
	const bob = await signedIn(browser, 'bob');
	const { board, code } = await liveRoom(ann.page, 'Ann the Storyteller');
	await bob.page.goto(`/join/${code}`);
	await openProfile(bob.page);
	await setPlayerName(bob.page, 'Bob');
	await bob.page.keyboard.press('Escape');
	await expect(ann.page.getByTestId('status-players')).toHaveText('1 player');
	await nameSeat(ann.page, 3, 'Bob');
	await expect(bob.page.getByTestId('player-status-row')).toHaveAttribute('data-seat', '3');

	// Nobody is there until the game is over.
	await bob.page.goto('/friends');
	await expect(bob.page.getByTestId('friend-recent-none')).toBeVisible();

	await ann.page.goto(board);
	await paneButton(ann.page, 'Session', 'End game');
	const end = ann.page.getByRole('alertdialog', { name: 'End game?' });
	await end.getByRole('button', { name: 'Confirm', exact: true }).tap();
	await expect(ann.page.getByTestId('game-over')).toBeVisible();

	// Bob sees Ann, by her username, as she was called in the game.
	await expect(async () => {
		await bob.page.reload();
		await expect(bob.page.getByTestId('friend-recent')).toContainText(ann.username, {
			timeout: 2000
		});
	}).toPass();
	const row = bob.page.getByTestId('friend-recent').getByRole('listitem');
	await expect(row.getByTestId('player-badge')).toHaveText('Ann the Storyteller');
	await expect(row).toContainText('Games together: 1');
	const add = row.getByTestId('seat-friend');
	await expect(add).toHaveAttribute('data-state', 'add');
	await add.tap();
	await expect(add).toHaveAttribute('data-state', 'requested');

	// Ann has Bob on hers, and his request waiting.
	await ann.page.goto('/friends');
	await expect(waiting(ann.page)).toContainText(bob.username);
	await expect(ann.page.getByTestId('friend-recent')).toContainText(bob.username);
	await expect(ann.page.getByTestId('friend-recent').getByTestId('player-badge')).toHaveText('Bob');

	// The game counts on both profiles, which anyone can open (plan F11).
	await ann.page.goto(`/u/${bob.username}`);
	await expect(ann.page.getByTestId('profile-games')).toHaveText('Games played: 1');
	// Its Report goes to the site's admins (Trevor, 2026-12-22).
	await ann.page.getByRole('button', { name: 'More actions' }).tap();
	await ann.page.getByRole('menuitem', { name: 'Report' }).tap();
	await expect(
		ann.page
			.getByRole('dialog', { name: 'Report', exact: true })
			.getByRole('textbox', { name: 'Title' })
	).toHaveValue(`Profile ${bob.username}`);

	// Someone met in a game can be blocked from Recent players, which they then leave (Trevor,
	// 2026-12-22: "Block anyone you meet").
	await bob.page.goto('/friends');
	await row.getByRole('button', { name: `Actions for ${ann.username}` }).tap();
	await bob.page.getByRole('menuitem', { name: 'Block' }).tap();
	await bob.page
		.getByRole('alertdialog', { name: `Block ${ann.username}?` })
		.getByRole('button', { name: 'Confirm' })
		.tap();
	await expect(bob.page.getByTestId('friend-recent-none')).toBeVisible();
	await bob.page.goto(`/u/${ann.username}`);
	await bob.page.getByRole('button', { name: 'More actions' }).tap();
	await bob.page.getByRole('menuitem', { name: 'Unblock' }).tap();
	await bob.page.getByRole('button', { name: 'More actions' }).tap();
	await expect(bob.page.getByRole('menuitem', { name: 'Block', exact: true })).toBeVisible();
});

/** Ends the board's game from ⋯, as it stands. */
async function endBoardGame(page: Page) {
	await paneButton(page, 'Session', 'End game');
	const end = page.getByRole('alertdialog', { name: 'End game?' });
	await end.getByRole('button', { name: 'Confirm', exact: true }).tap();
	await expect(page.getByTestId('game-over')).toBeVisible();
}

test('Recent players counts every game together, with Add friend', async ({ browser }) => {
	// Plan F13 (Trevor, 2026-11-02): Recent players is sorted by games together, most first
	// (friend-rules.test.ts), so the people you play with most are at the top. No Suggestions.
	test.slow();
	const ann = await signedIn(browser, 'ann');
	const bob = await signedIn(browser, 'bob');
	const { board, code } = await liveRoom(ann.page, 'Ann the Storyteller');
	await bob.page.goto(`/join/${code}`);
	await openProfile(bob.page);
	await setPlayerName(bob.page, 'Bob');
	await bob.page.keyboard.press('Escape');
	await expect(ann.page.getByTestId('status-players')).toHaveText('1 player');
	await nameSeat(ann.page, 3, 'Bob');
	await expect(bob.page.getByTestId('player-status-row')).toHaveAttribute('data-seat', '3');

	// One game together.
	await ann.page.goto(board);
	await endBoardGame(ann.page);
	await bob.page.goto('/friends');
	await expect(async () => {
		await bob.page.reload();
		await expect(bob.page.getByTestId('friend-recent')).toContainText('Games together: 1', {
			timeout: 2000
		});
	}).toPass();
	await expect(bob.page.getByRole('heading', { name: 'Suggestions' })).toHaveCount(0);

	// The next game in the same room, with Bob still in seat 3.
	await paneButton(ann.page, 'Session', 'New game');
	await ann.page
		.getByRole('dialog', { name: 'New game' })
		.getByRole('button', { name: 'Create game' })
		.tap();
	await toBoard(ann.page);
	await endBoardGame(ann.page);

	// Two games, and Add friend asks Ann from her row.
	await expect(async () => {
		await bob.page.reload();
		await expect(bob.page.getByTestId('friend-recent')).toContainText('Games together: 2', {
			timeout: 2000
		});
	}).toPass();
	const row = bob.page.getByTestId('friend-recent').getByRole('listitem');
	await expect(row).toContainText(ann.username);
	const add = row.getByTestId('seat-friend');
	await expect(add).toHaveAttribute('data-state', 'add');
	await add.tap();
	await expect(add).toHaveAttribute('data-state', 'requested');
	await expectSent(bob.page, ann.username);

	await ann.page.goto('/friends');
	await expect(waiting(ann.page)).toContainText(bob.username);
	await expect(ann.page.getByTestId('friend-recent')).toContainText('Games together: 2');
});

test('the Storyteller invites a friend, who joins from Friends', async ({ browser }) => {
	// Plan F4: Invite friends on the room's Share; the invite waits on the friend's Friends
	// page with Join, and the sidebar counts it.
	test.slow();
	const ann = await signedIn(browser, 'ann');
	const bob = await signedIn(browser, 'bob');
	await befriend(ann, bob);
	const { code } = await liveRoom(ann.page);

	await ann.page.getByRole('button', { name: 'Invite friends' }).tap();
	const sheet = ann.page.getByRole('dialog', { name: 'Invite friends' });
	const row = sheet.getByTestId('invite-friends').getByRole('listitem').filter({
		hasText: bob.username
	});
	await row.getByRole('button', { name: 'Invite' }).tap();
	await expect(row.getByRole('button', { name: 'Invited' })).toBeDisabled();
	await sheet.getByRole('button', { name: 'Close' }).tap();

	// Counted beside Friends in Bob's menu, as a request is.
	await bob.page.goto('/');
	await expect((await menuAt(bob.page, 'Social')).getByTestId('friend-requests-count')).toHaveText(
		'1'
	);
	await bob.page.goto('/friends');
	const invite = waiting(bob.page);
	await expect(invite).toContainText(ann.username);
	await expect(invite).toContainText('Invites you to First Round');
	await expect(bob.page.getByTestId('friend-waiting-count')).toHaveText('1');
	await invite.getByRole('link', { name: 'Join' }).tap();
	await expect(bob.page).toHaveURL(new RegExp(`/join-game#${code}$`));
	await expect(bob.page.getByTestId('room-preview')).toContainText('First Round');
	await bob.page.getByRole('button', { name: 'Join as player' }).tap();
	await openProfile(bob.page);
	await setPlayerName(bob.page, 'Bob');
	await bob.page.keyboard.press('Escape');
	await expect(ann.page.getByTestId('status-players')).toHaveText('1 player');

	// Bob is in the room now, and the sheet says so.
	await ann.page.getByRole('button', { name: 'Invite friends' }).tap();
	await expect(row.getByRole('button', { name: 'In the room' })).toBeDisabled();
	await sheet.getByRole('button', { name: 'Close' }).tap();

	// Declined, it goes.
	await bob.page.goto('/friends');
	await invite.getByRole('button', { name: 'Decline' }).tap();
	await expect(bob.page.getByTestId('friend-waiting-none')).toBeVisible();
});

test("friends see each other's presence, and join a game its Storyteller opened to friends", async ({
	browser
}) => {
	// Plan F5 (Trevor approved presence with a switch, and joining without an invite only when
	// the Storyteller allows it per room, 2026-10-28).
	test.slow();
	const ann = await signedIn(browser, 'ann');
	const bob = await signedIn(browser, 'bob');
	await befriend(ann, bob);
	const annRow = bob.page.getByTestId('friend-list').getByRole('listitem');
	await expect(annRow.getByTestId('friend-presence')).toHaveText('Last seen this hour');

	const { code } = await liveRoom(ann.page);
	await expect(async () => {
		await bob.page.reload();
		await expect(annRow.getByTestId('friend-presence')).toHaveText('In a game', {
			timeout: 2000
		});
	}).toPass();
	await expect(annRow.getByRole('link', { name: 'Join' })).toHaveCount(0);

	// Ann opens her room to friends; Bob's row offers Join. The switch moves at once and stays
	// enabled while it saves, so its text never dims and flashes (Trevor, 2026-11-15).
	const openSwitch = ann.page.getByRole('checkbox', { name: 'Friends can join without an invite' });
	await expect(openSwitch).toBeEnabled();
	let release = (): void => {};
	const held = new Promise<void>((resolve) => (release = resolve));
	await ann.page.route('**/api/friends/room', async (route) => {
		await held;
		await route.continue();
	});
	await ann.page.getByText('Friends can join without an invite', { exact: true }).tap();
	await expect(openSwitch).toBeChecked();
	await expect(openSwitch).toBeEnabled();
	release();
	await expect(async () => {
		await bob.page.reload();
		await expect(annRow.getByRole('link', { name: 'Join' })).toBeVisible({ timeout: 2000 });
	}).toPass();
	await annRow.getByRole('link', { name: 'Join' }).tap();
	await expect(bob.page).toHaveURL(new RegExp(`/join-game#${code}$`));
	await expect(bob.page.getByTestId('room-preview')).toContainText('First Round');

	// Ann hides her presence: Bob sees none of it.
	await ann.page.goto('/friends');
	await friendSettings(ann.page);
	await ann.page.getByText('Let friends see when I’m on', { exact: true }).tap();
	await bob.page.goto('/friends');
	await expect(annRow).toContainText(ann.username);
	await expect(annRow.getByTestId('friend-presence')).toHaveCount(0);
	await expect(annRow.getByRole('link', { name: 'Join' })).toHaveCount(0);
});

// Trevor, 2026-12-22: pronouns and the profile look, "As in the mockups".
test('pronouns and a profile look show to friends, and to everyone once opened', async ({
	browser
}) => {
	// Two sign-ups, a friendship, then four views of it: 17 s alone, as the next test is.
	test.slow();
	const ann = await signedIn(browser, 'ann');
	const bob = await signedIn(browser, 'bob');
	await befriend(ann, bob);

	// Bob writes his pronouns, which only his games see at first, and his tag-line.
	await bob.page.goto('/profile');
	await bob.page.getByRole('button', { name: 'Edit pronouns' }).tap();
	const dialog = bob.page.getByRole('dialog', { name: 'Pronouns', exact: true });
	await expect(dialog).toContainText('People in your games can see this, public games included.');
	await dialog.getByRole('button', { name: 'they/them' }).tap();
	await expect(dialog.getByLabel('Your pronouns')).toHaveValue('they/them');
	await dialog.getByRole('button', { name: 'Save' }).tap();
	await expect(bob.page.getByTestId('pronouns-text')).toHaveText('they/them');
	await bob.page.getByRole('button', { name: 'Edit tag-line' }).tap();
	const tagline = bob.page.getByRole('dialog', { name: 'Tag-line', exact: true });
	await tagline.getByRole('textbox').fill('Never the Beast.');
	await tagline.getByRole('button', { name: 'Save' }).tap();

	// Ann, a friend, sees the tag-line on his page, and no pronouns.
	const look = ann.page.getByTestId('profile-look');
	await expect(async () => {
		await ann.page.goto(`/u/${bob.username}`);
		await expect(look).toContainText('Never the Beast.', { timeout: 3000 });
	}).toPass();
	await expect(ann.page.getByTestId('profile-games')).not.toContainText('they/them');

	// Shared with friends, they sit beside his name on Friends too.
	await bob.page.getByRole('button', { name: 'Edit pronouns' }).tap();
	await dialog.getByText('Also show to friends and on my profile page').tap();
	await dialog.getByRole('button', { name: 'Save' }).tap();
	await expect(async () => {
		await ann.page.goto('/friends');
		await expect(ann.page.getByTestId('friend-pronouns')).toHaveText('they/them', {
			timeout: 3000
		});
	}).toPass();

	// A stranger sees none of it until Bob opens his profile to everyone.
	const stranger = await (await browser.newContext(test.info().project.use)).newPage();
	await stranger.goto(`/u/${bob.username}`);
	await expect(stranger.getByTestId('profile-items-none')).toBeVisible();
	await expect(stranger.getByTestId('profile-look')).toHaveCount(0);
	await bob.page.getByText('Show my profile to everyone', { exact: true }).tap();
	await expect(async () => {
		await stranger.reload();
		await expect(stranger.getByTestId('profile-look')).toContainText('Never the Beast.', {
			timeout: 3000
		});
	}).toPass();
	await expect(stranger.getByTestId('profile-games')).toContainText('they/them');
});

// Trevor, 2026-12-23: "Allow users to add links to other websites like social media and YouTube",
// a row for each link (B), and 18 or over to show them to everyone.
test('links show to friends, and to everyone from someone 18 or over', async ({ browser }) => {
	const ann = await signedIn(browser, 'ann');
	const bob = await signedIn(browser, 'bob');
	await befriend(ann, bob);

	await bob.page.goto('/profile');
	await bob.page.getByRole('button', { name: 'Edit links' }).tap();
	const dialog = bob.page.getByRole('dialog', { name: 'Links', exact: true });
	const field = dialog.getByLabel('Paste a link');
	await field.fill('http://twitch.tv/bob');
	await dialog.getByRole('button', { name: 'Add' }).tap();
	await expect(dialog.getByRole('status')).toContainText('starting with https');
	await field.fill('twitch.tv/bob?ref=me');
	await dialog.getByRole('button', { name: 'Add' }).tap();
	await expect(dialog.getByRole('listitem')).toHaveText(/^\s*Twitch\s*twitch\.tv\/bob\s*$/);
	// A stopped word is found in an address too.
	await field.fill('https://bob.example/f4ggot');
	await dialog.getByRole('button', { name: 'Save' }).tap();
	const stopped = bob.page.getByRole('dialog', { name: "You can't send that" });
	await expect(stopped.getByTestId('stopped-word')).toContainText('“f4ggot”');
	await stopped.getByRole('button', { name: 'Close' }).last().tap();
	await dialog.getByRole('button', { name: 'Remove bob.example/f4ggot' }).tap();
	// One still in the field is saved too.
	await field.fill('https://bob.example');
	await dialog.getByRole('button', { name: 'Save' }).tap();
	await expect(dialog).toBeHidden();
	const marks = bob.page.getByTestId('links-marks');
	await expect(marks.getByRole('img', { name: 'Twitch' })).toBeVisible();
	await expect(marks.getByRole('img', { name: 'Website' })).toBeVisible();

	const rows = (page: Page) => page.getByTestId('profile-links').getByRole('link');
	await expect(async () => {
		await ann.page.goto(`/u/${bob.username}`);
		await expect(rows(ann.page)).toHaveCount(2, { timeout: 3000 });
	}).toPass();
	await expect(rows(ann.page).first()).toHaveAttribute('href', 'https://twitch.tv/bob');
	await expect(rows(ann.page).first()).toHaveAttribute('rel', 'noopener noreferrer nofollow');
	await expect(rows(ann.page).last()).toHaveText(/Website\s*bob\.example/);

	// A report of the page takes the links Ann sees along: no admin could see them otherwise.
	await ann.page.getByRole('button', { name: 'More actions' }).tap();
	await ann.page.getByRole('menuitem', { name: 'Report' }).tap();
	const report = ann.page.getByRole('dialog', { name: 'Report', exact: true });
	await report.getByRole('button', { name: 'See what’s sent' }).tap();
	await expect(report).toContainText(/https:\/\/twitch\.tv\/bob\s+https:\/\/bob\.example\//);
	await report.getByRole('button', { name: 'Cancel' }).tap();

	// Opening the page to everyone asks Bob's age; without a yes his links stay with friends.
	const switched = bob.page.getByText('Show my profile to everyone', { exact: true });
	const asked = bob.page.getByRole('alertdialog', { name: 'Are you 18 or over?' });
	await switched.tap();
	await asked.getByRole('button', { name: 'Cancel' }).tap();
	const stranger = await (await browser.newContext(test.info().project.use)).newPage();
	await expect(async () => {
		await stranger.goto(`/u/${bob.username}`);
		await expect(stranger.getByTestId('profile-look')).toBeVisible({ timeout: 3000 });
	}).toPass();
	await expect(rows(stranger)).toHaveCount(0);
	await switched.tap();
	await expect(asked).toBeHidden();
	await switched.tap();
	await sayAdult(bob.page);
	await expect(async () => {
		await stranger.reload();
		await expect(rows(stranger)).toHaveCount(2, { timeout: 3000 });
	}).toPass();
});

// Trevor, 2026-10-30: "hey, use this script to a friend. Or instead of having to login, they
// can just point at their profile" (plan F9, F10).
test('a script sent to a friend, and one shown on a profile anyone can open', async ({
	browser
}) => {
	// Two sign-ups, a friendship, then the script both ways and a stranger's view: about 16 s
	// alone, past the 30 s default beside other tests, as the other two-account tests are.
	test.slow();
	const ann = await signedIn(browser, 'ann');
	const bob = await signedIn(browser, 'bob');
	await befriend(ann, bob);

	const script = [
		{ id: '_meta', name: 'Friend Night', author: 'Ann' },
		'cardcounter',
		'pianoplayer',
		'outlaw'
	];
	await ann.page.goto(`/play#s=${await encodeSharedScript(script)}`);
	await expect(ann.page.getByRole('heading', { name: 'Friend Night', level: 1 })).toBeVisible();
	await ann.page.getByRole('button', { name: 'Share script' }).tap();
	const share = ann.page.getByRole('dialog', { name: 'Share', exact: true });
	await share.getByRole('button', { name: 'Send to a friend' }).tap();
	const choose = ann.page.getByRole('dialog', { name: 'Send to a friend' });
	const row = choose.getByTestId('send-script-friends').getByRole('listitem');
	await expect(row).toContainText(bob.username);
	await row.getByRole('button', { name: 'Send' }).tap();
	await expect(row.getByRole('button', { name: 'Sent' })).toBeDisabled();
	await choose.getByRole('button', { name: 'Close' }).tap();
	const publish = share.getByRole('checkbox', { name: 'Show on my profile' });
	await expect(publish).toBeEnabled();
	await share.getByText('Show on my profile', { exact: true }).tap();
	await expect(publish).toBeChecked();

	// Bob finds it under Waiting for you; Open loads it into his Library.
	await bob.page.reload();
	const inbox = waiting(bob.page);
	await expect(inbox).toContainText(ann.username);
	await expect(inbox).toContainText('Sent you Friend Night');
	// The menu counts it too.
	const count = (await menuAt(bob.page, 'Social')).getByTestId('friend-requests-count');
	await expect(count).toHaveText('1');
	await bob.page.keyboard.press('Escape');
	await inbox.getByRole('link', { name: 'Open' }).tap();
	await expect(bob.page).toHaveURL(/\/workshop\/search$/);
	// Search shows it once saved; leaving sooner would drop the save.
	await expect(bob.page.getByText('Friend Night').first()).toBeVisible();
	await bob.page.goto('/library');
	await expect(bob.page.getByText('Friend Night').first()).toBeVisible();
	await bob.page.goto('/friends');
	await inbox.getByRole('button', { name: 'Dismiss' }).tap();
	await expect(bob.page.getByTestId('friend-waiting-none')).toBeVisible();

	// Tapping a friend opens their profile, with the scripts they show there.
	await bob.page.getByTestId('friend-list').getByRole('link', { name: ann.username }).tap();
	await expect(bob.page).toHaveURL(new RegExp(`/u/${ann.username}$`));
	await expect(bob.page.getByRole('heading', { name: ann.username, level: 1 })).toBeVisible();
	await expect(bob.page.getByTestId('profile-items')).toContainText('Friend Night');
	await expect(bob.page.getByRole('button', { name: 'Add friend' })).toBeDisabled();

	// Signed out, the same link opens it, with no Add friend.
	const stranger = await (await browser.newContext(test.info().project.use)).newPage();
	await stranger.goto(`/u/${ann.username.toUpperCase()}`);
	const scripts = stranger.getByTestId('profile-items');
	await expect(scripts).toContainText('Friend Night');
	await expect(stranger.getByRole('button', { name: 'Add friend' })).toHaveCount(0);
	await scripts.getByRole('link', { name: 'Open' }).tap();
	await expect(stranger).toHaveURL(/\/workshop\/search$/);

	// Published means public (Trevor, 2026-10-30): hiding from search leaves the profile open.
	await ann.page.goto('/friends');
	await friendSettings(ann.page);
	await ann.page.getByText('Let people find me by username', { exact: true }).tap();
	await expect(
		ann.page.getByRole('checkbox', { name: 'Let people find me by username', includeHidden: true })
	).not.toBeChecked();
	await stranger.goto(`/u/${ann.username}`);
	await expect(stranger.getByTestId('profile-items')).toContainText('Friend Night');

	// Ann takes it off her profile in Friend settings.
	await ann.page
		.getByTestId('profile-scripts')
		.getByRole('button', { name: 'Remove Friend Night from your profile' })
		.tap();
	await expect(ann.page.getByTestId('profile-scripts-none')).toBeVisible();
	await stranger.goto(`/u/${ann.username}`);
	await expect(stranger.getByTestId('profile-items-none')).toBeVisible();
	await stranger.goto(`/u/${unique('nobody')}`);
	await expect(stranger.getByRole('status')).toHaveText('Nobody has that username.');
});

test('the Storyteller hands the room to a friend in it, who takes over with no code', async ({
	browser
}) => {
	// Plan F14: Room transfer lists friends with a phone in the room, each with Hand over; the
	// friend's phone opens Room transfer with what comes, no code to type, and takes over.
	// Two sign-ups, a friendship, a join and the hand-over: past the 30 s default.
	test.slow();
	const ann = await signedIn(browser, 'ann');
	const bob = await signedIn(browser, 'bob');
	await befriend(ann, bob);
	const { board, code } = await liveRoom(ann.page, 'Ann');

	// Room transfer, before Bob is in the room: no friends listed, in their place.
	await ann.page.goto(board);
	await (
		await sessionSection(ann.page, 'Online room')
	)
		.getByRole('button', { name: 'Room transfer' })
		.tap();
	const dialog = ann.page.getByRole('dialog', { name: 'Room transfer' });
	const friendsHere = dialog.getByRole('region', { name: 'Friends in the room' });
	await expect(friendsHere.getByTestId('transfer-friends-none')).toHaveText('No friends');

	// Bob joins as a player: the list shows him, with Hand over.
	await bob.page.goto(`/join/${code}`);
	await openProfile(bob.page);
	await setPlayerName(bob.page, 'Bob');
	await bob.page.keyboard.press('Escape');
	const row = friendsHere
		.getByTestId('transfer-friends')
		.getByRole('listitem')
		.filter({ hasText: bob.username });
	await row.getByRole('button', { name: 'Hand over' }).tap();
	await expect(row.getByRole('button', { name: 'Offered' })).toBeDisabled();

	// Bob's phone opens Room transfer by itself, with what comes and no code field.
	const take = bob.page.getByRole('dialog', { name: 'Room transfer' });
	await expect(take).toContainText('The Storyteller is handing this room to you.');
	await expect(take.getByTestId('transfer-status')).toContainText('Ann');
	await expect(take.getByTestId('transfer-status')).toContainText('and a new game');
	await expect(take.getByRole('textbox', { name: 'Transfer code' })).toHaveCount(0);
	await take.getByRole('button', { name: 'Take over' }).tap();

	// No Allow step: the Storyteller already chose Bob. His device runs the room now, and
	// Ann's is put out of it, joining as a player.
	await expect(bob.page).toHaveURL(/\/new-game$/);
	await expect(ann.page).toHaveURL(new RegExp(`/join/${code}$`));
	await expect(ann.page.getByText('This room has a new Storyteller.')).toBeVisible();
});
