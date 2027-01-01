import {
	expect,
	test,
	type Browser,
	type Locator,
	type Page,
	type TestInfo
} from '@playwright/test';
import { joinCall, toRoomCall, withCallService } from './call-service.ts';
import { demoRoom } from './demo-room.ts';
import { closePane, openPane, settingsWindow } from './players.ts';
import { chromiumPath } from '../scripts/lib/chromium-path.ts';

/**
 * The waiting room (Trevor, 2026-12-23: "Create waiting room, so storytellers can decide if they
 * want to let ppl in. Also let storytellers enter this waiting room before hand, and create a
 * waiting room chat?"; he picked "A: A place you go into"). What each device may be sent, and the
 * call's voice, are tested on the room server (worker/room-waiting.test.ts).
 */
const permissions = ['microphone', 'camera'];
// The whole browser, as its small headless build has no microphone to open.
test.use({
	channel: 'chromium',
	permissions,
	launchOptions: { executablePath: chromiumPath(), args: ['--use-fake-device-for-media-stream'] }
});

const NAME_KEY = 'grim-games-room-name';

async function named(page: Page, name: string): Promise<Page> {
	await page.addInitScript(
		([key, value]) => localStorage.setItem(key, JSON.stringify(value)),
		[NAME_KEY, name]
	);
	return page;
}

/** The Waiting room switch, by its label, as a finger finds it. */
const flip = (on: Page | Locator) => on.getByText('Waiting room', { exact: true }).first().tap();

/** Someone new comes with the room's code, and waits. */
async function arrives(
	browser: Browser,
	testInfo: TestInfo,
	code: string,
	name: string,
	prepare?: (phone: Page) => Promise<unknown>
): Promise<Page> {
	const context = await browser.newContext({ ...testInfo.project.use, permissions });
	const phone = await named(await context.newPage(), name);
	await prepare?.(phone);
	await phone.goto(`/join/${code}`);
	await expect(phone).toHaveURL(new RegExp(`/room#${code}$`));
	await expect(phone.getByRole('heading', { name: 'Waiting room' })).toBeVisible();
	return phone;
}

/** This device's Room with its waiting room on, and its code. */
async function openWaitingRoom(page: Page, inCall = false): Promise<string> {
	await named(page, 'Ann');
	await page.goto('/room');
	const code = page.getByTestId('room-code').first();
	await expect(code).toHaveText(/^\s*\d{3} \d{3}\s*$/);
	await expect(page.getByTestId('room-status')).toHaveText('1 person');
	if (inCall) {
		await toRoomCall(page);
		await page.getByTestId('call-switch').getByText('Voice', { exact: true }).tap();
		await joinCall(page);
		await page
			.getByRole('tab', { name: /^(Table|Room)$/ })
			.first()
			.tap();
	}
	await expect(page.getByRole('checkbox', { name: 'Waiting room' })).toBeEnabled();
	await flip(page);
	await expect(page.getByRole('checkbox', { name: 'Waiting room' })).toBeChecked();
	return (await code.textContent())!.replace(/\s/g, '');
}

/** A view of the pane: a tab of its own beside the table, under Players on a phone. */
async function openView(
	page: Page,
	screen: string,
	name: 'Players' | 'Chat' | 'Call'
): Promise<void> {
	const pane = page.getByTestId(screen);
	const tab = (of: string) => pane.getByRole('tab', { name: new RegExp(`^${of}`) }).first();
	if (!(await tab('Chat').count())) await tab('Players').tap();
	await tab(name).tap();
}

/** The waiting room's chat, one of the list of chats. */
const waitingChat = (on: Page | Locator) => on.locator('nav [data-chat="waiting"]');

async function say(page: Page, screen: string, words: string): Promise<void> {
	const chat = page.getByTestId(screen).getByTestId('chat-panel');
	const field = chat.getByRole('textbox');
	await field.fill(words);
	await field.press('Enter');
	await expect(chat).toContainText(words);
}

