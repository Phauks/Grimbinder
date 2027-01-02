import { expect, test, type Browser, type Page, type TestInfo } from '@playwright/test';
import { addGameFiles } from './game-files.ts';
import { addPlayers, chooseGame } from './new-game.ts';
import { playElectionShared, toCall, toTable } from './table-rooms.ts';
import { expectSeatsApart } from './seats-apart.ts';

/**
 * Crooked Council on one device passed round the table (Trevor, 2026-12-18: tracks "on the
 * board", and several ways to play): New game only picks the game, the players come on its own
 * screen, each player holds to see their role, and a council is elected and passes its
 * cards behind the gate that names who holds the device.
 */
const PLAYERS = ['Ana', 'Ben', 'Cara', 'Dev', 'Eli'];

interface Saved {
	game: { roles: string[]; leader: number; phase: string; enacted: Record<string, number> };
}
const saved = (page: Page): Promise<Saved> =>
	page.evaluate(() =>
		JSON.parse(localStorage.getItem('grim-games:wildheart-crooked-council-shared:v1')!)
	);

/**
 * The device goes to whoever must act, who says it is them; a player who acts again straight
 * away (a Saloon Owner voting first) keeps it, with no gate. `then` is the control they use next.
 */
async function takeTurn(page: Page, then: string): Promise<void> {
	const ready = page.getByTestId('election-ready');
	await expect(ready.or(page.getByTestId(then))).toBeVisible();
	if (await ready.isVisible()) await ready.tap();
}

test.beforeEach(({ page }) => addGameFiles(page, 'crooked-council'));

test('New game picks Crooked Council, then a council is elected and enacts a card', async ({
	page
}) => {
	await page.goto('/new-game');
	await chooseGame(page, 'Crooked Council');
	// Nothing but the game on New game (Trevor, 2026-12-18).
	await expect(page.getByTestId('script-collection')).toHaveCount(0);
	await expect(page.getByTestId('word-game-players')).toHaveCount(0);
	await page.getByTestId('create-game').tap();
	await expect(page).toHaveURL(/\/elections\/wildheart-crooked-council$/);
	// Each player's own device is the first choice; this table passes one round.
	await playElectionShared(page);

	const create = page.getByRole('button', { name: 'Create game' });
	await expect(create).toBeDisabled();
	await addPlayers(page, PLAYERS);
	await create.tap();

	// The board: every seat round the ring, and both tracks empty.
	// The boards and cards under it take some of a phone's height.
	await expectSeatsApart(page, 'table-seat', 5, 120);
	await expect(page.getByTestId('election-track-crooked')).toContainText('Read the drafts');

	// Each player sees their role in turn; the Kingpin knows the Outlaw at 5 players.
	const { game } = await saved(page);
	for (const [seat, role] of game.roles.entries()) {
		const hold = page.getByTestId('election-role');
		await hold.dispatchEvent('pointerdown', { pointerId: 1, isPrimary: true });
		const card = page.getByTestId('election-role-card');
		await expect(card).toContainText(
			role === 'kingpin' ? 'The Kingpin' : role === 'outlaw' ? 'Outlaw' : 'Settler'
		);
		if (role === 'kingpin')
			await expect(card).toContainText(PLAYERS[game.roles.indexOf('outlaw')]!);
		await hold.dispatchEvent('pointerup', { pointerId: 1, isPrimary: true });
		await page.getByTestId('election-seen').tap();
		if (seat < 4)
			await expect(page.getByTestId('election-your-turn')).toContainText(PLAYERS[seat + 1]!);
	}

	// The Saloon Owner nominates, behind the gate.
	await expect(page.getByTestId('election-your-turn')).toContainText(`I'm ${PLAYERS[game.leader]}`);
	await takeTurn(page, 'election-nominate');
	const nominee = (game.leader + 1) % 5;
	// The Saloon Owner can't choose themselves: only the seats on offer take a tap.
	await expect(page.getByTestId(`table-seat-${game.leader}`)).toBeDisabled();
	await page.getByTestId(`table-seat-${nominee}`).tap();
	await page.getByTestId('election-nominate').tap();

	// Everyone votes in secret; the vote shows only once all are in.
	for (let i = 0; i < 5; i++) {
		await takeTurn(page, 'election-yes');
		await page.getByTestId('election-yes').tap();
		await page.getByTestId('election-vote').tap();
	}

	// The Saloon Owner discards one of three, the Sheriff enacts one of two.
	await takeTurn(page, 'election-discard');
	await expect(page.getByTestId('election-hand').getByRole('button')).toHaveCount(3);
	await page.getByTestId('election-card-0').tap();
	await page.getByTestId('election-discard').tap();
	await takeTurn(page, 'election-enact');
	await expect(page.getByTestId('election-hand').getByRole('button')).toHaveCount(2);
	await page.getByTestId('election-card-0').tap();
	await page.getByTestId('election-enact').tap();

	const after = await saved(page);
	const enacted = after.game.enacted.fair === 1 ? 'fair' : 'crooked';
	const filled = page.getByTestId(`election-track-${enacted}`).locator('[data-filled]');
	await expect(filled).toHaveCount(1);
	await page.getByRole('tab', { name: 'History' }).tap();
	await expect(page.getByTestId('election-history').locator('li')).toHaveCount(2);
	await expect(page.getByTestId('election-history')).toContainText('Aye');
});

