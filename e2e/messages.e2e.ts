import { encodeSharedScript } from '../src/lib/features/scripts/share.ts';
import { expect, test, type Page } from '@playwright/test';
import { listedAdmin, sayWhy, signIn } from './admin.ts';
import { befriend, liveRoom, signedIn } from './friends.ts';
import { menuAt } from './shell.ts';

// Messages between accounts, outside a game (Trevor, 2026-12-22: "Improve messaging functionality
// between accounts outside of games. Allow multi user conversations"; he picked a page of its
// own, with friends' chats and each group's chat). Who may do what is in
// worker/messages/messages.test.ts; these are the screens.

const chatRow = (page: Page, name: string | RegExp) =>
	page.getByTestId('messages').getByRole('button', { name });
const lines = (page: Page) => page.getByTestId('chat-lines');

async function newChat(page: Page, friends: string[], name?: string) {
	await page.goto('/messages');
	await page.getByRole('button', { name: 'New chat' }).tap();
	const dialog = page.getByRole('dialog', { name: 'New chat' });
	await expect(dialog.getByRole('button', { name: 'Start chat' })).toBeDisabled();
	for (const friend of friends) await dialog.getByRole('checkbox', { name: `Add ${friend}` }).tap();
	if (name) await dialog.getByLabel('Chat name (optional)').fill(name);
	await dialog.getByRole('button', { name: 'Start chat' }).tap();
	await expect(dialog).toBeHidden();
}

async function write(page: Page, to: string, text: string) {
	await page.getByRole('textbox', { name: `Message ${to}` }).fill(text);
	await page.getByRole('button', { name: 'Send', exact: true }).tap();
	await expect(lines(page)).toContainText(text);
}

/** Opens a line's actions: a sheet on a phone, its More menu where there is room. */
async function lineAction(page: Page, text: string, action: string) {
	await lines(page).getByText(text).tap();
	const sheet = page.getByTestId('chat-line-actions');
	const more = lines(page).getByRole('button', { name: 'More' }).last();
	await expect(sheet.or(more).first()).toBeVisible();
	if (await sheet.isVisible()) await sheet.getByRole('button', { name: action }).tap();
	else {
		await more.tap();
		await page.getByRole('menuitem', { name: action }).tap();
	}
}

test('two friends write to each other from the menu, as it happens', async ({ browser }) => {
	test.slow();
	const [ann, bob] = await Promise.all([signedIn(browser, 'ann'), signedIn(browser, 'bob')]);
	await befriend(ann, bob);

	// From the friend's row; the profile's button opens the same chat.
	await ann.page.goto('/friends');
	const message = { name: `Message ${bob.username}` };
	await ann.page.getByTestId('friend-list').getByRole('button', message).tap();
	await expect(ann.page).toHaveURL(/\/messages$/);
	await write(ann.page, bob.username, 'Good game last night!');
	await ann.page.goto(`/u/${bob.username}`);
	await ann.page.getByRole('button', message).tap();
	await expect(lines(ann.page)).toContainText('Good game last night!');

	// Bob sees it counted in the menu, then reads and answers it.
	await bob.page.goto('/');
	const menu = await menuAt(bob.page, 'Social');
	await expect(menu.getByTestId('messages-count')).toHaveText('1');
	await menu.getByRole('link', { name: /^Messages/ }).tap();
	await expect(bob.page).toHaveURL(/\/messages$/);
	await chatRow(bob.page, new RegExp(ann.username)).first().tap();
	await expect(lines(bob.page)).toContainText('Good game last night!');
	// Ann sees that he types, not what, until he empties the field or sends it.
	const field = bob.page.getByRole('textbox', { name: `Message ${ann.username}` });
	const typing = ann.page.getByTestId('chat-typing');
	await field.fill('Same');
	await expect(typing).toContainText(`${bob.username} is typing`);
	await expect(bob.page.getByTestId('chat-typing')).toHaveCount(0);
	await field.fill('');
	await expect(typing).toHaveCount(0);
	await write(bob.page, ann.username, 'Same time Friday?');
	// Ann's open page gets it without a reload.
	await expect(lines(ann.page)).toContainText('Same time Friday?');

	// A pinned message is at hand for both, until either unpins it (Trevor picked it, 2026-12-22).
	await lineAction(ann.page, 'Same time Friday?', 'Pin');
	const pinned = (page: Page) => page.getByRole('dialog', { name: 'Pinned messages' });
	await bob.page.getByTestId('chat-pins').tap();
	await expect(pinned(bob.page)).toContainText('Same time Friday?');
	await pinned(bob.page).getByRole('button', { name: 'Unpin' }).tap();
	await expect(pinned(bob.page)).not.toContainText('Same time Friday?');
	await bob.page.keyboard.press('Escape');
	await expect(ann.page.getByTestId('chat-pins')).toBeDisabled();

	// A message deleted by who wrote it goes for both.
	await lineAction(bob.page, 'Same time Friday?', 'Delete');
	const sure = bob.page.getByRole('alertdialog', { name: 'Delete this message?' });
	await sure.getByRole('button', { name: 'Confirm' }).tap();
	await expect(lines(bob.page)).not.toContainText('Same time Friday?');
	await expect(lines(ann.page)).not.toContainText('Same time Friday?');
});

