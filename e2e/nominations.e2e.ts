import { expect, test, type Page } from '@playwright/test';
import { pickExecuted, startExecution, toDayOne, toFirstNight } from './execution.ts';
import { APP_NAME } from '../src/lib/core/brand.ts';
import { pickScript, toBoard } from './new-game.ts';
import { putReminder } from './reminder-bank.ts';
import { openTab } from './tabs.ts';

// Track nominations (Settings > Storyteller): the marks on each seat and the "Who did X
// nominate?" chooser. Nominations follow https://wiki.bloodontheclocktower.com/Glossary
// ("Nomination"): one each way per player per day, and the dead may be nominated but may not
// nominate.

async function startGame(page: Page) {
	await page.goto('/new');
	await pickScript(page, 'Trouble Brewing');
	await page.getByRole('button', { name: 'Create game' }).tap();
	await toBoard(page);
	await expect(page.getByTestId('seat')).toHaveCount(8);
}

/** Turns a switch in Settings > Storyteller, which the game on screen takes too. */
async function storytellerSetting(page: Page, label: string) {
	await page.getByRole('button', { name: /^(Open menu|Menu)$/ }).tap();
	await page
		.getByRole('dialog', { name: APP_NAME })
		.getByRole('button', { name: 'Settings' })
		.tap();
	const settings = page.getByRole('dialog', { name: 'Settings' });
	await settings
		.getByRole('navigation', { name: 'Settings sections' })
		.getByRole('button', { name: 'Blood on the Clocktower' })
		.tap();
	await settings.getByText(label, { exact: true }).tap();
	await settings.getByRole('button', { name: 'Close' }).first().tap();
	await expect(settings).toBeHidden();
}

async function trackNominations(page: Page) {
	await page.getByRole('button', { name: /^(Open menu|Menu)$/ }).tap();
	await page
		.getByRole('dialog', { name: APP_NAME })
		.getByRole('button', { name: 'Settings' })
		.tap();
	const settings = page.getByRole('dialog', { name: 'Settings' });
	await settings
		.getByRole('navigation', { name: 'Settings sections' })
		.getByRole('button', { name: 'Blood on the Clocktower' })
		.tap();
	await settings.getByText('Track nominations', { exact: true }).tap();
	await settings.getByRole('button', { name: 'Close' }).first().tap();
	await expect(settings).toBeHidden();
	// Nobody nominates before the first day (Trevor, 2026-12-23).
	await toDayOne(page);
}

const sheet = (page: Page) => page.locator('[data-scope="drawer"][data-part="content"]');

async function openSeat(page: Page, number: number) {
	await page.getByRole('button', { name: new RegExp(`^Seat ${number}:`) }).tap();
	await expect(sheet(page).getByRole('button', { name: 'Edit player name' })).toBeVisible();
	return sheet(page);
}

async function closeSheet(page: Page) {
	await page.keyboard.press('Escape');
	await expect(sheet(page)).toBeHidden();
}

/** Taps seat `number`'s nomination marks and picks `nominee` (a seat number). */
async function nominate(page: Page, number: number, nominee: number) {
	await page
		.getByTestId('seat')
		.nth(number - 1)
		.getByTestId('nomination-marks')
		.tap();
	const chooser = page.getByRole('dialog', { name: `Who did Seat ${number} nominate?` });
	await chooser.getByText(`Seat ${nominee}`, { exact: true }).tap();
	await expect(chooser).toBeHidden();
}

/** Seat `number`'s row in an open chooser. */
const row = (page: Page, dialog: string, number: number) =>
	page
		.getByRole('dialog', { name: dialog })
		.getByRole('listitem')
		.filter({ hasText: new RegExp(`^${number}`) });