/** A phone joins the room from Join game and names itself. */
async function phoneJoins(browser: Browser, testInfo: TestInfo, code: string, name: string) {
	const phone = await (await browser.newContext({ ...testInfo.project.use })).newPage();
	await phone.goto(`/join/${code}`);
	await expect(phone).toHaveURL(new RegExp(`/elections/wildheart-crooked-council#${code}$`));
	await joinAs(phone, name);
	return phone;
}

async function joinAs(phone: Page, name: string): Promise<void> {
	await phone.getByRole('textbox', { name: 'Your name' }).fill(name);
	await phone.getByRole('button', { name: 'Join', exact: true }).tap();
	await expect(phone.getByTestId('election-lobby')).toContainText(name);
}

test('each player plays on their own phone: the room deals and runs a council', async ({
	page,
	browser
}, testInfo) => {
	test.slow();
	await page.goto('/elections/wildheart-crooked-council');
	await expect(page.getByTestId('room-code')).toHaveText(/^\d{3} \d{3}$/);
	const code = (await page.getByTestId('room-code').textContent())!.replace(/\s/g, '');
	await joinAs(page, 'Ana');
	const phones = [page];
	for (const name of PLAYERS.slice(1)) phones.push(await phoneJoins(browser, testInfo, code, name));
	for (const name of PLAYERS) await expect(page.getByTestId('election-lobby')).toContainText(name);

	// The room's call (Trevor, 2026-12-22: "We want video and Audio for all games"): whoever opened
	// the room holds its switches, and everyone in the room is in it. CI has no call service, so
	// the microphone and camera stay off.
	const other = phones[1]!;
	const phoneBar = testInfo.project.name === 'phone' ? 1 : 0;
	await expect(other.getByTestId('call-mic')).toHaveCount(0);
	const everyones = await toCall(page);
	await everyones.getByText('Voice', { exact: true }).tap();
	await everyones.getByText('Video', { exact: true }).tap();
	await expect(other.getByTestId('call-mic')).toBeVisible();
	await toTable(page);
	await page.getByRole('button', { name: 'Start', exact: true }).tap();

	// The call goes on in the game: your microphone and camera are one place, the bottom bar on a
	// phone and the top bar beside the pane, and the opener's switches in the pane's Call view.
	// The people in the room are beside the game, with nothing for the game to pass.
	for (const device of [page, other]) {
		await device
			.getByRole('tab', { name: /^Players/ })
			.first()
			.tap();
		await expect(device.getByTestId('table-person').first()).toBeVisible();
		await toTable(device);
	}
	await expect(other.getByTestId('call-mic')).toBeVisible();
	await expect(other.getByRole('toolbar', { name: 'Game' }).getByTestId('call-mic')).toHaveCount(
		1 - phoneBar
	);
	const theirs = await toCall(other);
	await expect(
		theirs.getByTestId('call-switch').getByRole('checkbox', { name: 'Voice', exact: true })
	).toBeDisabled();
	await theirs.getByTestId('call-setup-open').tap();
	const setup = other.getByRole('dialog', { name: 'Voice and video' });
	await expect(setup.getByTestId('call-mic-device')).toBeVisible();
	await setup.getByRole('button', { name: 'Close' }).tap();
	await expect(setup).toHaveCount(0);
	await toTable(other);
	const switches = (await toCall(page)).getByTestId('call-switch');
	await expect(switches.getByRole('checkbox', { name: 'Voice', exact: true })).toBeChecked();
	await toTable(page);

	// Every phone shows the board, and only its own role.
	for (const phone of phones) {
		await expect(phone.getByTestId('election-tracks')).toBeVisible();
	}
	const mayor = await Promise.all(
		phones.map((p) => p.getByTestId('election-nominate').isVisible())
	).then((shown) => shown.indexOf(true));
	expect(mayor).toBeGreaterThanOrEqual(0);
	const leader = phones[mayor]!;
	const roles = await Promise.all(
		phones.map(async (phone) => {
			const hold = phone.getByTestId('election-role');
			await hold.dispatchEvent('pointerdown', { pointerId: 1, isPrimary: true });
			const text = await phone.getByTestId('election-role-card').textContent();
			await hold.dispatchEvent('pointerup', { pointerId: 1, isPrimary: true });
			return text ?? '';
		})
	);
	expect(roles.filter((r) => /You are\s*The Kingpin/.test(r))).toHaveLength(1);

	// The Saloon Owner nominates; everyone votes on their own phone; the vote shows when all are in.
	const nominee = (mayor + 1) % 5;
	// Each device's own player is at the foot of its ring, so a seat is found by its name.
	await leader.locator('[data-testid^="table-seat-"]').filter({ hasText: PLAYERS[nominee]! }).tap();
	await leader.getByTestId('election-nominate').tap();
	for (const [i, phone] of phones.entries()) {
		await phone.getByTestId('election-yes').tap();
		await phone.getByTestId('election-vote').tap();
		// A vote lies face down by its seat until the last one is in, then they all turn up.
		await expect(page.getByTestId('election-face-down')).toHaveCount(i < 4 ? i + 1 : 0);
	}

	// Only the Saloon Owner holds three cards, then only the Sheriff two.
	await expect(leader.getByTestId('election-hand').getByRole('button')).toHaveCount(3);
	for (const [i, phone] of phones.entries())
		if (i !== mayor) await expect(phone.getByTestId('election-hand')).toHaveCount(0);
	await leader.getByTestId('election-card-0').tap();
	await leader.getByTestId('election-discard').tap();
	const sheriff = phones[nominee]!;
	await expect(sheriff.getByTestId('election-hand').getByRole('button')).toHaveCount(2);
	await sheriff.getByTestId('election-card-0').tap();
	await sheriff.getByTestId('election-enact').tap();

	// Every phone's tracks show the card enacted.
	for (const phone of phones)
		await expect(phone.getByTestId('election-tracks').locator('[data-filled]')).toHaveCount(1);
});