test(
	'a message sent before the chat has loaded stays',
	{ tag: '@data-check' },
	async ({ browser }) => {
		const [ann, bob] = await Promise.all([signedIn(browser, 'ann'), signedIn(browser, 'bob')]);
		await befriend(ann, bob);
		// The page the server read before the message was sent comes only after it.
		let sent = () => {};
		const once = new Promise<void>((done) => (sent = done));
		await ann.page.route('**/api/messages/open', async (route) => {
			const response = await route.fetch();
			await once;
			await route.fulfill({ response });
		});
		await newChat(ann.page, [bob.username]);
		await ann.page.getByRole('textbox', { name: `Message ${bob.username}` }).fill('First!');
		const answered = ann.page.waitForResponse('**/api/messages/send');
		await ann.page.getByRole('button', { name: 'Send', exact: true }).tap();
		await answered;
		const opened = ann.page.waitForResponse('**/api/messages/open');
		sent();
		await opened;
		await expect(lines(ann.page)).toContainText('First!');
	}
);

test('a friend joins a chat with several people only by saying yes, and can block and leave', async ({
	browser
}) => {
	test.slow();
	const [ann, bob, cat] = await Promise.all([
		signedIn(browser, 'ann'),
		signedIn(browser, 'bob'),
		signedIn(browser, 'cat')
	]);
	await befriend(ann, bob);
	// `befriend` starts from an account with no friends yet.
	await befriend(cat, ann);

	await newChat(ann.page, [bob.username, cat.username], 'Friday crew');
	await write(ann.page, 'Friday crew', 'Who is in?');

	await bob.page.goto('/messages');
	await chatRow(bob.page, /Friday crew/)
		.first()
		.tap();
	const asked = bob.page.getByTestId('chat-asked');
	await expect(asked).toContainText(`${ann.username} asked you to join`);
	await expect(bob.page.getByText('Who is in?')).toBeHidden();
	await asked.getByRole('button', { name: 'Join' }).tap();
	await expect(lines(bob.page)).toContainText('Who is in?');

	// The details say who is in it, who hasn't answered, and how long messages stay.
	await bob.page.getByRole('button', { name: 'Chat details' }).tap();
	const details = bob.page.getByRole('dialog', { name: 'Friday crew' });
	await expect(details.getByTestId('chat-people')).toContainText('Hasn’t joined yet');
	await expect(details).toContainText('Messages are deleted after a year.');
	await bob.page.keyboard.press('Escape');
	await expect(details).toBeHidden();

	// Blocking takes the other's lines out of what Bob sees, and Bob stays in the chat.
	await lineAction(bob.page, 'Who is in?', 'Block');
	const sure = bob.page.getByRole('alertdialog', { name: `Block ${ann.username}?` });
	await sure.getByRole('button', { name: 'Confirm' }).tap();
	await expect(lines(bob.page)).not.toContainText('Who is in?');

	await bob.page.getByRole('button', { name: 'Chat details' }).tap();
	await details.getByRole('button', { name: 'Leave chat' }).tap();
	const leave = bob.page.getByRole('alertdialog', { name: 'Leave Friday crew?' });
	await leave.getByRole('button', { name: 'Confirm' }).tap();
	await expect(bob.page.getByText('Friday crew')).toHaveCount(0);
});