test.describe("on a phone of Trevor's size", () => {
	test.use({ viewport: { width: 448, height: 923 } });
	test.beforeEach(() => test.skip(test.info().project.name !== 'phone'));

	test("the board's info stops short of the marks on the lowest seats", async ({ page }) => {
		await startGame(page);
		await trackNominations(page);
		const corner = page.getByTestId('script-title');
		const marks = page.getByTestId('nomination-marks');
		await expect(marks).toHaveCount(8);
		await expect(corner).toBeVisible();
		const covered = async () => {
			const info = (await corner.boundingBox())!;
			const pills = await Promise.all((await marks.all()).map((mark) => mark.boundingBox()));
			return pills.filter(
				(pill) =>
					pill &&
					pill.x < info.x + info.width &&
					info.x < pill.x + pill.width &&
					pill.y < info.y + info.height &&
					info.y < pill.y + pill.height
			).length;
		};
		await expect.poll(covered).toBe(0);
	});

	test("the marks of the seats at the board's side stay on the screen", async ({ page }) => {
		await startGame(page);
		await trackNominations(page);
		const marks = page.getByTestId('nomination-marks');
		await expect(marks).toHaveCount(8);
		// Trevor, 2026-12-23: the hand of the seat furthest left ran off his phone's edge.
		await expect
			.poll(async () =>
				Math.min(
					...(await Promise.all((await marks.all()).map(async (m) => (await m.boundingBox())!.x)))
				)
			)
			.toBeGreaterThanOrEqual(0);
	});
});

// Trevor (2026-12-23): "Game allows nomination when not in day phase".
test('nobody nominates in Setup or at night, only by day', async ({ page }) => {
	await startGame(page);
	await storytellerSetting(page, 'Track nominations');
	const marks = page.getByTestId('nomination-marks');
	const offered = async (byDay: boolean) => {
		await expect(marks).toHaveCount(byDay ? 8 : 0);
		const seat = await openSeat(page, 2);
		for (const row of ['sheet-nominated', 'sheet-nominated-by'])
			await expect(seat.getByTestId(row)).toBeEnabled({ enabled: byDay });
		await closeSheet(page);
	};
	await offered(false);
	await toFirstNight(page);
	await offered(false);
	await toDayOne(page);
	await offered(true);
	await nominate(page, 1, 3);
	// The day over, its record can still be put right, but nobody new nominates.
	await startExecution(page);
	await pickExecuted(page, 'No execution');
	await expect(marks).toHaveCount(0);
	await offered(false);
	const seat = await openSeat(page, 1);
	await expect(seat.getByTestId('sheet-nominated')).toBeEnabled();
	await closeSheet(page);
});

test('the nomination marks sit over the top-left rim, clear of the left night number', async ({
	page
}) => {
	// Trevor (2026-10-24): "it should be in the top left of a token, otherwise it blocks night
	// order". The first-night number sits on the middle of the left rim.
	await startGame(page);
	await trackNominations(page);
	const seat = page.getByTestId('seat').first();
	const disc = await seat.locator('.disc').boundingBox();
	const marks = await seat.getByTestId('nomination-marks').boundingBox();
	expect(disc && marks).toBeTruthy();
	const middle = disc!.y + disc!.height / 2;
	expect(marks!.y + marks!.height).toBeLessThan(middle - disc!.height * 0.1);
	expect(marks!.x).toBeLessThan(disc!.x + disc!.width / 2);
});

test('the nomination chooser opens again after it is closed without a choice', async ({ page }) => {
	// Trevor (2026-10-24): "the nomination button, if i back out of it, cannot be reused until
	// after i refresh the page".
	await startGame(page);
	await trackNominations(page);
	const marks = page.getByTestId('seat').nth(1).getByTestId('nomination-marks');
	const chooser = page.getByRole('dialog', { name: 'Who did Seat 2 nominate?' });
	for (let i = 0; i < 2; i++) {
		await marks.tap();
		await expect(chooser).toBeVisible();
		await chooser.getByRole('button', { name: 'Close' }).first().tap();
		await expect(chooser).toBeHidden();
	}
	// The seat sheet's rows too.
	const seat = await openSeat(page, 2);
	for (let i = 0; i < 2; i++) {
		await seat.getByTestId('sheet-nominated-by').tap();
		const by = page.getByRole('dialog', { name: /^Who nominated Seat 2\s?\?$/ });
		await expect(by).toBeVisible();
		await page.keyboard.press('Escape');
		await expect(by).toBeHidden();
	}
	await closeSheet(page);
	await nominate(page, 2, 5);
	await expect(
		page.getByTestId('seat').nth(1).getByTestId('nominator-mark').and(page.locator('[data-on]'))
	).toHaveCount(1);
});

