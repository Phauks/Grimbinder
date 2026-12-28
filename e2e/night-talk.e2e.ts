import { expect, test, type Browser, type Page, type TestInfo } from '@playwright/test';
import { firstNight, seat } from './first-night.ts';
import { checklistRow, nightChecklist, nightStep } from './night-step.ts';
import { chooseScript, toBoard } from './new-game.ts';
import { openProfile, setPlayerName, sitInSeat } from './player-name.ts';
import { closePane, openPane, paneIsSheet } from './players.ts';
import { openChat, phoneChat, words } from './storyteller-chat.ts';
import { openTab } from './tabs.ts';

// Message and Private talk in a night step (Trevor, 2026-12-22, "A: Checklist first": "Each step
// gets Message and Private talk"). The room keeps who the Storyteller talks with, with no SFU,
// which CI has none of; who hears whom is unit tested (core/sync/room-voice.test.ts).

/** The game's room, with Voice on and Ann's phone in `number`'s seat. */
async function roomWithPhone(page: Page, browser: Browser, testInfo: TestInfo, number: number) {
	const board = new URL(page.url()).pathname;
	await page.goto(`${board}/room`);
	await expect(page.getByRole('status').filter({ hasText: 'Connected' })).toBeVisible();
	const code = (await page.getByTestId('share-code').textContent())!.replace(/\s/g, '');
	await page.goto(board);
	const session = await openPane(page, 'Call');
	await session.getByText('Voice', { exact: true }).tap();
	await expect(session.getByRole('checkbox', { name: 'Voice', exact: true })).toBeChecked();
	await closePane(page);

	const phone = await (await browser.newContext({ ...testInfo.project.use })).newPage();
	await phone.goto(`/join/${code}`);
	await openProfile(phone);
	await setPlayerName(phone, 'Ann');
	await phone.keyboard.press('Escape');
	await openTab(phone, 'Grim');
	await sitInSeat(phone, number);
	await expect(phone.getByRole('alertdialog')).toHaveCount(0);
	return phone;
}

test('a night step messages its player, and talks with them until it is left', async ({
	page,
	browser
}, testInfo) => {
	test.setTimeout(120_000);
	await firstNight(page);
	await closePane(page);
	const phone = await roomWithPhone(page, browser, testInfo, 1);
	await openPane(page, 'Night');
	const open = (name: string) => checklistRow(page, name).locator('button.main').tap();
	await open('Apothecary');
	const step = nightStep(page, 'Apothecary');
	const talk = step.getByRole('button', { name: 'Private talk', exact: true });
	const end = step.getByRole('button', { name: 'End talk', exact: true });
	const ring = page.getByTestId('seat-talking');
	await expect(talk).toBeEnabled();
	const box = (await talk.boundingBox())!;
	expect(box.height).toBeGreaterThanOrEqual(43.5);

	// On and off, the button in the same place.
	await talk.tap();
	await expect(end).toBeVisible();
	await expect.poll(() => end.boundingBox()).toEqual(box);
	await end.tap();
	await expect(talk).toBeVisible();
	await expect(ring).toHaveCount(0);

	// It rings their seat, stays on while a token goes on the board, and ends with the step.
	await talk.tap();
	await expect(end).toBeVisible();
	if (await paneIsSheet(page)) await closePane(page);
	await expect(seat(page, 1).getByTestId('seat-talking')).toBeVisible();
	await expect(ring).toHaveCount(1);
	await openPane(page, 'Night');
	await expect(end).toBeVisible();
	await step.getByRole('button', { name: 'Next step' }).tap();
	await expect(ring).toHaveCount(0);
	// The Piano Player's player has no phone in the room: nobody to message or talk with.
	await page.getByRole('button', { name: 'All steps' }).tap();
	await expect(nightChecklist(page)).toBeVisible();
	await open('Piano Player');
	const empath = nightStep(page, 'Piano Player');
	await expect(empath.getByRole('button', { name: 'Message', exact: true })).toBeDisabled();
	await expect(empath.getByRole('button', { name: 'Private talk', exact: true })).toBeDisabled();
	await empath.getByRole('button', { name: 'All steps' }).tap();

	// Message opens their chat, which reaches their phone.
	await open('Apothecary');
	await expect(talk).toBeVisible();
	await step.getByRole('button', { name: 'Message', exact: true }).tap();
	const thread = page.getByTestId('chat-thread').filter({ visible: true });
	await thread.getByRole('textbox').fill('Wake up, Ann');
	await thread.getByRole('button', { name: 'Send', exact: true }).tap();
	await expect(words(await phoneChat(phone), 'Wake up, Ann')).toBeVisible();
});

