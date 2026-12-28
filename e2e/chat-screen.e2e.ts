import { expect, test, type Browser, type Page, type TestInfo } from '@playwright/test';
import { chooseScript, toBoard } from './new-game.ts';
import { openProfile, setPlayerName, sitInSeat } from './player-name.ts';
import { closePane, openPane } from './players.ts';
import { toChatList } from './storyteller-chat.ts';
import { openTab, playerFrame } from './tabs.ts';
import { escapeFrom } from './overlays.ts';

// Chat in online play (Trevor, 2026-12-17: "chats are separate, not one long chain"): the list
// beside the open chat where there is room, one at a time with a Back arrow where there isn't
// (Trevor, 2026-12-23). Replies,
// reactions, edits with their history and @mentions ("allow @ mentioning people in chat";
// "clicking a replied to message to go to the original"). The room passes chat on with no SFU,
// which CI has none of.

async function hostRoom(page: Page): Promise<string> {
	await page.goto('/new-game');
	await chooseScript(page, 'First Round');
	await page.getByRole('button', { name: 'Create game' }).tap();
	await toBoard(page);
	const board = new URL(page.url()).pathname;
	await page.goto(`${board}/room`);
	await expect(page.getByRole('status').filter({ hasText: 'Connected' })).toBeVisible();
	const code = (await page.getByTestId('share-code').textContent())!.replace(/\s/g, '');
	await page.goto(board);
	return code;
}

/** A phone that joins as `name` and sits in seat `seat` (from 1): only seated players chat. */
async function joinSeated(
	browser: Browser,
	testInfo: TestInfo,
	code: string,
	name: string,
	seat: number
): Promise<Page> {
	const context = await browser.newContext({ ...testInfo.project.use });
	const phone = await context.newPage();
	await phone.goto(`/join/${code}`);
	// The cog's place changes as the room's script turns the page into the game screen
	// (takeFirstSeat).
	await expect(playerFrame(phone).first()).toBeVisible();
	await openProfile(phone);
	await setPlayerName(phone, name);
	await phone.keyboard.press('Escape');
	await openTab(phone, 'Grim');
	await sitInSeat(phone, seat);
	await expect(phone.getByTestId('grim-seat').nth(seat - 1)).toHaveAttribute(
		'aria-label',
		new RegExp(`^Seat ${seat}: ${name}`)
	);
	return phone;
}

/** Every chat this device has, in the list. */
const chatsOf = (page: Page) => page.getByTestId('chat-list-item');

/** Opens one chat from the list (a phone goes back to the list first). */
async function openChat(page: Page, which: { id: string } | { name: string | RegExp }) {
	await toChatList(page.getByTestId('chat-panel'));
	const items = chatsOf(page);
	const item =
		'id' in which
			? items.and(page.locator(`[data-chat="${which.id}"]`))
			: typeof which.name === 'string'
				? items.filter({ hasText: which.name })
				: items.and(page.getByRole('button', { name: which.name }));
	await item.tap();
	return page.getByTestId('chat-thread');
}

/** One line in the open chat, by its words. */
function lineOf(page: Page, text: string | RegExp) {
	return page
		.getByTestId('chat-thread')
		.getByTestId('chat-line')
		.filter({ has: page.getByTestId('chat-line-text').filter({ hasText: text }) });
}

/** Opens a line's actions: a phone's sheet, or the line's own tools where there is room. */
async function lineActions(page: Page, text: string) {
	// The words, not the middle: a reply's quote there goes to the line it answers.
	await lineOf(page, text).getByTestId('chat-line-text').tap();
}