test('the chooser marks who has nominated and been nominated today', async ({ page }) => {
	// Trevor (2026-10-24): "it should note which characters have already been nominated on this
	// nomination screen".
	await startGame(page);
	await trackNominations(page);
	await nominate(page, 1, 3);
	await page.getByTestId('seat').nth(1).getByTestId('nomination-marks').tap();
	const title = 'Who did Seat 2 nominate?';
	const lit = (number: number, mark: string) =>
		row(page, title, number).getByTestId(mark).and(page.locator('[data-on]'));
	await expect(lit(3, 'chooser-nominated-mark')).toHaveCount(1);
	await expect(lit(3, 'chooser-nominator-mark')).toHaveCount(0);
	await expect(lit(1, 'chooser-nominator-mark')).toHaveCount(1);
	await expect(lit(4, 'chooser-nominated-mark')).toHaveCount(0);
	await expect(row(page, title, 4).getByTestId('chooser-nominated-mark')).toHaveCount(1);
});

test(
	'a dead player may be nominated but is not offered as a nominator',
	{ tag: '@rule-check' },
	async ({ page }) => {
		// Trevor (2026-10-24): "a dead player can be nominated but not be the nominator".
		await startGame(page);
		await trackNominations(page);
		const seat = await openSeat(page, 4);
		await seat.getByRole('combobox', { name: 'Status: Alive' }).tap();
		await page.getByRole('listbox').getByRole('option', { name: 'The Demon' }).tap();
		await expect(seat.getByTestId('sheet-nominated')).toBeDisabled();
		await closeSheet(page);
		const dead = page.getByTestId('seat').nth(3);
		await expect(dead.getByTestId('nominator-mark')).toHaveCount(0);
		await expect(dead.getByTestId('nominated-mark')).toHaveCount(1);
		// Their marks ask who nominated them.
		await dead.getByTestId('nomination-marks').tap();
		const by = page.getByRole('dialog', { name: /^Who nominated Seat 4\s?\?$/ });
		await expect(by).toBeVisible();
		await page.keyboard.press('Escape');
		await expect(by).toBeHidden();
		// Not offered as the nominator of anyone else.
		const other = await openSeat(page, 6);
		await other.getByTestId('sheet-nominated-by').tap();
		const chooser = page.getByRole('dialog', { name: /^Who nominated Seat 6\s?\?$/ });
		await expect(chooser.getByText('Seat 5', { exact: true })).toBeVisible();
		await expect(chooser.getByText('Seat 4', { exact: true })).toHaveCount(0);
		// But they may be nominated.
		await page.keyboard.press('Escape');
		await expect(chooser).toBeHidden();
		await closeSheet(page);
		await nominate(page, 1, 4);
		await expect(dead.getByTestId('nominated-mark').and(page.locator('[data-on]'))).toHaveCount(1);
	}
);

