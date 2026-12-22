import {
	expect,
	test,
	type Browser,
	type BrowserContext,
	type Page,
	type TestInfo
} from '@playwright/test';
import { firstNight } from './first-night.ts';
import { chooseScript, toBoard } from './new-game.ts';
import { nightChecklist } from './night-step.ts';
import { openProfile, setPlayerName } from './player-name.ts';
import { closePane, openPane, openPlayers } from './players.ts';
import { openTab } from './tabs.ts';

// Private talks between players in the call (Trevor, 2026-12-22: "Yes on private talks"; "by game
// it can show it player chats are hidden or public knowledge"; his pick "A: on the grim", with
// "Allow this to be customized as well": each person chooses how their own talk looks). The room
// keeps the talks with no SFU, which CI has none of; who may know of one is unit tested
// (core/sync/room-voice-talks.test.ts).

/** Voice on in the room of the game on the board; its code. */
async function hostCall(page: Page): Promise<string> {
	const board = new URL(page.url()).pathname;
	await page.goto(`${board}/room`);
	await expect(page.getByRole('status').filter({ hasText: 'Connected' })).toBeVisible();
	const code = (await page.getByTestId('share-code').textContent())!.replace(/\s/g, '');
	await page.goto(board);
	const session = await openPane(page, 'Session');
	await session.getByText('Voice', { exact: true }).tap();
	await expect(session.getByRole('checkbox', { name: 'Voice', exact: true })).toBeChecked();
	await closePane(page);
	return code;
}

/** A phone in the room, named and in this seat (from 1), or watching the game with none. */
async function sit(
	browser: Browser,
	testInfo: TestInfo,
	code: string,
	name: string,
	seat?: number
): Promise<{ phone: Page; context: BrowserContext }> {
	const context = await browser.newContext({ ...testInfo.project.use });
	const phone = await context.newPage();
	await phone.goto(`/join/${code}`);
	await openProfile(phone);
	await setPlayerName(phone, name);
	await phone.keyboard.press('Escape');
	await openTab(phone, 'Grim');
	if (seat !== undefined) {
		await seatOf(phone, seat).tap();
		await phone
			.getByRole('alertdialog', { name: `Sit in Seat ${seat}?` })
			.getByRole('button', { name: 'Confirm' })
			.tap();
		await expect(phone.getByRole('alertdialog')).toHaveCount(0);
		// Until the room says this phone sits here, another open seat still asks to sit there.
		const seated = new RegExp(`^Seat ${seat}: ${name}`);
		await expect(seatOf(phone, seat)).toHaveAttribute('aria-label', seated);
	}
	await expect(phone.getByTestId('call-controls')).toBeVisible();
	return { phone, context };
}

const seatOf = (phone: Page, seat: number) => phone.getByTestId('grim-seat').nth(seat - 1);

/** Asks the player in this seat for a private talk, from the seat's sheet. */
async function askToTalk(phone: Page, seat: number) {
	await seatOf(phone, seat).tap();
	const row = phone.getByTestId('talk-row');
	await row.getByRole('button', { name: 'Private talk', exact: true }).tap();
	await expect(row).toHaveCount(0);
}

