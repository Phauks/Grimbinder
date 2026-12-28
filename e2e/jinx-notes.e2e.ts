import { clashText } from './main-game.ts';
import { libraryItem, openImport } from './library-actions.ts';
import { paneDay, closeStep } from './players.ts';
import { expect, test, type Page } from '@playwright/test';
import { pickScript, toBoard } from './new-game.ts';
import { leaveChecklist, nightStep, openWalkStep, walkThrough } from './night-step.ts';

// Every jinx shown where it matters (L107): when both characters of a jinx are in play, its own
// text shows on each one's night step and as a mark on each one's row in the day view.

const seatSheet = (page: Page) => page.locator('[data-scope="drawer"][data-part="content"]');

async function setCharacter(page: Page, seat: number, name: string) {
	await page.getByRole('button', { name: new RegExp(`^Seat ${seat}:`) }).tap();
	const sheet = seatSheet(page);
	await sheet.getByRole('button', { name: 'Choose' }).first().tap();
	await page
		.getByRole('dialog', { name: `Character for Seat ${seat}` })
		.getByRole('button', { name, exact: true })
		.tap();
	await page.keyboard.press('Escape');
	await expect(sheet).toBeHidden();
}

/**
 * A game on a custom script of `ids` (named `name`), with `seats` (character names) on seats
 * 1, 2 and so on.
 */
async function startGame(page: Page, name: string, ids: string[], seats: string[]) {
	await page.goto('/library');
	await openImport(page);
	const paste = page.getByRole('dialog', { name: 'Import', exact: true });
	await paste.getByLabel('Link or JSON').fill(JSON.stringify([{ id: '_meta', name }, ...ids]));
	await paste.getByRole('button', { name: 'Confirm' }).tap();
	await expect(libraryItem(page, name)).toBeVisible();

	await page.goto('/new-game');
	await pickScript(page, name);
	await page.getByRole('button', { name: 'Create game' }).tap();
	await toBoard(page);
	for (const [i, character] of seats.entries()) await setCharacter(page, i + 1, character);
}

const SPY_POPPY = ['cardcounter', 'pianoplayer', 'fogbank', 'peepingtom', 'outlaw'];

/** Opens a night step from the walk-through under the board. */
async function openStep(page: Page, title: string) {
	const strip = walkThrough(page);
	await expect(page.getByRole('list', { name: 'Reminder bank' })).toBeVisible();
	if (!(await strip.isVisible())) {
		await page
			.locator('[data-tray]')
			.getByRole('button', { name: /^(Start game|Run Night Order)$/ })
			.tap();
		const ask = page.getByRole('alertdialog', { name: 'Start the game?' });
		await expect(strip.or(ask)).toBeVisible();
		if (await ask.isVisible())
			await ask.getByRole('button', { name: 'Confirm', exact: true }).tap();
	}
	await leaveChecklist(page);
	const name = strip.locator('[data-walk-name]');
	await expect(name).toBeVisible();
	for (const way of ['Next step', 'Previous step']) {
		const button = strip.getByRole('button', { name: way });
		for (let i = 0; i < 30 && (await name.textContent()) !== title; i++) {
			if (await button.isDisabled()) break;
			await button.tap();
		}
	}
	await expect(name).toHaveText(title);
	await openWalkStep(page);
	const dialog = nightStep(page, title);
	await expect(dialog).toBeVisible();
	return dialog;
}