test(
	'a Banshee the Demon killed nominates twice a day and votes twice with no token',
	{ tag: '@rule-check' },
	async ({ page }) => {
		// Trevor (2026-10-24): "build special parameters for banshee to function". Killed by the
		// Demon, the Banshee may nominate twice a day and vote twice on every nomination, with no
		// vote token (https://wiki.bloodontheclocktower.com/Banshee).
		await startGame(page);
		await trackNominations(page);
		let seat = await openSeat(page, 1);
		await seat.getByRole('button', { name: 'Choose' }).first().tap();
		const picker = page.getByRole('dialog', { name: 'Character for Seat 1' });
		await picker.getByText('Include characters not on the script').tap();
		await picker.getByRole('button', { name: 'Banshee', exact: true }).tap();
		await seat.getByRole('combobox', { name: 'Status: Alive' }).tap();
		await page.getByRole('listbox').getByRole('option', { name: 'The Demon' }).tap();
		// Its death asks to place Has Ability; left off, the votes come from the death's cause.
		await page
			.getByRole('alertdialog', { name: 'Use the Banshee’s ability?' })
			.getByRole('button', { name: 'Cancel', exact: true })
			.tap();
		// No ghost vote to spend: two votes on every nomination.
		await expect(seat.getByRole('button', { name: 'Ghost vote' })).toBeDisabled();
		await expect(seat.getByRole('button', { name: 'Ghost vote' })).toContainText('2 votes');
		await closeSheet(page);
		const banshee = page.getByTestId('seat').first();
		await expect(banshee).toHaveAttribute('aria-label', /dead, 2 votes per nomination/);
		await expect(banshee.getByTestId('nominator-mark')).toHaveCount(1);
		// Two nominations, each its own entry, with no warning.
		await nominate(page, 1, 3);
		await nominate(page, 1, 5);
		await expect(page.getByText('That player has already nominated today.')).toHaveCount(0);
		seat = await openSeat(page, 1);
		await expect(seat.getByTestId('sheet-nominated')).toHaveText('Seat 3, Seat 5');
		await closeSheet(page);
		for (const nominee of [3, 5])
			await expect(
				page
					.getByTestId('seat')
					.nth(nominee - 1)
					.getByTestId('nominated-mark')
					.and(page.locator('[data-on]'))
			).toHaveCount(1);
	}
);

test(
	'after the day’s first execution the Butcher nominates again, with no warning',
	{ tag: '@rule-check' },
	async ({ page }) => {
		// Trevor (2026-10-26): nomination tracking accounts for the Butcher's extra nomination. After
		// the day's first execution, the Butcher may nominate again, even a player already
		// nominated (https://wiki.bloodontheclocktower.com/Butcher). Here the Virgin's execution of
		// a Townsfolk nominator is that first execution, as it keeps the day going
		// (https://wiki.bloodontheclocktower.com/Virgin).
		await startGame(page);
		await trackNominations(page);
		for (const [number, name, offScript] of [
			[1, 'Butcher', true],
			[2, 'Chef', false],
			[3, 'Virgin', false]
		] as const) {
			const seat = await openSeat(page, number);
			await seat.getByRole('button', { name: 'Choose' }).first().tap();
			const picker = page.getByRole('dialog', { name: `Character for Seat ${number}` });
			if (offScript) await picker.getByText('Include characters not on the script').tap();
			await picker.getByRole('button', { name: new RegExp(`^${name}(,|$)`) }).tap();
			// A Traveller asks for their alignment.
			if (offScript)
				await page
					.getByRole('dialog', { name: 'Alignment' })
					.getByRole('button', { name: 'Decide later' })
					.tap();
			await closeSheet(page);
		}
		await nominate(page, 1, 4);
		await nominate(page, 2, 3);
		const ask = page.getByRole('alertdialog', { name: /^Virgin: execute/ });
		await ask.getByRole('button', { name: 'Confirm' }).tap();
		await expect(ask).toBeHidden();
		// The Butcher nominates again, Seat 4 a second time: a new nomination, no warning.
		await nominate(page, 1, 4);
		await expect(page.getByText('That player has already nominated today.')).toHaveCount(0);
		await expect(page.getByText('That player has already been nominated today.')).toHaveCount(0);
		const seat = await openSeat(page, 1);
		await expect(seat.getByTestId('sheet-nominated')).toHaveText('Seat 4, Seat 4');
		await closeSheet(page);
	}
);