test('chats are separate; replies go to their line; reactions, edits and @mentions reach the chat', async ({
	page,
	browser
}, testInfo) => {
	test.setTimeout(150_000);
	const code = await hostRoom(page);
	const ann = await joinSeated(browser, testInfo, code, 'Ann', 1);
	const ben = await joinSeated(browser, testInfo, code, 'Ben', 2);
	const session = await openPane(page, 'Call');
	await session.getByTestId('call-switch').getByText('Chat', { exact: true }).tap();
	await expect(session.getByRole('checkbox', { name: 'Chat', exact: true })).toBeChecked();
	await closePane(page);
	for (const phone of [ann, ben]) {
		await openTab(phone, 'Chat');
		await expect(phone.getByTestId('chat-panel')).toBeVisible();
	}
	const wide = (await ann.getByTestId('chat-panel').getAttribute('class'))!.includes('wide');

	// Town and each neighbour are separate chats (the Storyteller's: storyteller-chat.e2e.ts).
	await expect(chatsOf(ann).and(ann.locator('[data-chat="room"]'))).toContainText('Town');
	await expect(chatsOf(ann).filter({ hasText: 'Ben' })).toBeVisible();
	// Ben is in the chat too before Ann writes: a line goes to who is there then.
	const annOnBens = chatsOf(ben).filter({ hasText: 'Ann' });
	await expect(annOnBens).toBeVisible();

	// An @ offers the people in that chat; picking one puts their name in.
	const town = await openChat(ann, { id: 'room' });
	const field = town.getByRole('textbox');
	await field.fill('Hello @Be');
	await ann.getByTestId('chat-mentions').getByRole('button', { name: '@Ben' }).tap();
	await expect(field).toHaveValue('Hello @Ben ');
	await field.pressSequentially('what did you get?');
	await town.getByRole('button', { name: 'Send', exact: true }).tap();
	await expect(lineOf(ann, 'what did you get?')).toBeVisible();

	// Ben sees that it mentions him.
	await openChat(ben, { id: 'room' });
	const asked = lineOf(ben, 'what did you get?');
	await expect(asked).toContainText('Mentions you');

	// A reply quotes the line it answers.
	await lineActions(ben, 'what did you get?');
	await ben.getByRole('button', { name: 'Reply', exact: true }).tap();
	await expect(ben.getByTestId('chat-composer-about')).toContainText('Replying to Ann');
	await ben.getByTestId('chat-thread').getByRole('textbox').fill('A 1');
	// Ann sees that he types, where his line then comes.
	await expect(ann.getByTestId('chat-typing')).toContainText('Ben is typing');
	await ben.getByTestId('chat-thread').getByRole('button', { name: 'Send', exact: true }).tap();
	const answer = lineOf(ann, 'A 1');
	await expect(answer).toBeVisible();
	await expect(ann.getByTestId('chat-typing')).toHaveCount(0);
	await expect(answer.getByTestId('chat-quote')).toContainText('what did you get?');
	// Tapping the quote goes to the line it answers.
	await answer.getByTestId('chat-quote').tap();
	await expect(lineOf(ann, 'what did you get?')).toHaveClass(/marked/);

	// A reaction reaches everyone in the chat; yours is marked.
	await lineActions(ann, 'A 1');
	if (wide) await answer.getByRole('button', { name: 'React', exact: true }).tap();
	await ann.getByRole('button', { name: 'React with 👍' }).tap();
	await expect(lineOf(ben, 'A 1').getByTestId('chat-reaction')).toHaveText('👍1');
	await expect(answer.getByTestId('chat-reaction')).toHaveAttribute('aria-pressed', 'true');

	// Either pins a line for everyone in the chat; Pinned messages goes to it (Trevor, 2026-12-22).
	await lineActions(ben, 'what did you get?');
	if (wide) {
		await asked.getByRole('button', { name: 'More' }).tap();
		await ben.getByRole('menuitem', { name: 'Pin', exact: true }).tap();
	} else {
		await ben.getByRole('button', { name: 'Pin', exact: true }).tap();
	}
	await expect(lineOf(ann, 'what did you get?').getByTestId('chat-pinned')).toBeVisible();
	await ann.getByTestId('chat-pins').tap();
	const pins = ann.getByRole('dialog', { name: 'Pinned messages' });
	await pins.getByText('what did you get?').tap();
	await expect(pins).toBeHidden();
	await expect(lineOf(ann, 'what did you get?')).toHaveClass(/marked/);

	// Ben changes his line; everyone sees Edited and every version.
	await lineActions(ben, 'A 1');
	if (wide) {
		await lineOf(ben, 'A 1').getByRole('button', { name: 'More' }).tap();
		await ben.getByRole('menuitem', { name: 'Edit', exact: true }).tap();
	} else {
		await ben.getByRole('button', { name: 'Edit', exact: true }).tap();
	}
	const benField = ben.getByTestId('chat-thread').getByRole('textbox');
	await expect(benField).toHaveValue('A 1');
	await benField.fill('A 2, sorry');
	await ben.getByTestId('chat-thread').getByRole('button', { name: 'Save', exact: true }).tap();
	const edited = lineOf(ann, 'A 2, sorry');
	await edited.getByTestId('chat-edited').tap();
	const history = ann.getByTestId('chat-history');
	await expect(history).toContainText('A 2, sorry');
	await expect(history).toContainText('A 1');
	await escapeFrom(history);

	// Someone else's line can be reported to the site's admins, with its words quoted (Trevor,
	// 2026-12-22); your own can't.
	await lineActions(ann, 'A 2, sorry');
	if (wide) {
		await edited.getByRole('button', { name: 'More' }).tap();
		await ann.getByRole('menuitem', { name: 'Report', exact: true }).tap();
	} else {
		await ann.getByRole('button', { name: 'Report', exact: true }).tap();
	}
	const form = ann.getByRole('dialog', { name: 'Report', exact: true });
	await expect(form.getByRole('textbox', { name: 'Title' })).toHaveValue('Chat message from Ben');
	await expect(form.getByRole('textbox', { name: 'Description' })).toHaveValue(
		'The message: A 2, sorry'
	);
	await form.getByRole('button', { name: 'Cancel' }).tap();
	await expect(form).toBeHidden();

	// A private message to a neighbour reaches them alone.
	const toBen = await openChat(ann, { name: /^Ben/ });
	await toBen.getByRole('textbox').fill('Psst, a question');
	await toBen.getByRole('button', { name: 'Send', exact: true }).tap();
	// It waits on her row, and a phone's Back arrow counts it.
	if (!wide) await ben.getByRole('button', { name: 'All chats, 1 unread' }).tap();
	await expect(annOnBens.getByTestId('chat-unread')).toHaveText('1');
	await openChat(ben, { name: /^Ann/ });
	if (wide) await expect(annOnBens).toHaveAttribute('aria-current', 'true');
	else await expect(ben.getByRole('button', { name: 'All chats', exact: true })).toBeVisible();
	await expect(annOnBens.getByTestId('chat-unread')).toHaveCount(0);
	await expect(lineOf(ben, 'Psst, a question')).toBeVisible();
	await openPane(page, 'Chat');
	await expect(page.getByTestId('chat-panel')).toBeVisible();
	await expect(page.getByText('Psst, a question')).toHaveCount(0);

	await ann.context().close();
	await ben.context().close();
});

