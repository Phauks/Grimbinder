import { expect, test, type Browser, type Page, type TestInfo } from '@playwright/test';
import { chooseScript, toBoard } from './new-game.ts';
import { openProfile, setPlayerName } from './player-name.ts';
import { openTab } from './tabs.ts';
import { escapeFrom } from './overlays.ts';

// Chat in online play (Trevor, 2026-12-17: "chats are separate, not one long chain"): the list
// beside the open chat where there is room, faces along its top where there isn't (Trevor,
// 2026-12-23). Replies,
// reactions, edits with their history and @mentions ("allow @ mentioning people in chat";
// "clicking a replied to message to go to the original"). The chat screen is the real one
// (src/lib/features/voice/chat/) on the call's test bench until the game screens mount it. The
// room passes chat on with no SFU, which CI has none of.

async function hostRoom(page: Page): Promise<string> {
	await page.goto('/new');
	await chooseScript(page, 'Trouble Brewing');
	await page.getByRole('button', { name: 'Create game' }).tap();
	await toBoard(page);
	const board = new URL(page.url()).pathname;
	await page.goto(`${board}/room`);
	await expect(page.getByRole('status').filter({ hasText: 'Connected' })).toBeVisible();
	return (await page.getByTestId('share-code').textContent())!.replace(/\s/g, '');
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
	await openProfile(phone);
	await setPlayerName(phone, name);
	await phone.keyboard.press('Escape');
	await openTab(phone, 'Grim');
	await phone
		.getByTestId('grim-seat')
		.nth(seat - 1)
		.tap();
	await phone
		.getByRole('alertdialog', { name: `Sit in Seat ${seat}?` })
		.getByRole('button', { name: 'Confirm' })
		.tap();
	await expect(phone.getByTestId('grim-seat').nth(seat - 1)).toHaveAttribute(
		'aria-label',
		new RegExp(`^Seat ${seat}: ${name}`)
	);
	return phone;
}

/** Opens the call's bench in this room: as the Storyteller on the device that hosts it. */
async function openCall(page: Page, code: string): Promise<void> {
	await page.goto('/spikes/voice');
	await page.getByRole('textbox', { name: 'Room code' }).fill(code);
	await page.getByRole('button', { name: 'Connect', exact: true }).tap();
	await expect(page.getByTestId('chat-panel')).toBeVisible();
	// The room has answered: anything tapped before the phone is connected is not sent.
	await expect(page.getByTestId('voice-status')).not.toContainText('connecting');
}

/** Every chat this device has: the list, or a phone's faces along the top. */
const chatsOf = (page: Page) =>
	page.locator('[data-testid="chat-list-item"], [data-testid="chat-strip-item"]');

/** Opens one chat, from the list or a phone's faces. */
async function openChat(page: Page, which: { id: string } | { name: string | RegExp }) {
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
	await openCall(page, code);
	await page.getByText('Voice and video on', { exact: true }).tap();
	await openCall(ann, code);
	await openCall(ben, code);
	const wide = (await ann.getByTestId('chat-panel').getAttribute('class'))!.includes('wide');

	// Town and each neighbour are separate chats (the Storyteller chat is the room's own, on the
	// game screens: storyteller-chat.e2e.ts).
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
	await ben.getByTestId('chat-thread').getByRole('button', { name: 'Send', exact: true }).tap();
	const answer = lineOf(ann, 'A 1');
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
	// It waits on her face or row, and a phone's arrow counts it and opens the whole list.
	await expect(annOnBens.getByTestId('chat-unread')).toHaveText('1');
	if (!wide) {
		await ben.getByRole('button', { name: 'All chats, 1 unread' }).tap();
		const list = ben.getByRole('dialog', { name: 'Chats' });
		await list.getByTestId('chat-list-item').filter({ hasText: 'Ann' }).tap();
		await expect(list).toBeHidden();
	} else await openChat(ben, { name: /^Ann/ });
	await expect(annOnBens).toHaveAttribute('aria-current', 'true');
	await expect(annOnBens.getByTestId('chat-unread')).toHaveCount(0);
	await expect(lineOf(ben, 'Psst, a question')).toBeVisible();
	await expect(page.getByText('Psst, a question')).toHaveCount(0);

	await ann.context().close();
	await ben.context().close();
});
