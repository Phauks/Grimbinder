import { expect, test, type Browser, type Page, type TestInfo } from '@playwright/test';
import { firstNight, seat } from './first-night.ts';
import { checklistRow, nightChecklist, nightStep } from './night-step.ts';
import { openProfile, setPlayerName } from './player-name.ts';
import { closePane, openPane, paneIsSheet } from './players.ts';
import { phoneChat, words } from './storyteller-chat.ts';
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
	const session = await openPane(page, 'Session');
	await session.getByText('Voice', { exact: true }).tap();
	await expect(session.getByRole('checkbox', { name: 'Voice', exact: true })).toBeChecked();
	await closePane(page);

	const phone = await (await browser.newContext({ ...testInfo.project.use })).newPage();
	await phone.goto(`/join/${code}`);
	await openProfile(phone);
	await setPlayerName(phone, 'Ann');
	await phone.keyboard.press('Escape');
	await openTab(phone, 'Grim');
	await phone
		.getByTestId('grim-seat')
		.nth(number - 1)
		.tap();
	await phone
		.getByRole('alertdialog', { name: `Sit in Seat ${number}?` })
		.getByRole('button', { name: 'Confirm' })
		.tap();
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
	await open('Poisoner');
	const step = nightStep(page, 'Poisoner');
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
	// The Empath's player has no phone in the room: nobody to message or talk with.
	await page.getByRole('button', { name: 'All steps' }).tap();
	await expect(nightChecklist(page)).toBeVisible();
	await open('Empath');
	const empath = nightStep(page, 'Empath');
	await expect(empath.getByRole('button', { name: 'Message', exact: true })).toBeDisabled();
	await expect(empath.getByRole('button', { name: 'Private talk', exact: true })).toBeDisabled();
	await empath.getByRole('button', { name: 'All steps' }).tap();

	// Message opens their chat, which reaches their phone.
	await open('Poisoner');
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
	const session = await openPane(page, 'Session');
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