test('friends are added to a chat or into a new one, and the chat says who comes and goes', async ({
	browser
}) => {
	test.slow();
	const [ann, bob, cat, dan] = await Promise.all([
		signedIn(browser, 'ann'),
		signedIn(browser, 'bob'),
		signedIn(browser, 'cat'),
		signedIn(browser, 'dan')
	]);
	await befriend(ann, bob);
	// `befriend` starts from an account with no friends yet.
	await befriend(cat, ann);
	await befriend(dan, ann);
	const { page } = ann;
	const events = (of: Page) => of.getByTestId('chat-event');
	const details = page.getByTestId('chat-details');
	const adding = page.getByRole('dialog', { name: 'Add friends' });
	const addFriends = async (friend: string) => {
		await page.getByRole('button', { name: 'Chat details' }).tap();
		await details.getByRole('button', { name: 'Add friends' }).tap();
		await adding.getByRole('checkbox', { name: `Add ${friend}` }).tap();
	};
	const join = async (of: Page, title: RegExp) => {
		await of.goto('/messages');
		await chatRow(of, title).first().tap();
		await of.getByTestId('chat-asked').getByRole('button', { name: 'Join' }).tap();
		await expect(of.getByTestId('chat-thread')).toBeVisible();
	};

	// A chat of two never opens to a third: adding someone starts another.
	await newChat(page, [bob.username]);
	await write(page, bob.username, 'Just between us');
	await addFriends(cat.username);
	await expect(adding).toContainText(`What you and ${bob.username} wrote stays between you two.`);
	await adding.getByRole('button', { name: 'Start new chat' }).tap();
	await expect(events(page)).toHaveText(
		new RegExp(`^You started this chat with .*${bob.username}`)
	);
	await expect(lines(page)).not.toContainText('Just between us');

	// It gets a name afterwards, which the chat says.
	await page.getByRole('button', { name: 'Chat details' }).tap();
	await expect(details.getByRole('button', { name: 'Report the chat’s name' })).toBeDisabled();
	await details.getByRole('button', { name: 'Change the chat’s name' }).tap();
	const naming = page.getByRole('dialog', { name: 'Chat name' });
	await naming.getByRole('textbox', { name: 'Chat name' }).fill('Friday crew');
	await naming.getByRole('button', { name: 'Confirm' }).tap();
	await expect(details.getByTestId('chat-name')).toContainText('Friday crew');
	await page.keyboard.press('Escape');
	await expect(details).toBeHidden();
	await expect(events(page).last()).toContainText('You named the chat Friday crew');

	// Joining and leaving show as they happen.
	await join(cat.page, /Friday crew/);
	await expect(events(page).last()).toContainText(`${cat.username} joined`);

	// To a chat with several, someone is added here or into a new one; neither is chosen for you.
	await addFriends(dan.username);
	await expect(adding.getByRole('button', { name: 'Add', exact: true })).toBeDisabled();
	await adding.getByText('Add to this chat').tap();
	await adding.getByRole('button', { name: 'Add', exact: true }).tap();
	await expect(adding).toBeHidden();
	await expect(events(page).last()).toContainText(`You asked ${dan.username} to join`);
	await expect(events(cat.page).last()).toContainText(
		`${ann.username} asked ${dan.username} to join`
	);
	await cat.page.getByRole('button', { name: 'Chat details' }).tap();
	await cat.page.getByTestId('chat-details').getByRole('button', { name: 'Leave chat' }).tap();
	const leave = cat.page.getByRole('alertdialog', { name: 'Leave Friday crew?' });
	await leave.getByRole('button', { name: 'Confirm' }).tap();
	await expect(events(page).last()).toContainText(`${cat.username} left`);

	// The new chat asks those who are in this one too, and says which chat they share.
	await join(bob.page, /Friday crew/);
	await addFriends(cat.username);
	await adding.getByText('Start a new chat').tap();
	await adding.getByRole('button', { name: 'Start new chat' }).tap();
	await expect(events(page)).toHaveCount(1);
	await expect(events(page)).toContainText(bob.username);
	await bob.page.goto('/messages');
	await chatRow(bob.page, new RegExp(`Asked by ${ann.username}`))
		.first()
		.tap();
	await expect(bob.page.getByTestId('chat-asked')).toContainText("You're both in Friday crew.");
});