test(
	'someone who closed the app gets the Town messages they missed',
	{ tag: '@data-check' },
	async ({ page, browser }, testInfo) => {
		// Trevor, 2026-12-24: "Messages sent in town don't arrive for everyone"; his pick "Yes, kept
		// until the game ends". Who gets which, and when they go: worker/room-town-chat.test.ts.
		test.setTimeout(90_000);
		const code = await hostRoom(page);
		const session = await openPane(page, 'Call');
		await session.getByTestId('call-switch').getByText('Chat', { exact: true }).tap();
		await closePane(page);
		const phone = await joinSeated(browser, testInfo, code, 'Ann', 1);
		await openTab(phone, 'Chat');
		await openChat(phone, { id: 'room' });
		const room = phone.url();
		await phone.goto('about:blank');

		await openPane(page, 'Chat');
		const town = await openChat(page, { id: 'room' });
		await town.getByRole('textbox').fill('Meet by the well');
		await town.getByRole('button', { name: 'Send', exact: true }).tap();
		await expect(lineOf(page, 'Meet by the well')).toBeVisible();

		await phone.goto(room);
		await openTab(phone, 'Chat');
		await openChat(phone, { id: 'room' });
		await expect(lineOf(phone, 'Meet by the well')).toHaveCount(1);
		await phone.context().close();
	}
);