test("a jinx's text shows on both characters' night steps once both are in play", async ({
	page
}) => {
	const reason = clashText('peepingtom', 'fogbank');
	await startGame(page, 'Clash Steps', SPY_POPPY, ['Peeping Tom', 'Fog Bank']);

	for (const title of ['Fog Bank', 'Peeping Tom']) {
		const step = await openStep(page, title);
		const notes = step.getByTestId('step-jinxes');
		await expect(step.getByRole('heading', { name: 'Clashes', level: 3 })).toBeVisible();
		const note = notes.getByTestId('jinx-note');
		await expect(note).toHaveCount(1);
		// Both characters as one split badge (Trevor, 2026-11-02), each half its own button, then
		// the game's text as it is.
		await expect(note.locator('.pair .badge[data-character-id="peepingtom"]')).toHaveAttribute(
			'data-joined',
			'start'
		);
		await expect(note.locator('.pair .badge[data-character-id="fogbank"]')).toHaveAttribute(
			'data-joined',
			'end'
		);
		await expect(note.locator('.jinx-text')).toHaveText(reason);
		await page.screenshot({
			path: `test-results/jinx-step-${title.replace(' ', '-')}-${test.info().project.name}.png`
		});
		await closeStep(page, step);
	}
});

test('a night step shows no jinx while only one of the pair is in play', async ({ page }) => {
	// The Fog Bank is on the script but not in play.
	await startGame(page, 'Clash Steps', SPY_POPPY, ['Peeping Tom']);
	const step = await openStep(page, 'Peeping Tom');
	await expect(step.getByTestId('step-ability')).toBeVisible();
	await expect(step.getByTestId('step-jinxes')).toHaveCount(0);
});

// The day lists characters with something to do by day: the Gunfighter's shot, here jinxed with the
// Blood Brother.
test("the day view marks a jinxed character's row, and the mark opens the jinx", async ({
	page
}) => {
	const reason = clashText('bloodbrother', 'gunfighter');
	await startGame(
		page,
		'Clash Day',
		['cardcounter', 'pianoplayer', 'gunfighter', 'peepingtom', 'bloodbrother'],
		['Gunfighter', 'Blood Brother']
	);
	await paneDay(page);
	const day = page.getByTestId('pane-day');
	await expect(day).toBeVisible();

	const row = day.locator('li[data-character="gunfighter"]').first();
	const mark = row.getByTestId('jinx-mark');
	await expect(mark).toHaveAccessibleName('Clash with Blood Brother');
	await page.screenshot({ path: `test-results/jinx-day-row-${test.info().project.name}.png` });
	const before = await row.boundingBox();
	await mark.tap();
	const jinxes = page.getByRole('dialog', { name: 'Clashes' });
	const note = jinxes.getByTestId('jinx-note');
	await expect(note.locator('.pair .badge[data-character-id="bloodbrother"]')).toBeVisible();
	await expect(note.locator('.pair .badge[data-character-id="gunfighter"]')).toBeVisible();
	await expect(note.locator('.jinx-text')).toHaveText(reason);
	await page.screenshot({ path: `test-results/jinx-day-${test.info().project.name}.png` });
	await jinxes.getByRole('button', { name: 'Close' }).tap();
	await expect(jinxes).toBeHidden();
	// Opened in a dialog: the row never moved.
	expect(await row.boundingBox()).toEqual(before);
});