test("a group's owner joins its chat and turns it off", async ({ browser }) => {
	const ann = await signedIn(browser, 'ann');
	const made = await ann.page.request.post('/api/friends/groups/create', {
		headers: { Origin: new URL(ann.page.url()).origin },
		data: { name: 'Board Game Cafe' }
	});
	expect(made.ok()).toBe(true);
	await ann.page.goto('/messages');
	await chatRow(ann.page, /Board Game Cafe/)
		.first()
		.tap();
	const asked = ann.page.getByTestId('chat-asked');
	await expect(asked).toContainText('Join this chat?');
	await asked.getByRole('button', { name: 'Join' }).tap();
	await write(ann.page, 'Board Game Cafe', 'Tables at six');
	await ann.page.getByRole('button', { name: 'Chat details' }).tap();
	const details = ann.page.getByRole('dialog', { name: 'Board Game Cafe' });
	await details.getByText('Members can chat here').tap();
	await ann.page.keyboard.press('Escape');
	await expect(details).toBeHidden();
	await expect(ann.page.getByRole('textbox', { name: 'This chat is turned off' })).toBeDisabled();
});

test("a group's owner adds a channel, and a member mutes it", async ({ browser }) => {
	test.slow();
	const [ann, bob] = await Promise.all([signedIn(browser, 'ann'), signedIn(browser, 'bob')]);
	const post = async (page: Page, path: string, data: object) => {
		const headers = { Origin: new URL(page.url()).origin };
		const answer = await page.request.post(path, { headers, data });
		expect(answer.ok(), path).toBe(true);
		return answer;
	};
	const made = await post(ann.page, '/api/friends/groups/create', { name: 'Board Game Cafe' });
	const { code } = (await made.json()) as { code: string };
	const session = await (await bob.page.request.get('/api/auth/session')).json();
	const { id } = (session as { user: { id: string } }).user;
	await post(bob.page, '/api/friends/groups/join', { code });
	await post(ann.page, '/api/friends/groups/approve', { code, id });
	await bob.page.request.get('/api/friends/groups');

	const joinChat = async (page: Page) => {
		await page.goto('/messages');
		await chatRow(page, /Board Game Cafe/)
			.first()
			.tap();
		// The one yes covers every channel, and the question says so.
		await expect(page.getByTestId('chat-asked')).toContainText(
			'You’ll be in every channel, now and later.'
		);
		await page.getByTestId('chat-asked').getByRole('button', { name: 'Join' }).tap();
		await expect(page.getByTestId('chat-thread')).toBeVisible();
	};
	/** To the list, which a phone shows in place of the chat. */
	const toList = async (page: Page) => {
		const back = page.getByTestId('chat-back');
		if (await back.isVisible()) await back.tap();
	};
	const channelRow = (page: Page, name: string) =>
		page.getByTestId('chat-list-channel').filter({ hasText: name });
	await joinChat(ann.page);
	await joinChat(bob.page);

	// The owner adds a channel from the details, which open again with it in them.
	await ann.page.getByRole('button', { name: 'Chat details' }).tap();
	const details = (page: Page) => page.getByRole('dialog', { name: 'Board Game Cafe' });
	await expect(details(ann.page).getByRole('button', { name: 'Delete general' })).toBeDisabled();
	await details(ann.page).getByRole('button', { name: 'Add channel' }).tap();
	const naming = ann.page.getByRole('dialog', { name: 'Add channel' });
	await naming.getByRole('textbox', { name: 'Channel name' }).fill('sunday-games');
	await naming.getByRole('button', { name: 'Add', exact: true }).tap();
	await expect(details(ann.page).getByTestId('chat-channels')).toContainText('sunday-games');
	await ann.page.keyboard.press('Escape');
	await expect(details(ann.page)).toBeHidden();

	// It is a row under the group, and what is written in it is unread there.
	await toList(ann.page);
	await channelRow(ann.page, 'sunday-games').tap();
	await write(ann.page, '# sunday-games', 'Who is in for Sunday?');
	await toList(bob.page);
	await expect(channelRow(bob.page, 'sunday-games').getByTestId('chat-unread')).toHaveText('1');
	await expect(channelRow(bob.page, 'general').getByTestId('chat-unread')).toHaveCount(0);
	await channelRow(bob.page, 'sunday-games').tap();
	await expect(lines(bob.page)).toContainText('Who is in for Sunday?');

	// A member mutes it for themselves, and has no way to change it.
	await bob.page.getByRole('button', { name: 'Chat details' }).tap();
	await expect(details(bob.page).getByRole('button', { name: 'Add channel' })).toHaveCount(0);
	await details(bob.page).getByRole('button', { name: 'Mute sunday-games' }).tap();
	await expect(
		details(bob.page).getByRole('button', { name: 'Unmute sunday-games' })
	).toBeVisible();
	await bob.page.keyboard.press('Escape');
	await expect(details(bob.page)).toBeHidden();
	await toList(bob.page);
	await expect(
		channelRow(bob.page, 'sunday-games').getByRole('img', { name: 'Muted' })
	).toBeVisible();

	// Someone who joined before the chat had channels is told once that their yes covers them.
	await bob.page.route('**/api/messages', async (route) => {
		const answer = await route.fetch();
		const { chats } = (await answer.json()) as { chats: object[] };
		await route.fulfill({ json: { chats: chats.map((c) => ({ ...c, tellOfChannels: true })) } });
	});
	await bob.page.goto('/messages');
	const notice = bob.page.getByRole('dialog', { name: 'Board Game Cafe now has channels' });
	// Beside the list the first chat is open already, so the notice is up; a phone opens the chat.
	await expect(async () => {
		if (!(await notice.isVisible())) await channelRow(bob.page, 'general').tap({ timeout: 1000 });
		await expect(notice).toBeVisible({ timeout: 2000 });
	}).toPass();
	const known = bob.page.waitForResponse('**/api/messages/know-channels');
	await bob.page.unroute('**/api/messages');
	await notice.getByRole('button', { name: 'Got it' }).tap();
	expect((await known).ok()).toBe(true);
	await expect(notice).toBeHidden();

	// Deleting it takes it, and whoever has it open, back to the group's first channel.
	await ann.page.getByRole('button', { name: 'Chat details' }).tap();
	await details(ann.page).getByRole('button', { name: 'Delete sunday-games' }).tap();
	const sure = ann.page.getByRole('alertdialog', { name: 'Delete sunday-games?' });
	await sure.getByRole('button', { name: 'Confirm' }).tap();
	await expect(details(ann.page).getByTestId('chat-channels')).not.toContainText('sunday-games');
	await ann.page.keyboard.press('Escape');
	await expect(details(ann.page)).toBeHidden();
	await expect(lines(ann.page)).not.toContainText('Who is in for Sunday?');
	await expect(bob.page.getByTestId('chat-list-channel')).toHaveCount(0);
});