// Trevor (2026-12-24): "Allow creating a game room, even with only one player. For example, I
// wanted to open crooked council, but it wouldn't let me open the room without enough players".
test('the room is open with one player in it, and only Start waits for more', async ({
	page,
	browser
}, testInfo) => {
	await page.goto('/elections/wildheart-crooked-council');
	const table = page.getByTestId('election-lobby');
	await expect(table.getByTestId('room-code')).toHaveText(/^\d{3} \d{3}$/);
	// Your name is clear of the foot that holds Start, on a phone too.
	const join = await page.getByRole('button', { name: 'Join', exact: true }).boundingBox();
	const foot = await table.getByTestId('word-game-problem').boundingBox();
	expect(join!.y + join!.height).toBeLessThanOrEqual(foot!.y);
	await joinAs(page, 'Ana');
	await expect(table.getByTestId('table-seat-0')).toContainText('Ana');
	await expect(table.getByTestId('election-lobby-status')).toHaveText('1 person');
	await expect(table.getByText('Crooked Council needs 5 to 10 players.')).toBeInViewport();
	await expect(page.getByRole('button', { name: 'Start', exact: true })).toBeDisabled();

	// Share is one press on the code to scan, and others sit down as they join.
	await table.getByTestId('room-qr').tap();
	const share = page.getByRole('dialog', { name: 'Share' });
	await expect(share.getByTestId('share-code')).toHaveText(/^\d{3} \d{3}$/);
	const code = (await share.getByTestId('share-code').textContent())!.replace(/\s/g, '');
	await page.keyboard.press('Escape');
	const bea = await phoneJoins(browser, testInfo, code, 'Bea');
	for (const device of [page, bea]) {
		await expect(device.getByTestId('election-lobby-status')).toHaveText('2 people');
		await expect(device.getByTestId('table-seat-1')).toContainText('Bea');
	}
	await expect(bea.getByText('Waiting for the game to start.')).toBeVisible();
	await expect(bea.getByRole('button', { name: 'Start', exact: true })).toHaveCount(0);
});