test('someone you block in a game is covered, and pressing Show message reads it', async ({
	page,
	browser
}, testInfo) => {
	test.setTimeout(150_000);
	const code = await hostRoom(page);
	const ann = await joinSeated(browser, testInfo, code, 'Ann', 1);
	const ben = await joinSeated(browser, testInfo, code, 'Ben', 2);
	const session = await openPane(page, 'Call');
	await session.getByTestId('call-switch').getByText('Chat', { exact: true }).tap();
	await expect(session.getByRole('checkbox', { name: 'Chat', exact: true })).toBeChecked();
	for (const phone of [ann, ben]) {
		await openTab(phone, 'Chat');
		await expect(phone.getByTestId('chat-panel')).toBeVisible();
		await openChat(phone, { id: 'room' });
	}
	const wide = (await ann.getByTestId('chat-panel').getAttribute('class'))!.includes('wide');
	const says = async (text: string) => {
		await ben.getByTestId('chat-thread').getByRole('textbox').fill(text);
		await ben.getByTestId('chat-thread').getByRole('button', { name: 'Send', exact: true }).tap();
	};
	/** Chooses `name` among the first line's actions. */
	const choose = async (name: string) => {
		const first = ann.getByTestId('chat-line').first();
		await first.getByRole('button', { name: /^Message from Ben/ }).tap();
		if (wide) {
			await first.getByRole('button', { name: 'More' }).tap();
			await ann.getByRole('menuitem', { name, exact: true }).tap();
		} else await ann.getByRole('button', { name, exact: true }).tap();
	};
	await says('I am the Card Counter');
	await expect(lineOf(ann, 'I am the Card Counter')).toBeVisible();
	await choose('Block');
	const asked = ann.getByRole('alertdialog', { name: 'Block Ben?' });
	await asked.getByRole('button', { name: 'Confirm' }).tap();
	const covered = ann.getByTestId('chat-covered');
	await expect(covered).toHaveText('You blocked this person');
	await says('Trust me');
	await expect(covered).toHaveCount(2);
	await expect(ann.getByText('Trust me')).toHaveCount(0);

	// One message at a time, and covered again.
	const last = ann.getByTestId('chat-line').last();
	await last.getByRole('button', { name: 'Show message' }).tap();
	await expect(lineOf(ann, 'Trust me')).toBeVisible();
	await expect(covered).toHaveCount(1);
	await last.getByRole('button', { name: 'Hide message' }).tap();
	await expect(covered).toHaveCount(2);

	// It lasts on this device, and unblocking brings the words back.
	await ann.reload();
	await openTab(ann, 'Chat');
	await openChat(ann, { id: 'room' });
	await says('Still here');
	await expect(covered.first()).toBeVisible();
	await choose('Unblock');
	await expect(lineOf(ann, 'Still here')).toBeVisible();
	await expect(covered).toHaveCount(0);

	await ann.context().close();
	await ben.context().close();
});

test('a slur is stopped before it is sent, and the window says which word and where to read more', async ({
	page,
	browser
}, testInfo) => {
	const code = await hostRoom(page);
	const ann = await joinSeated(browser, testInfo, code, 'Ann', 1);
	const session = await openPane(page, 'Call');
	await session.getByTestId('call-switch').getByText('Chat', { exact: true }).tap();
	await expect(session.getByRole('checkbox', { name: 'Chat', exact: true })).toBeChecked();
	await openTab(ann, 'Chat');
	await openChat(ann, { id: 'room' });
	const thread = ann.getByTestId('chat-thread');
	const send = () => thread.getByRole('button', { name: 'Send', exact: true }).tap();
	await thread.getByRole('textbox').fill('Ben is a f4ggot');
	await send();
	const stopped = ann.getByRole('dialog', { name: "You can't send that" });
	await expect(stopped.getByTestId('stopped-word')).toContainText('“f4ggot”');

	const opened = ann.context().waitForEvent('page');
	await stopped.getByRole('link', { name: 'Words we stop' }).tap();
	const terms = await opened;
	await expect(terms.getByRole('heading', { name: 'Words we stop' })).toBeInViewport();
	await terms.close();

	// What it sends to an admin is there to read first.
	await stopped.getByRole('button', { name: 'This is a mistake' }).tap();
	const report = ann.getByTestId('report-form');
	await expect(report.getByRole('textbox', { name: 'Description' })).toHaveValue(
		'I wrote: Ben is a f4ggot'
	);
	await expect(report.getByRole('combobox', { name: 'Kind' })).toContainText(
		'Word stopped by mistake'
	);
	await escapeFrom(ann.getByRole('dialog', { name: 'Report' }));

	// Nothing went, and the words are still in the field to change.
	await expect(ann.getByTestId('chat-line')).toHaveCount(0);
	await expect(thread.getByRole('textbox')).toHaveValue('Ben is a f4ggot');
	await thread.getByRole('textbox').fill('Ben is a damn liar');
	await send();
	await expect(lineOf(ann, 'Ben is a damn liar')).toBeVisible();
	await ann.context().close();
});