test('a script, a Workshop item and a game invite go as cards that open', async ({ browser }) => {
	test.slow();
	const [ann, bob] = await Promise.all([signedIn(browser, 'ann'), signedIn(browser, 'bob')]);
	await befriend(ann, bob);
	const item = { id: 'abcdefghi1', kind: 'game', name: 'Fishbowl', author: 'someone', needs: [] };
	await ann.page.route('**/api/workshop/items', (route) =>
		route.fulfill({ json: { items: [item] } })
	);
	/** Picks from the + beside the field. */
	const attach = async (what: string) => {
		await ann.page.getByRole('button', { name: 'Send something else' }).tap();
		await ann.page.getByRole('menuitem', { name: what }).tap();
	};
	const card = (page: Page, name: string) =>
		page.getByTestId('chat-card').filter({ hasText: name });

	// Without a game there is nothing to invite to, and it says what to do.
	await newChat(ann.page, [bob.username]);
	await attach('Invite to your game');
	await expect(ann.page.getByText('Open Share in your game first')).toBeVisible();

	const { code } = await liveRoom(ann.page);
	const script = [{ id: '_meta', name: 'Friday night' }, 'washerwoman', 'imp'];
	await ann.page.goto(`/play#s=${await encodeSharedScript(script)}`);
	await expect(ann.page.getByText('Friday night').first()).toBeVisible();
	await ann.page.goto('/messages');
	await chatRow(ann.page, new RegExp(bob.username)).first().tap();
	await attach('A script');
	await ann.page.getByTestId('script-sheet').getByRole('button', { name: 'Friday night' }).tap();
	await expect(card(ann.page, 'Friday night')).toBeVisible();
	await attach('A Workshop item');
	await ann.page.getByTestId('pick-workshop').getByRole('button', { name: 'Fishbowl' }).tap();
	await expect(card(ann.page, 'Fishbowl')).toBeVisible();
	await attach('Invite to your game');
	// Your own invite is there, with nowhere to take you.
	const invite = card(ann.page, 'Trouble Brewing');
	await expect(invite.getByRole('button', { name: 'Join' })).toBeDisabled();

	const openChat = async () => {
		await bob.page.goto('/messages');
		await chatRow(bob.page, new RegExp(ann.username)).first().tap();
	};
	await openChat();
	await card(bob.page, 'Friday night').getByRole('button', { name: 'Open' }).tap();
	await expect(bob.page).toHaveURL(/\/scripts/);
	await expect(bob.page.getByText('Friday night').first()).toBeVisible();
	await openChat();
	await card(bob.page, 'Fishbowl').getByRole('button', { name: 'Open' }).tap();
	await expect(bob.page).toHaveURL(new RegExp(`/workshop/${item.id}$`));
	await openChat();
	await card(bob.page, 'Trouble Brewing').getByRole('button', { name: 'Join' }).tap();
	await expect(bob.page).toHaveURL(new RegExp(`/join#${code}$`));
});

