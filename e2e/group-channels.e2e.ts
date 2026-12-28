import { expect, test, type Page } from '@playwright/test';
import { signedIn } from './friends.ts';
import { groupPlace, openPlace, toPlaces } from './group-page.ts';
import { menuAt } from './shell.ts';

// A group's channels under its headings, on the group's own screen (Trevor, 2026-12-27: "allow
// organizing those into groups"; he picked the group's own screen over rows in Messages). Who may
// do what is in worker/messages/messages.test.ts; these are the screens.

const lines = (page: Page) => page.getByTestId('chat-lines');

async function write(page: Page, to: string, text: string) {
	await page.getByRole('textbox', { name: `Message ${to}` }).fill(text);
	await page.getByRole('button', { name: 'Send', exact: true }).tap();
	await expect(lines(page)).toContainText(text);
}

async function post(page: Page, path: string, data: object) {
	const headers = { Origin: new URL(page.url()).origin };
	const answer = await page.request.post(path, { headers, data });
	expect(answer.ok(), path).toBe(true);
	return answer;
}

async function newGroup(page: Page): Promise<string> {
	const made = await post(page, '/api/friends/groups/create', { name: 'Board Game Cafe' });
	return ((await made.json()) as { code: string }).code;
}

test("a group's owner joins its chat and turns it off", async ({ browser }) => {
	const ann = await signedIn(browser, 'ann');
	await ann.page.goto(`/groups/${await newGroup(ann.page)}`);
	await openPlace(ann.page, 'general');
	const asked = ann.page.getByTestId('chat-asked');
	await expect(asked).toContainText('Join this chat?');
	await asked.getByRole('button', { name: 'Join' }).tap();
	await write(ann.page, '# general', 'Tables at six');
	await ann.page.getByRole('button', { name: 'Chat details' }).tap();
	const details = ann.page.getByRole('dialog', { name: 'Board Game Cafe' });
	await details.getByText('Members can chat here').tap();
	await ann.page.keyboard.press('Escape');
	await expect(details).toBeHidden();
	await expect(ann.page.getByRole('textbox', { name: 'This chat is turned off' })).toBeDisabled();
	// Messages keeps to people's chats.
	await ann.page.goto('/messages');
	await expect(ann.page.getByTestId('messages')).toContainText('No chats');
});