// A jinx that says only one can be in play shows the other as impossible when changing a seat's
// character (L100; Trevor: "show it as impossible if they try to click it in the selector"): the
// Taxidermist cannot create a Jinxed Coin. The Storyteller
// may still go ahead after a confirm (warn, never lock).
test('the character picker fades a character a jinx forbids, and asks before using it', async ({
	page
}) => {
	const reason = clashText('jinxedcoin', 'taxidermist');
	await startGame(
		page,
		'Clash Pick',
		['cardcounter', 'pianoplayer', 'jinxedcoin', 'taxidermist', 'outlaw'],
		['Taxidermist', 'Card Counter']
	);
	const open = async () => {
		await page.getByRole('button', { name: /^Seat 2:/ }).tap();
		await seatSheet(page).getByRole('button', { name: 'Seat actions' }).tap();
		await page.getByRole('button', { name: 'Change character' }).tap();
		const picker = page.getByRole('dialog', { name: 'Character for Seat 2' });
		await expect(picker).toBeVisible();
		return picker;
	};
	let picker = await open();
	const heretic = picker.getByRole('button', { name: 'Jinxed Coin, Clash', exact: true });
	await expect(heretic).toBeEnabled();
	await expect(picker.locator('.ring-row[data-type="outsider"][data-disabled]')).toHaveCount(1);
	await expect(picker.getByRole('button', { name: 'Piano Player', exact: true })).toBeVisible();
	await page.screenshot({ path: `test-results/jinx-pick-${test.info().project.name}.png` });

	// Tapped: the jinx, word for word, and Cancel keeps the Card Counter.
	await heretic.tap();
	const ask = page.getByRole('alertdialog', { name: 'Clash' });
	await expect(ask.getByTestId('jinx-note').locator('.jinx-text')).toHaveText(reason);
	await page.screenshot({ path: `test-results/jinx-pick-ask-${test.info().project.name}.png` });
	await ask.getByRole('button', { name: 'Cancel' }).tap();
	await expect(ask).toBeHidden();
	await page.keyboard.press('Escape');
	await expect(seatSheet(page)).toBeHidden();
	await expect(page.getByRole('button', { name: /^Seat 2:.*Card Counter/ })).toBeVisible();

	// Confirmed: the change goes ahead as usual.
	picker = await open();
	await picker.getByRole('button', { name: 'Jinxed Coin, Clash', exact: true }).tap();
	await ask.getByRole('button', { name: 'Confirm', exact: true }).tap();
	const change = page.getByRole('alertdialog', { name: 'Change character?' });
	await change.getByRole('button', { name: 'Confirm', exact: true }).tap();
	await expect(change).toBeHidden();
	await page.keyboard.press('Escape');
	await expect(seatSheet(page)).toBeHidden();
	await expect(page.getByRole('button', { name: /^Seat 2:.*Jinxed Coin/ })).toBeVisible();
});

// Players see every jinx on the script, whatever is in play: the Storyteller's player view
// (the board's Script button, the same component as /play) keeps Clashes open with no jinxed
// character in play, so whether it opens says nothing about which characters are in play.
test("the players' script shows its jinxes open with no jinxed character in play", async ({
	page
}) => {
	await startGame(page, 'Clash Sheet', SPY_POPPY, ['Card Counter', 'Piano Player']);
	await page.getByRole('button', { name: 'Script', exact: true }).tap();
	const sheet = page.getByRole('dialog', { name: 'Clash Sheet' });
	const jinxes = sheet.getByRole('button', { name: 'Clashes' });
	await expect(jinxes).toHaveAttribute('aria-expanded', 'true');
	await expect(sheet.locator('.jinx')).toContainText(clashText('peepingtom', 'fogbank'));
});

// Show to player from a seat lists the character's jinxes in effect in this game, both
// characters in play (Trevor, 2026-11-04), under its ability; none while only one is.
test('Show to player lists the jinx in effect on the character card', async ({ page }) => {
	await startGame(page, 'Clash Card', SPY_POPPY, ['Peeping Tom']);
	const showSeat = async (seat: number) => {
		await page.getByRole('button', { name: new RegExp(`^Seat ${seat}:`) }).tap();
		await seatSheet(page).getByRole('button', { name: 'Show to player' }).tap();
		const shown = page.locator('[data-testid="show-to-player"][open]');
		await expect(shown).toBeVisible();
		return shown;
	};
	let shown = await showSeat(1);
	await expect(shown.getByTestId('shown-character')).toBeVisible();
	await expect(shown.getByTestId('shown-jinxes')).toHaveCount(0);
	await page.keyboard.press('Escape');
	await page.keyboard.press('Escape');
	await expect(seatSheet(page)).toBeHidden();

	await setCharacter(page, 2, 'Fog Bank');
	shown = await showSeat(1);
	const jinxes = shown.getByTestId('shown-jinxes');
	await expect(jinxes.getByTestId('jinx-note')).toHaveCount(1);
	await expect(jinxes).toContainText(clashText('peepingtom', 'fogbank'));
});
