import { expect, test, type Browser, type Page, type TestInfo } from '@playwright/test';
import { seat, seatSheet } from './first-night.ts';
import { chooseScript, toBoard } from './new-game.ts';
import { checklistRow, nightStep } from './night-step.ts';
import { pickNumber } from './number-select.ts';
import { openProfile, setPlayerName } from './player-name.ts';
import { closePane, openPane } from './players.ts';
import { nameSeat } from './seat-name.ts';
import { tapStartGame } from './start-game.ts';
import { openTab } from './tabs.ts';

// A night step on its player's own device in an online game (plan M161; Trevor's pick, 2026-12-23,
// "A: Middle of the board"). Who may be sent what, and which character a card may name, is unit
// tested (core/sync/room-night-info.test.ts, info-source.test.ts); here it is on the screens.

const CAST = [
	'Card Reader',
	'Peeping Tom',
	'Outlaw',
	'Deputy',
	'Piano Player',
	'Card Counter',
	'Hired Hand'
];

/** The first night of an online game, with Ann and Ben, the first two seats, on their own phones. */
async function onlineNight(
	page: Page,
	browser: Browser,
	testInfo: TestInfo,
	cast: readonly string[] = CAST,
	inPerson = false
) {
	await page.goto('/new-game');
	await chooseScript(page, 'First Round');
	await page.getByRole('button', { name: 'Create game' }).tap();
	await pickNumber(page, 'Players', cast.length);
	await toBoard(page);
	const sheet = seatSheet(page);
	for (const [i, name] of cast.entries()) {
		await seat(page, i + 1).tap();
		await sheet.getByRole('button', { name: 'Choose' }).first().tap();
		await page
			.getByRole('dialog', { name: `Character for Seat ${i + 1}` })
			.getByRole('button', { name: new RegExp(`^${name}(, Recommended)?$`) })
			.tap();
		await page.keyboard.press('Escape');
		await expect(sheet).toBeHidden();
	}
	await nameSeat(page, 1, 'Ann');
	await nameSeat(page, 2, 'Ben');
	await tapStartGame(
		page,
		page
			.getByRole('list', { name: 'Reminder bank' })
			.locator('..')
			.getByRole('button', { name: 'Start game', exact: true })
	);
	const board = new URL(page.url()).pathname;
	await page.goto(`${board}/room`);
	await expect(page.getByRole('status').filter({ hasText: 'Connected' })).toBeVisible();
	const code = (await page.getByTestId('share-code').textContent())!.replace(/\s/g, '');
	await page.goto(board);
	if (!inPerson) {
		const session = await openPane(page, 'Call');
		await session.getByText('Voice', { exact: true }).tap();
		await expect(session.getByRole('checkbox', { name: 'Voice', exact: true })).toBeChecked();
		await closePane(page);
	}
	const join = async (name: string) => {
		const phone = await (await browser.newContext({ ...testInfo.project.use })).newPage();
		await phone.goto(`/join/${code}`);
		await openProfile(phone);
		await setPlayerName(phone, name);
		await phone.keyboard.press('Escape');
		await openTab(phone, 'Grim');
		await expect(phone.locator('[data-testid="grim-seat"][data-mine]')).toBeVisible();
		return phone;
	};
	const ann = await join('Ann');
	const ben = await join('Ben');
	await openPane(page, 'Night');
	const open = async (name: string) => {
		await checklistRow(page, name).locator('button.main').tap();
		return nightStep(page, name);
	};
	return { ann, ben, open };
}