test('an admin deletes a reported message without opening the chat', async ({ browser }, info) => {
	test.slow();
	const [ann, bob] = await Promise.all([signedIn(browser, 'ann'), signedIn(browser, 'bob')]);
	await befriend(ann, bob);
	await newChat(ann.page, [bob.username]);
	const vile = `Something vile ${Date.now()}`;
	await write(ann.page, bob.username, vile);

	await bob.page.goto('/messages');
	await chatRow(bob.page, new RegExp(ann.username)).first().tap();
	await lineAction(bob.page, vile, 'Report');
	const form = bob.page.getByRole('dialog', { name: 'Report' });
	const title = `Vile ${Date.now()}`;
	await form.getByRole('textbox', { name: 'Title' }).fill(title);
	await form.getByRole('combobox', { name: 'What is wrong' }).tap();
	await bob.page.getByRole('option', { name: 'Harassment, threats or hate' }).tap();
	await form.getByRole('button', { name: 'Confirm' }).tap();
	await expect(form.getByTestId('report-sent')).toBeVisible();

	const context = await browser.newContext(info.project.use);
	const page = await context.newPage();
	await page.goto('/account');
	await signIn(page, listedAdmin(info, 2));
	await page.goto('/reports');
	await page.getByTestId('reports').getByRole('button', { name: title }).tap();
	const report = page.getByRole('dialog', { name: new RegExp(title) });
	// Who wrote it, with their account a tap away.
	await expect(report.getByTestId('report-about')).toContainText(ann.username);
	await expect(report.getByTestId('report-about').getByRole('link')).toHaveText('Account');
	const about = report.getByTestId('report-message');
	await expect(about).toContainText(vile);
	await report
		.getByTestId('report-actions')
		.getByRole('button', { name: 'Delete what they wrote' })
		.tap();
	await sayWhy(page, 'Delete what they wrote?', 'Delete');
	await expect(about).toContainText(`Deleted: ${vile}`);
	await expect(bob.page.getByTestId('chat-lines')).not.toContainText(vile);
	await context.close();
});