test('the call knows when it is night', { tag: '@data-check' }, async ({ page }) => {
	// The game file says who may talk at night (Trevor, 2026-12-17: "what ppl can say at night"),
	// so the room must know. A call turned on at night starts as night.
	test.setTimeout(90_000);
	let phase = '';
	page.on('websocket', (socket) =>
		socket.on('framereceived', ({ payload }) => {
			const message = String(payload);
			if (message.startsWith('{"type":"voice-view"'))
				phase = /"phase":"(\w+)"/.exec(message)?.[1] ?? '';
		})
	);
	await firstNight(page);
	const board = new URL(page.url()).pathname;
	await page.goto(`${board}/room`);
	await expect(page.getByRole('status').filter({ hasText: 'Connected' })).toBeVisible();
	await page.goto(board);
	const session = await openPane(page, 'Call');
	await session.getByText('Voice', { exact: true }).tap();
	await expect.poll(() => phase).toBe('night');
	await openPane(page, 'Night');
	await nightChecklist(page).getByRole('button', { name: 'End night' }).tap();
	await page
		.getByRole('alertdialog', { name: 'End the night?' })
		.getByRole('button', { name: 'Confirm' })
		.tap();
	await expect.poll(() => phase).toBe('day');
});

test('the Storyteller says what players may do at night, one switch each', async ({
	page,
	browser
}, testInfo) => {
	// Trevor, 2026-12-23: "Create granular controls for what can happen at night". Who reaches
	// whom with each is unit tested (core/sync/night-talk.test.ts).
	test.setTimeout(120_000);
	await firstNight(page);
	await closePane(page);
	const phone = await roomWithPhone(page, browser, testInfo, 1);
	const town = async () => {
		await openTab(phone, 'Chat');
		const chat = await openChat(phone.getByTestId('chat-panel'), 'Town');
		return chat.getByTestId('chat-field');
	};
	const switches = (await openPane(page, 'Call')).getByTestId('night-switches');
	const chat = switches.getByRole('checkbox', { name: 'Type to everyone' });
	// Off to the touch while the room has no chat at all, and as the game says until changed.
	await expect(chat).toBeDisabled();
	await page.getByTestId('call-switch').getByText('Chat', { exact: true }).tap();
	await expect(chat).toBeEnabled();
	await expect(chat).not.toBeChecked();
	await expect(await town()).toBeDisabled();

	await switches.getByText('Type to everyone').tap();
	await expect(chat).toBeChecked();
	await expect(switches.getByRole('checkbox', { name: 'Talk aloud' })).not.toBeChecked();
	await expect(await town()).toBeEnabled();
	// The player sees the choice in their own Room Settings, and can't change it.
	await openTab(phone, 'Call');
	const seen = phone.getByTestId('night-switches');
	await expect(seen.getByRole('checkbox', { name: 'Type to everyone' })).toBeChecked();
	await expect(seen.locator('input:enabled')).toHaveCount(0);

	await switches.getByText('Type to everyone').tap();
	await expect(chat).not.toBeChecked();
	await expect(seen.getByRole('checkbox', { name: 'Type to everyone' })).not.toBeChecked();
	await expect(await town()).toBeDisabled();
});

test('the Storyteller chooses whom players may message privately', async ({
	page,
	browser
}, testInfo) => {
	// Trevor, 2026-12-24: "Allow setting so players can only send private messages to their
	// neighbors"; his pick "A: one choice". Who reaches whom is unit tested
	// (core/sync/night-talk.test.ts).
	test.setTimeout(120_000);
	await page.goto('/new-game');
	await chooseScript(page, 'First Round');
	await page.getByRole('button', { name: 'Create game' }).tap();
	await toBoard(page);
	const phone = await roomWithPhone(page, browser, testInfo, 1);
	const session = await openPane(page, 'Call');
	const choice = session.getByTestId('private-with').getByRole('combobox');
	await expect(choice).toBeDisabled();
	await page.getByTestId('call-switch').getByText('Chat', { exact: true }).tap();
	await expect(choice).toHaveText('Neighbours only');
	await openTab(phone, 'Call');
	const seen = phone.getByTestId('private-with').getByRole('combobox');
	await expect(seen).toBeDisabled();
	for (const name of ['Nobody', 'Anyone', 'Neighbours only']) {
		await choice.tap();
		await page.getByRole('option', { name, exact: true }).tap();
		await expect(choice).toHaveText(name);
		await expect(seen).toHaveText(name);
	}
});