test("a group's owner sorts channels under headings, and a member folds and mutes", async ({
	browser
}) => {
	test.slow();
	const [ann, bob] = await Promise.all([signedIn(browser, 'ann'), signedIn(browser, 'bob')]);
	const code = await newGroup(ann.page);
	const session = await (await bob.page.request.get('/api/auth/session')).json();
	const { id } = (session as { user: { id: string } }).user;
	await post(bob.page, '/api/friends/groups/join', { code });
	await post(ann.page, '/api/friends/groups/approve', { code, id });
	await bob.page.request.get('/api/friends/groups');

	const joinChat = async (page: Page, row: string) => {
		await page.goto(`/groups/${code}`);
		await openPlace(page, row);
		// The one yes covers every channel, and the question says so.
		await expect(page.getByTestId('chat-asked')).toContainText(
			'You’ll be in every channel, now and later.'
		);
		await page.getByTestId('chat-asked').getByRole('button', { name: 'Join' }).tap();
		await expect(page.getByTestId('chat-thread')).toBeVisible();
	};
	await joinChat(ann.page, 'general');
	// A member sees which channels there are only once in the chat.
	await joinChat(bob.page, 'Group chat');

	// The owner adds a channel and a heading, each back to the list with it there.
	await toPlaces(ann.page);
	await ann.page.getByRole('button', { name: 'Arrange channels' }).tap();
	const arrange = ann.page.getByRole('dialog', { name: 'Arrange channels' });
	const add = async (what: string, field: string, name: string) => {
		await arrange.getByRole('button', { name: what }).tap();
		const naming = ann.page.getByRole('dialog', { name: what });
		await naming.getByRole('textbox', { name: field }).fill(name);
		await naming.getByRole('button', { name: 'Add', exact: true }).tap();
		await expect(arrange.getByTestId('arrange-channels')).toContainText(name);
	};
	await add('Add channel', 'Channel name', 'sunday-games');
	await add('Add heading', 'Heading', 'Game nights');
	const rows = arrange.getByRole('listitem');
	await expect(rows).toHaveText([/general/, /sunday-games/, /Game nights/]);
	await arrange.getByRole('button', { name: 'Move sunday-games down' }).tap();
	await expect(rows).toHaveText([/general/, /Game nights/, /sunday-games/]);
	await expect(arrange.getByRole('button', { name: 'Move sunday-games down' })).toBeDisabled();
	// The first channel is the group's chat itself.
	await arrange.getByRole('button', { name: 'Actions for general' }).tap();
	await expect(ann.page.getByRole('menuitem', { name: 'Delete general' })).toBeDisabled();
	await ann.page.keyboard.press('Escape');
	await arrange.getByRole('button', { name: 'Close' }).or(arrange).first().press('Escape');
	await expect(arrange).toBeHidden();

	// Bob sees it as it happens. What is written there is unread there and in his menu, also
	// under a folded heading.
	await toPlaces(bob.page);
	const heading = bob.page.getByRole('button', { name: 'Game nights' });
	await expect(heading).toHaveAttribute('aria-expanded', 'true');
	await heading.tap();
	await expect(groupPlace(bob.page, 'sunday-games')).toHaveCount(0);
	await openPlace(ann.page, 'sunday-games');
	await write(ann.page, '# sunday-games', 'Who is in for Sunday?');
	await expect(groupPlace(bob.page, 'sunday-games').getByTestId('chat-unread')).toHaveText('1');
	await expect(groupPlace(bob.page, 'general').getByTestId('chat-unread')).toHaveCount(0);
	await expect((await menuAt(bob.page, 'Social')).getByTestId('groups-count')).toHaveText('1');
	await bob.page.keyboard.press('Escape');
	await groupPlace(bob.page, 'sunday-games').tap();
	await expect(lines(bob.page)).toContainText('Who is in for Sunday?');

	// A member mutes it for themselves, may report its name and its heading's, and arranges nothing.
	await bob.page.getByRole('button', { name: 'Chat details' }).tap();
	const details = bob.page.getByRole('dialog', { name: 'Board Game Cafe' });
	await expect(
		details.getByRole('button', { name: 'Report the heading Game nights' })
	).toBeVisible();
	await details.getByText('Mute sunday-games').tap();
	await expect(details.getByRole('checkbox', { name: 'Mute sunday-games' })).toBeChecked();
	await bob.page.keyboard.press('Escape');
	await expect(details).toBeHidden();
	await toPlaces(bob.page);
	await expect(bob.page.getByRole('button', { name: 'Arrange channels' })).toHaveCount(0);
	// Folding is kept on the device.
	await bob.page.reload();
	await expect(heading).toHaveAttribute('aria-expanded', 'false');
	await heading.tap();
	await expect(
		groupPlace(bob.page, 'sunday-games').getByRole('img', { name: 'Muted' })
	).toBeVisible();

	// A notification opens the group at the channel it was about.
	await bob.page.goto(`/groups/${code}#g-${code}.1`);
	await expect(lines(bob.page)).toContainText('Who is in for Sunday?');
	await expect(bob.page).toHaveURL(new RegExp(`/groups/${code}$`));

	// Deleting the channel takes whoever has it open back to the first; a heading's channels stay.
	await toPlaces(ann.page);
	await ann.page.getByRole('button', { name: 'Arrange channels' }).tap();
	const remove = async (name: string) => {
		await arrange.getByRole('button', { name: `Actions for ${name}` }).tap();
		await ann.page.getByRole('menuitem', { name: `Delete ${name}` }).tap();
		const sure = ann.page.getByRole('alertdialog', { name: `Delete ${name}?` });
		await sure.getByRole('button', { name: 'Confirm' }).tap();
		await expect(arrange.getByTestId('arrange-channels')).not.toContainText(name);
	};
	await remove('Game nights');
	await expect(rows).toHaveText([/general/, /sunday-games/]);
	await remove('sunday-games');
	await expect(bob.page.getByTestId('chat-thread')).toHaveAttribute('data-chat', `g-${code}`);
	await expect(lines(bob.page)).not.toContainText('Who is in for Sunday?');
});