test('a night step asks its player and answers on their own board', async ({
	page,
	browser
}, testInfo) => {
	test.setTimeout(150_000);
	const { ann, ben, open } = await onlineNight(page, browser, testInfo);
	// Read aloud's speaker shares the card's corner with Close (Settings > Text).
	await ann.evaluate(() =>
		localStorage.setItem('grim-games:preferences:v1', JSON.stringify({ readAloud: true }))
	);
	await ann.reload();
	await openTab(ann, 'Grim');
	const step = await open('Card Reader');
	const ask = step.getByTestId('ask-player');
	const card = ann.getByTestId('night-info');

	// Asked: Ann's own seats take the choice, and only Ann's board says anything.
	await ask.tap();
	await expect(ask).toHaveText(/Asked/);
	await expect(ask).toBeDisabled();
	await expect(card).toContainText('Choose 2 players');
	await expect(card).toContainText('Card Reader');
	const confirm = card.getByRole('button', { name: 'Confirm' });
	await expect(confirm).toBeDisabled();
	await ann.getByTestId('grim-seat').nth(2).tap();
	await ann.getByTestId('grim-seat').nth(3).tap();
	await confirm.tap();
	await expect(card).toHaveCount(0);

	// Her choice fills in the step, and its answer goes back to her.
	const answers = step.getByTestId('night-yes-no');
	const yes = answers.getByRole('listitem').filter({ hasText: /^\s*Yes/ });
	const send = yes.getByTestId('send-to-player');
	const button = send.getByRole('button').last();
	await button.scrollIntoViewIfNeeded();
	expect((await button.boundingBox())!.height).toBeGreaterThanOrEqual(43.5);
	// The row, as the button itself sits lower while it is held down.
	const before = await send.boundingBox();
	await button.tap();
	await expect(card).toContainText('Yes');
	await expect(card).toContainText('Card Reader');
	await expect(send.getByRole('status')).toHaveText('Seen');
	await expect(button).toHaveAccessibleName('Take back');
	// Nothing moved as it was sent and seen.
	expect(await send.boundingBox()).toEqual(before);
	await expect(ben.getByTestId('night-info')).toHaveCount(0);

	// Both buttons stay on the card.
	await expect(card.getByRole('button', { name: /^Read aloud/ })).toBeVisible();
	const edge = (await card.boundingBox())!;
	const close = (await card.getByRole('button', { name: 'Close' }).boundingBox())!;
	expect(close.x + close.width).toBeLessThanOrEqual(edge.x + edge.width);

	// Closed, it can be sent again, once without saying whose it is, and taken back.
	await card.getByRole('button', { name: 'Close' }).tap();
	await expect(card).toHaveCount(0);
	await expect(button).toHaveAccessibleName('Send to Ann');
	const names = step.getByTestId('step-send-names');
	await names.getByText('Name the character on the card').tap();
	await button.tap();
	await expect(card).toContainText('Yes');
	await expect(card).toContainText('Storyteller');
	await expect(card).not.toContainText('Card Reader');
	await expect(names.getByRole('checkbox')).toBeChecked();
	await button.tap();
	await expect(card).toHaveCount(0);
});

test('the Peeping Tom looks at the Grimoire in place of their town', async ({
	page,
	browser
}, testInfo) => {
	test.setTimeout(150_000);
	const { ann, ben, open } = await onlineNight(page, browser, testInfo);
	const step = await open('Peeping Tom');
	await step.getByTestId('send-to-player').getByRole('button').tap();
	const grimoire = ben.getByTestId('night-grimoire');
	await expect(grimoire.getByRole('heading', { name: 'Binder' })).toBeVisible();
	await expect(grimoire.locator('[aria-label^="Seat 3:"]')).toHaveAttribute('aria-label', /Outlaw/);
	await expect(ben.getByTestId('player-grim')).toHaveCount(0);
	await expect(ann.getByTestId('night-grimoire')).toHaveCount(0);
	await expect(step.getByTestId('send-to-player').getByRole('status')).toHaveText('Seen');

	// Closed, their own town is back.
	await grimoire.getByRole('button', { name: 'Close' }).tap();
	await expect(grimoire).toHaveCount(0);
	await expect(ben.getByTestId('player-grim')).toBeVisible();
});