test('people wait until the Storyteller, who can go in and chat with them, lets them in', async ({
	page,
	browser
}, testInfo) => {
	test.setTimeout(120_000);
	const code = await openWaitingRoom(page);
	const bob = await arrives(browser, testInfo, code, 'Bob');
	const cat = await arrives(browser, testInfo, code, 'Cat');
	await expect(page.getByTestId('room-status')).toHaveText('1 person, 2 waiting');
	for (const phone of [bob, cat]) {
		await expect(phone.getByTestId('waiting-status')).toHaveText('2 people waiting');
		await expect(phone.getByText('Waiting for Ann to let you in')).toBeVisible();
	}

	// They write to each other and to the Storyteller, who reads it from the Room.
	await openView(bob, 'waiting', 'Chat');
	await waitingChat(bob).tap();
	await say(bob, 'waiting', 'Is this the beginners game?');
	await openView(page, 'room', 'Chat');
	// The waiting room's chat is one of the Room's.
	await expect(waitingChat(page).getByTestId('chat-unread')).toHaveText('1');
	await waitingChat(page).tap();
	await expect(page.getByTestId('chat-panel')).toContainText('Is this the beginners game?');
	// Who types there shows to the others in it.
	await openView(cat, 'waiting', 'Chat');
	await waitingChat(cat).tap();
	// Nothing said there is written down.
	await expect(cat.getByRole('tab', { name: 'Transcript' })).toHaveCount(0);
	const field = bob.getByTestId('chat-panel').getByRole('textbox');
	// Told at most once a second, and Bob typed only just now.
	await expect(async () => {
		await field.fill('');
		await field.fill('I hope');
		await expect(cat.getByTestId('chat-typing')).toBeVisible({ timeout: 1000 });
	}).toPass();
	for (const other of [cat, page])
		await expect(other.getByTestId('chat-typing')).toContainText('Bob');
	await field.fill('');
	for (const other of [cat, page]) await expect(other.getByTestId('chat-typing')).toHaveCount(0);

	// Into the waiting room, and an answer there.
	await openView(page, 'room', 'Players');
	const rows = page.getByTestId('waiting-section').getByTestId('waiting-person');
	await expect(rows).toHaveCount(2);
	await page.getByTestId('waiting-enter').tap();
	await expect(page.getByTestId('waiting-room-status')).toHaveText('2 people waiting');
	// Nothing of the Room shows through it.
	await expect(page.getByTestId('waiting-cover')).not.toHaveCSS(
		'background-color',
		'rgba(0, 0, 0, 0)'
	);
	for (const [i, name] of ['Ann', 'Bob', 'Cat'].entries())
		await expect(page.getByTestId('waiting-room').getByTestId(`table-seat-${i}`)).toContainText(
			name
		);
	await expect(bob.getByTestId('waiting').getByText('The Storyteller is here')).toBeVisible();
	await openView(page, 'waiting-room', 'Chat');
	const inside = page.getByTestId('waiting-room');
	await waitingChat(inside).tap();
	await say(page, 'waiting-room', 'It is, welcome');
	await expect(bob.getByTestId('chat-panel')).toContainText('It is, welcome');

	// Let in from in there; the others go on waiting.
	await inside
		.getByRole('tab', { name: /^(Table|Waiting)$/ })
		.first()
		.tap();
	await inside
		.getByTestId('waiting-person')
		.filter({ hasText: 'Bob' })
		.getByRole('button', { name: 'Let in' })
		.tap();
	await expect(bob.getByTestId('room-status')).toHaveText('2 people');
	await expect(cat.getByTestId('waiting-status')).toHaveText('1 person waiting');
	await page.getByTestId('waiting-back').tap();
	await expect(page.getByTestId('waiting-room')).toHaveCount(0);
	await expect(page.getByTestId('room-status')).toHaveText('2 people, 1 waiting');
	await expect(cat.getByText('Waiting for Ann to let you in')).toBeVisible();

	// Off lets in whoever is left.
	await page
		.getByRole('tab', { name: /^(Table|Room)$/ })
		.first()
		.tap();
	await flip(page);
	for (const device of [page, bob, cat])
		await expect(device.getByTestId('room-status')).toHaveText('3 people');
	// Someone who was in comes back in.
	await bob.reload();
	await expect(bob.getByTestId('room-status')).toHaveText('3 people');
});