test('a message is answered in a thread, beside its channel where there is room', async ({
	browser
}) => {
	test.slow();
	const [ann, bob] = await Promise.all([signedIn(browser, 'ann'), signedIn(browser, 'bob')]);
	const code = await newGroup(ann.page);
	const session = await (await bob.page.request.get('/api/auth/session')).json();
	const { id } = (session as { user: { id: string } }).user;
	await post(bob.page, '/api/friends/groups/join', { code });
	await post(ann.page, '/api/friends/groups/approve', { code, id });
	await bob.page.request.get('/api/friends/groups');
	for (const { page } of [ann, bob]) {
		await post(page, '/api/messages/answer', { chat: `g-${code}`, join: true });
		await page.goto(`/groups/${code}`);
		await openPlace(page, 'general');
	}
	await write(ann.page, '# general', 'Is last call clear enough?');
	const chat = (page: Page, at: string) =>
		page.locator(`[data-testid="chat-thread"][data-chat="${at}"]`);
	const line = (page: Page, at: string, text: string) =>
		chat(page, at).getByTestId('chat-line').filter({ hasText: text });
	const channel = `g-${code}`;

	// From the message's own menu, or the sheet a phone has for it.
	const asked = line(bob.page, channel, 'Is last call clear enough?');
	const root = await asked.getAttribute('data-line');
	const thread = `${channel}.t${root}`;
	await asked.getByTestId('chat-line-text').tap();
	const sheet = bob.page.getByTestId('chat-line-actions');
	const more = asked.getByRole('button', { name: 'More' });
	await expect(sheet.or(more)).toBeVisible();
	if (await more.isVisible()) {
		await more.tap();
		await bob.page.getByRole('menuitem', { name: 'Reply in thread' }).tap();
	} else await sheet.getByRole('button', { name: 'Reply in thread' }).tap();
	const open = chat(bob.page, thread);
	await expect(open.getByTestId('chat-line')).toHaveCount(1);
	const box = open.getByRole('textbox', { name: 'Message Is last call clear enough?' });
	await box.fill('Not to me');
	await open.getByRole('button', { name: 'Send', exact: true }).tap();
	await expect(open.getByTestId('chat-line')).toHaveCount(2);

	// Ann sees how many there are on her message, and goes there.
	const replies = line(ann.page, channel, 'Is last call clear enough?').getByTestId('chat-replies');
	await expect(replies).toHaveText('1 reply');
	await expect(line(ann.page, channel, 'Not to me')).toHaveCount(0);
	await replies.tap();
	await expect(chat(ann.page, thread)).toContainText('Not to me');
	// What is done to the message there is done to the message in the channel.
	const beside = await chat(ann.page, channel).isVisible();
	await post(bob.page, '/api/messages/react', { chat: channel, line: root, emoji: '👍', on: true });
	await expect(
		line(ann.page, thread, 'Is last call clear enough?').getByTestId('chat-reaction')
	).toBeVisible();
	if (beside) await chat(ann.page, thread).getByRole('button', { name: 'Close' }).tap();
	else await ann.page.getByTestId('chat-back').tap();
	await expect(chat(ann.page, thread)).toHaveCount(0);
	await expect(chat(ann.page, channel)).toBeVisible();

	// It is listed under its channel, with what is unread, for everyone.
	await open.getByRole('textbox').fill('Maybe one more round?');
	await open.getByRole('button', { name: 'Send', exact: true }).tap();
	await expect(replies).toHaveText('2 replies');
	await toPlaces(ann.page);
	const row = groupPlace(ann.page, 'Is last call clear enough?');
	await expect(row.getByTestId('chat-unread')).toHaveText('1');
	await row.tap();
	await expect(chat(ann.page, thread)).toContainText('Maybe one more round?');
	await ann.page.reload();
	await toPlaces(ann.page);
	await expect(row).toBeVisible();
	await expect(row.getByTestId('chat-unread')).toHaveCount(0);

	// A notification opens it, and it stays once its message is deleted.
	await ann.page.goto(`/groups/${code}#${thread}`);
	await expect(chat(ann.page, thread)).toContainText('Not to me');
	await post(ann.page, '/api/messages/delete', { chat: channel, line: root });
	await expect(chat(ann.page, thread).getByTestId('chat-line')).toHaveCount(2);
	await expect(chat(ann.page, thread)).toHaveAttribute('aria-label', 'Thread');
});

test('someone from before channels is told once that their yes covers them', async ({
	browser
}) => {
	const ann = await signedIn(browser, 'ann');
	const code = await newGroup(ann.page);
	await post(ann.page, '/api/messages/answer', { chat: `g-${code}`, join: true });
	await ann.page.route('**/api/messages', async (route) => {
		const answer = await route.fetch();
		const { chats } = (await answer.json()) as { chats: object[] };
		await route.fulfill({ json: { chats: chats.map((c) => ({ ...c, tellOfChannels: true })) } });
	});
	await ann.page.goto(`/groups/${code}`);
	await openPlace(ann.page, 'general');
	const notice = ann.page.getByRole('dialog', { name: 'Board Game Cafe now has channels' });
	const known = ann.page.waitForResponse('**/api/messages/know-channels');
	await ann.page.unroute('**/api/messages');
	await notice.getByRole('button', { name: 'Got it' }).tap();
	expect((await known).ok()).toBe(true);
	await expect(notice).toBeHidden();
});