test('a player’s choice goes on the board with one tap', async ({ page, browser }, testInfo) => {
	test.setTimeout(150_000);
	const cast = [
		'Apothecary',
		'Peeping Tom',
		'Outlaw',
		'Deputy',
		'Piano Player',
		'Card Counter',
		'Hired Hand'
	];
	const { ann, ben, open } = await onlineNight(page, browser, testInfo, cast);
	const step = await open('Apothecary');
	const asks = step.getByTestId('ask-tokens');
	await asks.getByTestId('ask-player').tap();
	const row = await asks.boundingBox();
	const card = ann.getByTestId('night-info');
	await expect(card).toContainText('Choose 1 player');
	await expect(card).toContainText('Apothecary');
	await expect(card.getByRole('button', { name: 'No one' })).toHaveCount(0);
	await expect(ben.getByTestId('night-info')).toHaveCount(0);
	await ann.getByTestId('grim-seat').nth(1).tap();
	await card.getByRole('button', { name: 'Confirm' }).tap();
	await expect(card).toHaveCount(0);

	// The answer waits beside Ask, and moves nothing; the token goes on when the Storyteller says.
	const place = asks.getByRole('button', { name: 'Place Ben' });
	await expect(place).toBeEnabled();
	expect(await asks.boundingBox()).toEqual(row);
	expect((await place.boundingBox())!.height).toBeGreaterThanOrEqual(43.5);
	await expect(step.getByRole('button', { name: 'Place', exact: true })).toBeVisible();
	await place.tap();
	await expect(step.getByRole('button', { name: 'Move', exact: true })).toContainText('Ben');
	await expect(place).toBeDisabled();
	// Asked again, their new choice takes its place.
	await asks.getByTestId('ask-player').tap();
	await expect(card).toContainText('Choose 1 player');
	await expect(asks.getByTestId('ask-player')).toHaveText(/Asked/);
});

// Round one table (plan M236): whatever one player is given, everyone else gets a card like it.
test('everyone is kept busy while one player acts', async ({ page, browser }, testInfo) => {
	test.setTimeout(150_000);
	const { ann, ben, open } = await onlineNight(page, browser, testInfo, CAST, true);
	const busy = page.getByTestId('busy-night');
	const status = page.getByTestId('busy-status');
	await expect(status).toContainText('2 of 7 have a device');
	const place = await page.getByTestId('night-checklist').getByRole('list').boundingBox();
	await busy.getByText('Keep everyone busy').tap();
	await expect(busy.getByRole('checkbox')).toBeChecked();
	expect(await page.getByTestId('night-checklist').getByRole('list').boundingBox()).toEqual(place);

	const step = await open('Card Reader');
	const mine = ann.getByTestId('night-info');
	const theirs = ben.getByTestId('night-info');
	const line = await status.boundingBox();
	await step.getByTestId('ask-player').tap();
	await expect(mine).toContainText('Which 2 players do you choose?');
	await expect(theirs).toContainText("Who'd");
	// Alike: the same head, places and size, and nothing that names a character.
	await expect(mine).not.toContainText('Card Reader');
	expect((await theirs.boundingBox())!).toEqual((await mine.boundingBox())!);
	await expect(status).toContainText('0 of 2 answered');
	expect(await status.boundingBox()).toEqual(line);

	for (const phone of [ben, ann]) {
		await phone.getByTestId('grim-seat').nth(2).tap();
		await phone.getByTestId('grim-seat').nth(3).tap();
		await phone.getByTestId('night-info').getByRole('button', { name: 'Confirm' }).tap();
		await expect(phone.getByTestId('night-info')).toHaveCount(0);
		if (phone === ben) await expect(status).toContainText('Waiting for Ann');
	}
	await expect(status).toContainText('2 of 2 answered');

	// Ann's answer comes as Ben sees how the table voted.
	const yes = step
		.getByTestId('night-yes-no')
		.getByRole('listitem')
		.filter({ hasText: /^\s*Yes/ });
	await yes.getByTestId('send-to-player').getByRole('button').last().tap();
	await expect(mine).toContainText('Yes');
	await expect(theirs).toContainText("Who'd");
	await expect(theirs.getByRole('listitem')).toHaveCount(2);
	expect((await theirs.boundingBox())!).toEqual((await mine.boundingBox())!);
	for (const phone of [ann, ben])
		await phone.getByTestId('night-info').getByRole('button', { name: 'Close' }).tap();
	await expect(status).toContainText('2 of 2 closed');
});