test('players talk in private: ask, join, invite, choose its look; the Storyteller ends it', async ({
	page,
	browser
}, testInfo) => {
	test.setTimeout(150_000);
	await page.goto('/new');
	await chooseScript(page, 'Trouble Brewing');
	await page.getByRole('button', { name: 'Create game' }).tap();
	await toBoard(page);
	const code = await hostCall(page);
	const [ann, bea, cal, dot] = await Promise.all([
		sit(browser, testInfo, code, 'Ann', 1),
		sit(browser, testInfo, code, 'Bea', 2),
		sit(browser, testInfo, code, 'Cal', 3),
		sit(browser, testInfo, code, 'Dot')
	]);
	// Each phone has heard who sits where: a seat it still thinks is open asks to sit there.
	for (const { phone } of [ann, bea, cal, dot])
		for (const [i, name] of ['Ann', 'Bea', 'Cal'].entries())
			await expect(seatOf(phone, i + 1)).toHaveAttribute(
				'aria-label',
				new RegExp(`^Seat ${i + 1}: ${name}`)
			);
	const card = (phone: Page) => phone.getByTestId('talk-ask');
	const centre = (phone: Page) => phone.getByTestId('talk-centre');

	// Ask, think again, ask once more; the other phone gets Decline or Join.
	await askToTalk(ann.phone, 2);
	await expect(card(ann.phone)).toContainText('Waiting for Bea');
	await expect(card(bea.phone)).toContainText('Ann invites you');
	await card(ann.phone).getByRole('button', { name: 'Cancel' }).tap();
	await expect(card(bea.phone)).toHaveCount(0);
	await askToTalk(ann.phone, 2);
	await card(bea.phone).getByRole('button', { name: 'Decline' }).tap();
	await expect(card(ann.phone)).toHaveCount(0);
	await askToTalk(ann.phone, 2);
	await card(bea.phone).getByRole('button', { name: 'Join' }).tap();
	for (const { phone } of [ann, bea]) await expect(centre(phone)).toContainText('Private talk');

	// Dot, a spectator, watches it; the two are told how many watch, and who (Trevor, 2026-12-22).
	const watchers = ann.phone.getByTestId('talk-watchers');
	await expect(watchers).toHaveAccessibleName('0 watching');
	await seatOf(dot.phone, 1).tap();
	await dot.phone.getByTestId('talk-row').getByRole('button', { name: 'Watch' }).tap();
	await expect(centre(dot.phone)).toBeVisible();
	await expect(watchers).toHaveAccessibleName('1 watching');
	await watchers.tap();
	await expect(ann.phone.getByTestId('talk-watcher-names')).toHaveText('Dot');
	await ann.phone.keyboard.press('Escape');
	await centre(dot.phone).getByRole('button', { name: 'Stop watching' }).tap();
	await expect(watchers).toHaveAccessibleName('0 watching');

	// Clocktower lets the table see who is talking, and Cal may ask to join them.
	await expect(cal.phone.getByTestId('talk-mark')).toHaveCount(2);
	await expect(centre(cal.phone)).toHaveCount(0);
	await seatOf(cal.phone, 2).tap();
	const row = cal.phone.getByTestId('talk-row');
	await expect(row).toContainText('With Ann');
	await row.getByRole('button', { name: 'Ask to join' }).tap();
	await expect(card(cal.phone)).toContainText('Waiting for');
	const asked = card(ann.phone);
	await expect(asked).toContainText('Cal asks to join');
	await asked.getByRole('button', { name: 'Let in' }).tap();
	await expect(centre(cal.phone)).toBeVisible();

	// Each person's own choice of look: big faces for Ann, the grim for the others.
	await ann.phone.getByTestId('call-views').tap();
	await ann.phone.getByTestId('call-faces-panel').getByText('Big faces', { exact: true }).tap();
	await ann.phone.keyboard.press('Escape');
	const stage = ann.phone.getByTestId('talk-stage');
	await expect(stage).toBeVisible();
	await expect(stage).toContainText('Bea');
	await expect(stage).toContainText('Cal');
	await expect(centre(bea.phone)).toBeVisible();
	await stage.getByRole('button', { name: 'Leave' }).tap();
	await expect(stage).toHaveCount(0);
	await expect(centre(bea.phone)).toBeVisible();

	// The Storyteller's Players lists the talk, and ends it.
	await openPlayers(page);
	const talks = page.getByTestId('room-talks');
	await expect(talks.getByRole('listitem')).toHaveCount(1);
	await expect(talks).toContainText('Bea');
	await expect(talks).toContainText('Cal');
	await expect(talks).not.toContainText('Ann');
	await talks.getByRole('button', { name: /^End the talk of/ }).tap();
	await expect(talks).toContainText('None');
	for (const { phone } of [bea, cal]) {
		await expect(centre(phone)).toHaveCount(0);
		await expect(phone.getByTestId('talk-outside')).toHaveCount(0);
	}
	await Promise.all([ann, bea, cal, dot].map(({ context }) => context.close()));
});

test(
	'Clocktower has private talks by day and none at night',
	{ tag: '@data-check' },
	async ({ page, browser }, testInfo) => {
		test.setTimeout(120_000);
		await firstNight(page);
		await closePane(page);
		const code = await hostCall(page);
		const { phone, context } = await sit(browser, testInfo, code, 'Ann', 1);
		const row = phone.getByTestId('talk-row');
		const sheet = phone.getByTestId('seat-guesses');
		await seatOf(phone, 2).tap();
		await expect(sheet).toBeVisible();
		await expect(row).toHaveCount(0);
		await openPane(page, 'Night');
		await nightChecklist(page).getByRole('button', { name: 'End night' }).tap();
		await page
			.getByRole('alertdialog', { name: 'End the night?' })
			.getByRole('button', { name: 'Confirm' })
			.tap();
		await expect(row).toBeVisible();
		await context.close();
	}
);