test('someone turned away may ask again, and someone blocked may not', async ({
	page,
	browser
}, testInfo) => {
	test.setTimeout(90_000);
	const code = await openWaitingRoom(page);
	const bob = await arrives(browser, testInfo, code, 'Bob');
	await openView(page, 'room', 'Players');
	await page.getByRole('button', { name: 'More for Bob' }).tap();
	await page.getByRole('menuitem', { name: 'Turn away' }).tap();
	await expect(page.getByTestId('waiting-person')).toHaveCount(0);
	await expect(bob.getByRole('alert')).toHaveText('The Storyteller didn’t let you in.');
	await bob.getByRole('button', { name: 'Ask again' }).tap();
	await expect(bob.getByRole('heading', { name: 'Waiting room' })).toBeVisible();

	await page.getByRole('button', { name: 'More for Bob' }).tap();
	await page.getByRole('menuitem', { name: 'Block' }).tap();
	await page
		.getByRole('alertdialog', { name: 'Block this player from the room?' })
		.getByRole('button', { name: 'Confirm' })
		.tap();
	await expect(bob.getByRole('alert')).toHaveText('The Storyteller removed you from this game.');
	await expect(bob.getByRole('button', { name: 'Ask again' })).toHaveCount(0);
});

test('during a game people wait too, and the Storyteller sees to them from its Players', async ({
	page,
	browser
}, testInfo) => {
	test.setTimeout(120_000);
	const code = await demoRoom(page);
	await flip(await settingsWindow(page, 'Who can come in'));
	await closePane(page);

	const bob = await arrives(browser, testInfo, code, 'Bob');
	await expect(bob.getByTestId('waiting-game')).toHaveText('First Round');
	const players = await openPane(page, 'Players');
	await expect(players.getByTestId('waiting-person')).toHaveText(/Bob/);
	await players.getByTestId('waiting-enter').tap();
	const inside = page.getByTestId('waiting-room');
	await expect(inside.getByText('The game can’t hear you here')).toBeVisible();
	await inside.getByTestId('waiting-back').tap();
	await expect(inside).toHaveCount(0);
	await players.getByRole('button', { name: 'Let everyone in' }).tap();
	await expect(bob).toHaveURL(new RegExp(`/join/${code}$`));
	await expect(players.getByTestId('waiting-person')).toHaveCount(0);
});

test(
	'voices are on in the waiting room only while the Storyteller is there, who is heard in one place',
	{ tag: '@data-check' },
	async ({ page, browser }, testInfo) => {
		test.setTimeout(90_000);
		const sent = await withCallService(page);
		const code = await openWaitingRoom(page, true);
		// The waiting room's own call may ask to be ready after it, so not only the last one counts.
		await expect.poll(() => sent).toContain('room voice-join');
		const bob = await arrives(browser, testInfo, code, 'Bob', withCallService);
		const mic = bob.getByTestId('call-mic').first();
		await expect(mic).toBeVisible();
		await expect(mic).toBeDisabled();
		// What is on there is nobody's to set.
		await openView(bob, 'waiting', 'Call');
		await expect(bob.getByTestId('call-view')).toBeVisible();
		await expect(bob.getByText('Room Settings')).toHaveCount(0);

		await openView(page, 'room', 'Players');
		sent.length = 0;
		await page.getByTestId('waiting-enter').tap();
		await joinCall(bob);
		await expect(mic).toBeEnabled();
		await expect(page.getByTestId('waiting-room').getByTestId('call-mic').first()).toBeEnabled();
		// The stand-in call service never connects, so a call keeps asking to join: once is enough here.
		const moves = () =>
			sent
				.filter((type) => /voice-(join|leave)$/.test(type))
				.filter((type, i, all) => type !== all[i - 1]);
		await expect.poll(moves).toEqual(['room voice-leave', 'waiting voice-join']);

		await page.getByTestId('waiting-back').tap();
		await expect(mic).toBeDisabled();
		await expect
			.poll(moves)
			.toEqual([
				'room voice-leave',
				'waiting voice-join',
				'waiting voice-leave',
				'room voice-join'
			]);
	}
);