test(
	'while the Bishop’s ability works, a nomination is recorded with a warning',
	{ tag: '@rule-check' },
	async ({ page }) => {
		// https://wiki.bloodontheclocktower.com/Bishop: only the Storyteller nominates. The app warns
		// and still records it, with the nominator the Storyteller picked (warn, never lock).
		await startGame(page);
		await trackNominations(page);
		const seat = await openSeat(page, 1);
		await seat.getByRole('button', { name: 'Choose' }).first().tap();
		const picker = page.getByRole('dialog', { name: 'Character for Seat 1' });
		await picker.getByText('Include characters not on the script').tap();
		await picker.getByRole('button', { name: /^Bishop(,|$)/ }).tap();
		await page
			.getByRole('dialog', { name: 'Alignment' })
			.getByRole('button', { name: 'Decide later' })
			.tap();
		await closeSheet(page);
		await page.getByTestId('seat').nth(2).getByTestId('nomination-marks').tap();
		const chooser = page.getByRole('dialog', { name: /^Who nominated Seat 3\s?\?$/ });
		await chooser.getByText('Seat 2', { exact: true }).tap();
		await expect(page.getByText('Only the Storyteller may nominate now.')).toBeVisible();
		const nominator = await openSeat(page, 2);
		await expect(nominator.getByTestId('sheet-nominated')).toHaveText('Seat 3');
		await closeSheet(page);
	}
);

test(
	'a nomination by a spent Golem warns, naming the Golem as a badge',
	{ tag: '@rule-check' },
	async ({ page }) => {
		// https://wiki.bloodontheclocktower.com/Golem: the Golem may nominate once per game. The app
		// warns and still records it (warn, never lock); the toast shows the Golem as a badge
		// (Trevor, 2026-11-02).
		await startGame(page);
		await trackNominations(page);
		const seat = await openSeat(page, 1);
		await seat.getByRole('button', { name: 'Choose' }).first().tap();
		const picker = page.getByRole('dialog', { name: 'Character for Seat 1' });
		await picker.getByText('Include characters not on the script').tap();
		await picker.getByRole('button', { name: /^Golem(,|$)/ }).tap();
		await closeSheet(page);
		// May Not Nominate marks the Golem's nomination spent.
		await putReminder(page, 'May Not Nominate', 1);
		// The off-script notes clear first, as only a few toasts show at once.
		await expect(page.locator('[data-scope="toast"][data-part="root"]')).toHaveCount(0);
		await nominate(page, 1, 3);
		const note = page
			.locator('[data-scope="toast"][data-part="description"]')
			.filter({ hasText: 'may not nominate again this game' });
		await expect(note).toHaveText(/That player \(\s*Golem\s*\) may not nominate again this game\./);
		await expect(note.getByText('Golem')).toBeVisible();
	}
);

test("players' History tells each day's nominations and executions, as the town saw them", async ({
	page
}) => {
	// Trevor, 2026-12-23, picked "One History tab": a player's pane tells the game so far, "what
	// the town was told". The board's Script is the players' screen, so it shows what a phone shows.
	await startGame(page);
	await trackNominations(page);
	await nominate(page, 1, 3);
	await page.getByRole('button', { name: 'Script', exact: true }).tap();
	const screen = page.getByRole('dialog', { name: 'Trouble Brewing' });
	await openTab(screen, 'History');
	const history = screen.getByTestId('player-history');
	await expect(history.getByRole('listitem').first()).toContainText(
		/Seat 3.*Nominated by\s*Seat 1.*Votes not set/
	);
	await expect(history.getByRole('button', { name: /^Night 1/ })).toBeVisible();

	// Picking a player leaves only what they were part of.
	await history.getByRole('combobox').tap();
	await page.getByRole('option', { name: 'Seat 5' }).tap();
	await page.keyboard.press('Escape');
	await expect(history.getByRole('listitem').first()).toHaveText('No changes');

	// A Storyteller who keeps it off phones (Trevor, 2026-12-18: "some storytellers don't
	// want this shown"): phones are not sent it, so players have no History.
	await page.keyboard.press('Escape');
	await expect(screen).toBeHidden();
	await storytellerSetting(page, 'Show History to players');
	await page.getByRole('button', { name: 'Script', exact: true }).tap();
	await openTab(screen, 'Night');
	await expect(screen.getByRole('tab', { name: 'History', exact: true })).toHaveCount(0);
	await expect(screen.getByTestId('player-history')).toHaveCount(0);
});
