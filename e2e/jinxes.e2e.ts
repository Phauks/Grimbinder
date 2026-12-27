import { libraryItem, openImport } from './library-actions.ts';
import { startExecution, toDayOne } from './execution.ts';
import { paneDay, closePane, closeStep } from './players.ts';
import { expect, test, type Page } from '@playwright/test';
import { pickScript, toBoard } from './new-game.ts';
import { closeBin, putReminder, putRunReminder } from './reminder-bank.ts';
import { leaveChecklist, nightStep, openWalkStep, walkThrough } from './night-step.ts';

// Clashes on characters already built (L109): the Quack's ability that goes to a
// Henchman instead of the Storyteller, and the Taxidermist's jinxes with the Turncoat, Runaway Heiress and Village
// Idiot (each character's Related Clashes on the wiki).

/** A new game on a script added from pasted JSON, so both jinxed characters are on it. */
async function startGame(page: Page, name: string, ids: unknown[]) {
	await page.goto('/library');
	await openImport(page);
	const paste = page.getByRole('dialog', { name: 'Import', exact: true });
	await paste.getByLabel('Link or JSON').fill(JSON.stringify([{ id: '_meta', name }, ...ids]));
	await paste.getByRole('button', { name: 'Confirm' }).tap();
	await expect(libraryItem(page, name)).toBeVisible();
	await page.goto('/new');
	await pickScript(page, name);
	await page.getByRole('button', { name: 'Create game' }).tap();
	await toBoard(page);
}

async function closeSheet(page: Page) {
	await page.keyboard.press('Escape');
	await expect(page.locator('[data-scope="drawer"][data-part="content"]')).toBeHidden();
}

async function openSeat(page: Page, number: number) {
	await page.getByRole('button', { name: new RegExp(`^Seat ${number}:`) }).tap();
	const sheet = page.locator('[data-scope="drawer"][data-part="content"]');
	await expect(sheet.getByRole('button', { name: 'Edit player name' })).toBeVisible();
	return sheet;
}

async function choose(page: Page, number: number, name: string) {
	const sheet = await openSeat(page, number);
	await sheet.getByRole('button', { name: 'Choose' }).first().tap();
	await page
		.getByRole('dialog', { name: `Character for Seat ${number}` })
		.getByRole('button', { name, exact: true })
		.tap();
	await closeSheet(page);
}

const bankNight = (page: Page, name: 'Start game' | 'Run Night Order' | 'End night') =>
	page.locator('[data-tray]').getByRole('button', { name, exact: true });

/** The walk-through under the board, moved on to the step `title`. */
async function walkTo(page: Page, title: string) {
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
	const next = strip.getByRole('button', { name: 'Next step' });
	for (let i = 0; i < 30 && (await name.textContent()) !== title; i++) await next.tap();
	await expect(name).toHaveText(title);
	return strip;
}

/** The first night ends, then the day, with seat `executed` executed. */
async function toSecondNight(page: Page, executed: number, deathAsk?: string) {
	const first = await walkTo(page, 'Dusk');
	await first.getByRole('button', { name: 'Next step' }).tap();
	await bankNight(page, 'End night').tap();
	await page
		.getByRole('alertdialog', { name: 'End the night?' })
		.getByRole('button', { name: 'Confirm', exact: true })
		.tap();
	await closePane(page);
	const sheet = await openSeat(page, executed);
	await sheet.getByRole('combobox', { name: 'Status: Alive' }).tap();
	await page.getByRole('listbox').getByRole('option', { name: 'Executed' }).tap();
	await page
		.getByRole('alertdialog', { name: 'End the day?' })
		.getByRole('button', { name: 'Confirm', exact: true })
		.tap();
	// A death that places its player's reminder asks first (`deathAsk`, the Tailor's).
	if (deathAsk)
		await page
			.getByRole('alertdialog', { name: deathAsk })
			.getByRole('button', { name: 'Confirm', exact: true })
			.tap();
}

/** Opens a step from the walk-through by its name. */
async function openStep(page: Page, title: string) {
	await walkTo(page, title);
	await openWalkStep(page);
	const step = nightStep(page, title);
	await expect(step).toBeVisible();
	return step;
}

test("the Quack's Peeping Tom goes to a Henchman, who is shown it, not to the Storyteller", async ({
	page
}) => {
	test.slow();
	await startGame(page, 'Plague Peeping Tom', [
		'quack',
		'outlaw',
		'peepingtom',
		'apothecary',
		'cardcounter',
		'pianoplayer',
		'deputy',
		'folkhero'
	]);
	await choose(page, 1, 'Quack');
	await choose(page, 2, 'Outlaw');
	await choose(page, 3, 'Apothecary');
	await choose(page, 4, 'Piano Player');
	await toSecondNight(page, 1);

	const step = await openStep(page, 'Quack');
	const row = step.getByTestId('storyteller-ability');
	await expect(row).toContainText('None');
	await row.getByRole('button', { name: 'Choose' }).tap();
	await page
		.getByRole('dialog', { name: "Storyteller's ability" })
		.getByRole('button', { name: 'Peeping Tom', exact: true })
		.tap();
	// The jinx: a Henchman gains it instead, so only the living Henchman is offered.
	const minions = page.getByRole('dialog', { name: /^Gains the\s*Peeping Tom\s*ability$/ });
	await expect(minions.getByRole('listitem')).toHaveCount(1);
	await minions.getByRole('button', { name: /Apothecary/ }).tap();
	await expect(minions).toBeHidden();
	await expect(step.getByTestId('given-instead-note')).toContainText(
		/A\s+Henchman\s+gains\s+the\s+Peeping Tom\s+ability\s+instead,\s+and\s+learns\s+this\./
	);
	const given = step.getByTestId('given-instead');
	await expect(given).toContainText('Peeping Tom');
	await expect(given).toContainText('Seat 3');
	// The Henchman learns it: it can be shown to them.
	await expect(given.getByRole('button', { name: 'Show to player' })).toBeVisible();
	await closeStep(page, step);
	// Nothing on the board for the Storyteller.
	await expect(page.getByTestId('storyteller-ability-token')).toHaveCount(0);
});

test("the Taxidermist's Turncoat made from an evil player is not offered to turn good", async ({
	page
}) => {
	test.slow();
	await startGame(page, 'Pit Turncoat', [
		'taxidermist',
		'outlaw',
		'turncoat',
		'runawayheiress',
		'tumbleweed',
		'apothecary',
		'cardcounter',
		'pianoplayer',
		'deputy'
	]);
	await choose(page, 1, 'Taxidermist');
	await choose(page, 2, 'Outlaw');
	await choose(page, 3, 'Apothecary');
	await choose(page, 4, 'Card Counter');
	await choose(page, 5, 'Piano Player');
	await choose(page, 6, 'Tumbleweed');
	await toSecondNight(page, 5);

	const step = await openStep(page, 'Taxidermist');
	// The Runaway Heiress jinx: said on the step, as the Storyteller picks the player here.
	await expect(step.getByTestId('storyteller-picks-player')).toContainText(
		/Runaway Heiress\s*:\s+the\s+Storyteller\s+chooses\s+which\s+player\s+becomes\s+it\./
	);
	await step.getByTestId('change-character').getByRole('button', { name: 'Choose' }).tap();
	await page
		.getByRole('dialog', { name: 'Changes character' })
		.getByRole('button', { name: /Apothecary/ })
		.tap();
	const picker = page.getByRole('dialog', { name: 'Choose a character' });
	// The Tumbleweed jinx: one in play may still be made, with a spare token.
	await expect(picker.getByRole('button', { name: 'Tumbleweed', exact: true })).toBeVisible();
	await expect(picker.getByRole('button', { name: 'Outlaw', exact: true })).toHaveCount(0);
	await picker.getByRole('button', { name: 'Turncoat', exact: true }).tap();
	await expect(step.getByTestId('change-character')).toContainText('Turncoat');
	await closeStep(page, step);

	// A good player chooses the Turncoat: no offer to turn them good, by the jinx.
	await putReminder(page, 'Drunk', 4);
	await closeBin(page);
	await expect(page.getByRole('button', { name: /^Seat 4: .*1 reminder/ })).toBeVisible();
	await expect(page.getByRole('alertdialog', { name: /^Make this player/ })).toHaveCount(0);
	await expect(await openSeat(page, 3)).toContainText(/Outcast · Evil · Seat 3[\s\S]*Turncoat/);
});

// The Doomsday Train's jinxes (L112): a game end a jinx gives is offered with the jinx's own words
//.
test("the Grandchild executed with the Doomsday Train in play offers the end, in the jinx's words", async ({
	page
}) => {
	test.slow();
	await startGame(page, 'Levi Grandchild', [
		'doomsdaytrain',
		'godparent',
		'cardcounter',
		'pianoplayer',
		'apothecary',
		'barkeep'
	]);
	await choose(page, 1, 'Doomsday Train');
	await choose(page, 2, 'Godparent');
	await choose(page, 3, 'Card Counter');
	await putReminder(page, 'Grandchild', 3);
	await closeBin(page);
	const sheet = await openSeat(page, 3);
	await sheet.getByRole('combobox', { name: 'Status: Alive' }).tap();
	await page.getByRole('listbox').getByRole('option', { name: 'Executed' }).tap();
	const prompt = page.getByRole('alertdialog', { name: 'End game?' });
	const end = prompt.locator('[data-rule="marked-executed"]');
	await expect(end).toContainText('Evil wins');
	await expect(end.getByTestId('end-jinx')).toContainText(/Grandchild\s+dies\s+by\s+execution/);
	await expect(prompt.getByRole('combobox', { name: 'Winner' })).toContainText('Evil');
});

// The Doomsday Train's night choice (L112): each night after the first it chooses a player on a step
// of its own, before the partner's, and a chosen Retired Ranger acts without dying
//.
test('the Doomsday Train chooses the Retired Ranger at night, and the Retired Ranger acts without dying', async ({
	page
}) => {
	test.slow();
	await startGame(page, 'Levi Retired Ranger', [
		'doomsdaytrain',
		'retiredranger',
		'cardcounter',
		'pianoplayer',
		'apothecary',
		'barkeep'
	]);
	await choose(page, 1, 'Doomsday Train');
	await choose(page, 2, 'Retired Ranger');
	await choose(page, 3, 'Card Counter');
	await toSecondNight(page, 3);

	const step = await openStep(page, 'Doomsday Train');
	const row = step.getByTestId('jinx-choice');
	await expect(row).toContainText('None');
	await row.getByRole('button', { name: 'Choose' }).tap();
	const chooser = page.getByRole('dialog', { name: 'Doomsday Train chose' });
	// The executed Card Counter is faded, still choosable: the Storyteller decides.
	await expect(chooser.locator('button[data-misfit]')).toContainText(['Card Counter']);
	await chooser.getByRole('button', { name: /Retired Ranger/ }).tap();
	await expect(chooser).toBeHidden();
	await expect(row).toContainText('Retired Ranger');
	await expect(row.getByRole('button', { name: 'Change' })).toBeVisible();
	const chosen = /chosen by\s*Doomsday Train\s*,\s*uses their ability but doesn't die/;
	await expect(step.getByTestId('night-alerts')).toContainText(chosen);
	await closeStep(page, step);

	const sage = await openStep(page, 'Retired Ranger');
	await expect(sage.getByTestId('night-alerts')).toContainText(chosen);
});

/** The day sheet: Setup before the first night, Day N after it. */
async function openDay(page: Page) {
	await paneDay(page);
	const day = page.getByTestId('pane-day');
	await expect(day).toBeVisible();
	return day;
}

/** Turns on Settings › Last Orders › Track nominations, for the seats' nomination marks. */
async function trackNominations(page: Page) {
	await page.getByRole('button', { name: /^(Open menu|Menu)$/ }).tap();
	await page.getByRole('dialog').getByRole('button', { name: 'Settings' }).tap();
	const settings = page.getByRole('dialog', { name: 'Settings' });
	await settings
		.getByRole('navigation', { name: 'Settings sections' })
		.getByRole('button', { name: 'Last Orders' })
		.tap();
	await settings.getByText('Track nominations', { exact: true }).tap();
	await settings.getByRole('button', { name: 'Close' }).first().tap();
	await expect(settings).toBeHidden();
	// Nobody nominates before the first day (Trevor, 2026-12-23).
	await toDayOne(page);
}

/** Taps seat `number`'s nomination marks and picks `nominee`: a seat number or the Storyteller. */
async function nominate(page: Page, number: number, nominee: number | 'Storyteller') {
	await page
		.getByTestId('seat')
		.nth(number - 1)
		.getByTestId('nomination-marks')
		.tap();
	const chooser = page.getByRole('dialog', { name: `Who did Seat ${number} nominate?` });
	if (nominee === 'Storyteller') await chooser.getByTestId('choose-storyteller').tap();
	else await chooser.getByText(`Seat ${nominee}`, { exact: true }).tap();
	await expect(chooser).toBeHidden();
}

// The Stampede's jinx with the Saloon Owner (L112): during the riot the Saloon Owner may stop it, on the Stampede's
// own row of the day; with one Stampede alive, good wins
//.
test('the Saloon Owner stops the riot from the Stampede’s day row, and good wins with one Stampede', async ({
	page
}) => {
	test.slow();
	await startGame(page, 'Stampede Saloon Owner', [
		'stampede',
		'saloonowner',
		'cardcounter',
		'pianoplayer',
		'apothecary',
		'deputy'
	]);
	await choose(page, 1, 'Stampede');
	await choose(page, 2, 'Saloon Owner');
	await choose(page, 3, 'Card Counter');
	await putRunReminder(page, 'Day 3', 1);
	await closeBin(page);
	const day = await openDay(page);
	const row = day.locator('li[data-character="stampede"]').first();
	const stop = row.getByTestId('jinx-stop');
	await expect(stop).toContainText('Stopped by');
	await stop.tap();
	const ask = page.getByRole('alertdialog', {
		name: /^Did Saloon Owner .* stop the Stampede\s?\?$/
	});
	await expect(ask).toContainText(/has stopped the\s*Stampede/);
	await ask.getByRole('button', { name: 'Confirm', exact: true }).tap();
	const prompt = page.getByRole('alertdialog', { name: 'End game?' });
	const end = prompt.locator('[data-rule="partner-stops"]');
	await expect(end).toContainText('Good wins');
	await expect(end.getByTestId('end-jinx')).toContainText(/stop the riot/);
	await expect(prompt.getByRole('combobox', { name: 'Winner' })).toContainText('Good');
});

// The Stampede's jinx with the Sceptic (L112): during the riot a nominated Storyteller is voted on,
// and when not executed their nominator nominates again, with no warning; executed, the game
// ends.
test('during the riot a player who nominated the Storyteller nominates again, with no warning', async ({
	page
}) => {
	test.slow();
	await startGame(page, 'Stampede Sceptic', [
		'stampede',
		'sceptic',
		'cardcounter',
		'pianoplayer',
		'apothecary',
		'deputy'
	]);
	await choose(page, 1, 'Stampede');
	await choose(page, 3, 'Card Counter');
	await putRunReminder(page, 'Day 3', 1);
	await closeBin(page);
	await trackNominations(page);
	await nominate(page, 3, 'Storyteller');
	// The vote doesn't put the Storyteller to death: Seat 3 nominates again.
	await nominate(page, 3, 4);
	await expect(page.getByText('That player has already nominated today.')).toHaveCount(0);
	// About to die: executed from the bank's Execution, and the game ends.
	await startExecution(page);
	const ask = page.getByRole('alertdialog', { name: 'End the day?' });
	await ask.getByRole('combobox', { name: 'Execution' }).tap();
	await page.getByRole('option', { name: 'Storyteller', exact: true }).tap();
	await ask.getByRole('button', { name: 'Confirm', exact: true }).tap();
	const prompt = page.getByRole('alertdialog', { name: 'End game?' });
	await expect(prompt.locator('[data-rule="storyteller-executed"]')).toContainText('Evil wins');
});

// An announcement shows its character as the night strip does, big icon and name with no
// ability under it (Trevor, 2026-11-04), and what to announce in the row.
test('the Land Boss is announced on Day 1 as a named row without its ability', async ({ page }) => {
	test.slow();
	await startGame(page, 'Land Boss Announced', [
		'landboss',
		'outlaw',
		'cardcounter',
		'pianoplayer',
		'deputy'
	]);
	await choose(page, 1, 'Land Boss');
	await choose(page, 3, 'Outlaw');
	const first = await walkTo(page, 'Dusk');
	await first.getByRole('button', { name: 'Next step' }).tap();
	await bankNight(page, 'End night').tap();
	await page
		.getByRole('alertdialog', { name: 'End the night?' })
		.getByRole('button', { name: 'Confirm', exact: true })
		.tap();
	const day = page.getByTestId('pane-day');
	const vizier = day.getByTestId('announcements').locator('[data-character="landboss"]');
	await expect(vizier).toHaveCount(1);
	await expect(vizier.locator('.ring-row')).toBeVisible();
	await expect(vizier.locator('.ring-ability')).toHaveCount(0);
	await expect(vizier).toContainText('Land Boss');
	// Nobody dies on the first night, so Day 1 doesn't say so (Trevor, 2026-11-04).
	await expect(day.getByTestId('announcements')).not.toContainText('Nobody died');
});

// The Land Boss's jinxes (L115): with the Private Eye on the script the Land Boss isn't declared, and
// the Illusionist is immune to the Land Boss's execute now, warned beside it, never locked
//.
test("the Land Boss isn't declared with the Private Eye, and the Illusionist is out of their execute now", async ({
	page
}) => {
	test.slow();
	await startGame(page, 'Land Boss Illusionist', [
		'landboss',
		'privateeye',
		'illusionist',
		'outlaw',
		'cardcounter',
		'pianoplayer',
		'deputy'
	]);
	await choose(page, 1, 'Land Boss');
	await choose(page, 2, 'Illusionist');
	await choose(page, 3, 'Outlaw');
	await choose(page, 4, 'Card Counter');
	const first = await walkTo(page, 'Dusk');
	await first.getByRole('button', { name: 'Next step' }).tap();
	await bankNight(page, 'End night').tap();
	await page
		.getByRole('alertdialog', { name: 'End the night?' })
		.getByRole('button', { name: 'Confirm', exact: true })
		.tap();
	const day = page.getByTestId('pane-day');
	await expect(day.getByTestId('announcements')).toBeVisible();
	await expect(day.getByTestId('announcements').locator('[data-character="landboss"]')).toHaveCount(
		0
	);

	// The player is tapped on the board (Trevor, 2026-11-06); the Land Boss's Executed at once
	// opens the Execution sheet with them chosen.
	await startExecution(page);
	await page.locator('[data-testid="seat"][aria-label^="Seat 2:"]').tap();
	const ask = page.getByRole('alertdialog', { name: 'End the day?' });
	const now = ask.getByTestId('outcome-execute-now');
	await expect(now).toBeVisible();
	await expect(now).toContainText('Clash: kept from this player');
	await ask.getByRole('combobox', { name: 'Execution' }).tap();
	await page.getByRole('option', { name: /\bSeat 4\b/ }).tap();
	await expect(now).not.toContainText('Clash: kept from this player');
});

// The Land Boss wakes with the Intimidator, and a Land Boss the Distiller makes drunk learns it and
// still can't die by day: both said at the partner's night step (L115,
test("the Land Boss's jinxes with the Intimidator and the Distiller show at their night steps", async ({
	page
}) => {
	test.slow();
	await startGame(page, 'Land Boss Fear', [
		'landboss',
		'intimidator',
		'distiller',
		'cardcounter',
		'pianoplayer',
		'deputy',
		'outlaw'
	]);
	await choose(page, 1, 'Land Boss');
	await choose(page, 2, 'Intimidator');
	await choose(page, 3, 'Distiller');
	await choose(page, 4, 'Card Counter');
	await putRunReminder(page, 'Drunk 3', 1);
	await closeBin(page);

	const courtier = await openStep(page, 'Distiller');
	await expect(courtier.getByTestId('night-alerts')).toContainText(
		/Land Boss\s*,\s*learns\s+they\s+lost\s+their\s+ability,\s+which\s+still\s+protects\s+them/
	);
	await closeStep(page, courtier);

	const fear = await openStep(page, 'Intimidator');
	await expect(fear.getByTestId('night-alerts')).toContainText(
		/Land Boss\s*,\s*wakes\s+too\s+and\s+learns\s+the\s+choice/
	);
});

// Baby in the Basket's babysitting jinxes (L116):
// a Land Boss babysitting Baby in the Basket dies when executed, so the Execution sheet no longer says
// they survive.
test('a Land Boss babysitting Baby in the Basket is no longer saved from execution', async ({
	page
}) => {
	test.slow();
	await startGame(page, 'Babysitting Land Boss', [
		'babyinthebasket',
		'landboss',
		'apothecary',
		'cardcounter',
		'pianoplayer',
		'deputy'
	]);
	await choose(page, 1, 'Land Boss');
	await choose(page, 2, 'Apothecary');
	await choose(page, 3, 'Card Counter');
	const first = await walkTo(page, 'Dusk');
	await first.getByRole('button', { name: 'Next step' }).tap();
	await bankNight(page, 'End night').tap();
	await page
		.getByRole('alertdialog', { name: 'End the night?' })
		.getByRole('button', { name: 'Confirm', exact: true })
		.tap();
	const executeSeat1 = async () => {
		await startExecution(page);
		// Tapped on the board (Trevor, 2026-11-06); the Land Boss's save opens the sheet.
		await page.locator('[data-testid="seat"][aria-label^="Seat 1:"]').tap();
		const ask = page.getByRole('alertdialog', { name: 'End the day?' });
		await expect(ask).toBeVisible();
		return ask;
	};
	let ask = await executeSeat1();
	await expect(ask.getByTestId('execution-saved')).toContainText('does not die');
	await ask.getByRole('button', { name: 'Cancel' }).tap();
	await expect(ask).toBeHidden();

	await putReminder(page, 'Is The Beast', 1);
	await closeBin(page);
	await openDay(page);
	ask = await executeSeat1();
	await expect(ask.getByTestId('execution-saved')).not.toContainText('does not die');
});

// With the Illusionist alive, the Storyteller picks a Henchman to babysit Baby in the Basket: Is The
// Beast on anyone else is still placed, with a toast that its jinx says who carries it (L116).
test('with the Illusionist alive, Baby in the Basket’s Is The Beast on a non-Henchman warns', async ({
	page
}) => {
	test.slow();
	await startGame(page, 'Babysitting Illusionist', [
		'babyinthebasket',
		'illusionist',
		'apothecary',
		'cardcounter',
		'pianoplayer',
		'deputy'
	]);
	await choose(page, 1, 'Illusionist');
	await choose(page, 2, 'Apothecary');
	await choose(page, 3, 'Card Counter');
	await putReminder(page, 'Is The Beast', 3);
	await expect(page.getByText(/its jinx says who carries it/)).toBeVisible();
	await expect(await openSeat(page, 3)).toContainText('Is The Beast');
});

// The Blind Loyalty whose Friend is the Loner, registering as evil, learns they are evil (M41,
test('the Blind Loyalty made evil by the Loner learns they are evil', async ({ page }) => {
	test.slow();
	await startGame(page, 'Blind Loyalty Loner', [
		'blindloyalty',
		'loner',
		'outlaw',
		'cardcounter',
		'pianoplayer',
		'deputy'
	]);
	await choose(page, 1, 'Blind Loyalty');
	await choose(page, 2, 'Loner');
	await choose(page, 3, 'Outlaw');
	await putReminder(page, 'Friend', 2);
	const ask = page.getByRole('alertdialog', { name: 'Make this player evil?' });
	await ask.getByRole('button', { name: 'Confirm', exact: true }).tap();
	await expect(ask).toBeHidden();
	await closeBin(page);
	const step = await openStep(page, 'Blind Loyalty');
	await expect(step.getByTestId('night-alerts')).toContainText(/learns they are evil/);
});

// At the tea party a Beast who chooses Baby in the Basket also chooses a Henchman, and becomes that
// (L116).
test('the Tailor’s Beast who chooses Baby in the Basket also chooses a Henchman to become', async ({
	page
}) => {
	test.slow();
	await startGame(page, 'Babysitting Tailor', [
		'tailor',
		'babyinthebasket',
		'outlaw',
		'apothecary',
		'peepingtom',
		'cardcounter',
		'pianoplayer'
	]);
	await choose(page, 1, 'Tailor');
	await choose(page, 2, 'Card Counter');
	await choose(page, 3, 'Apothecary');
	await choose(page, 4, 'Outlaw');
	await toSecondNight(page, 1, 'Use the Tailor’s ability?');

	const step = await openStep(page, 'Tailor');
	await expect(step.getByTestId('also-becomes')).toContainText('also chooses a Henchman to become');
	const change = step.getByTestId('change-character');
	await change.getByRole('button', { name: 'Choose' }).tap();
	await page
		.getByRole('dialog', { name: 'Changes character' })
		.getByRole('button', { name: /Seat 4/ })
		.tap();
	await page
		.getByRole('dialog', { name: 'Choose a character' })
		.getByRole('button', { name: 'Baby in the Basket', exact: true })
		.tap();
	const minions = page.getByRole('dialog', { name: 'Also choose a Henchman' });
	await expect(minions.getByRole('button', { name: 'Outlaw', exact: true })).toHaveCount(0);
	await minions.getByRole('button', { name: 'Peeping Tom', exact: true }).tap();
	await expect(change).toContainText('Peeping Tom');
	await closePane(page);
	await expect(await openSeat(page, 4)).toContainText(/Henchman · Evil · Seat 4[\s\S]*Peeping Tom/);
});

// The Train Dispatcher who makes The Posse makes every evil player The Posse, said on the step first.
test('the Train Dispatcher who creates The Posse makes every evil player The Posse', async ({
	page
}) => {
	test.slow();
	await startGame(page, 'Train Dispatcher The Posse', [
		'traindispatcher',
		'theposse',
		'outlaw',
		'apothecary',
		'cardcounter',
		'pianoplayer',
		'deputy'
	]);
	await choose(page, 1, 'Train Dispatcher');
	await choose(page, 2, 'Outlaw');
	await choose(page, 3, 'Apothecary');
	await choose(page, 4, 'Card Counter');

	const step = await openStep(page, 'Train Dispatcher');
	await expect(step.getByTestId('all-evil-become')).toContainText(
		/The Posse\s*:\s+if\s+created,\s+every\s+evil\s+player\s+becomes\s+it\./
	);
	await step.getByTestId('change-character').getByRole('button', { name: 'Choose' }).tap();
	await page
		.getByRole('dialog', { name: 'Changes character' })
		.getByRole('button', { name: /Outlaw/ })
		.tap();
	await page
		.getByRole('dialog', { name: 'Choose a character' })
		.getByRole('button', { name: 'The Posse', exact: true })
		.tap();
	const made = step.getByTestId('change-character');
	await expect(made.getByRole('button', { name: 'Show to player' })).toHaveCount(2);
	await closeStep(page, step);
	await expect(await openSeat(page, 3)).toContainText(/Beast · Evil · Seat 3[\s\S]*The Posse/);
});

// With the Illusionist in play, Beast info shows The Posse the good players but not the Illusionist.
test('Beast info with The Posse and the Illusionist shows the good players, not the Illusionist', async ({
	page
}) => {
	test.slow();
	await startGame(page, 'The Posse Illusionist', [
		'theposse',
		'illusionist',
		'cardcounter',
		'pianoplayer',
		'deputy',
		'sheriff',
		'outlaw'
	]);
	await choose(page, 1, 'The Posse');
	await choose(page, 2, 'The Posse');
	await choose(page, 3, 'The Posse');
	await choose(page, 4, 'The Posse');
	await choose(page, 5, 'Illusionist');
	await choose(page, 6, 'Card Counter');
	await choose(page, 7, 'Piano Player');

	const info = await openStep(page, 'Beast info');
	const good = info.locator('[data-testid="evil-info-card"][data-row="good"]');
	await expect(good).toContainText('These players are good');
	await expect(good).toContainText('Seat 6');
	await expect(good).toContainText('Seat 7');
	await expect(good).not.toContainText('Seat 5');
	await expect(good).toContainText(/wake the Beast players in separate groups/);
	const minions = info.locator('[data-testid="evil-info-card"][data-row="minions"]');
	await expect(minions).not.toContainText('Seat 5');
});

// A summoned Wagon Master beside a Henchman: their other neighbour becomes an evil Henchman.
test('a summoned Wagon Master makes their other neighbour an evil Henchman', async ({ page }) => {
	test.slow();
	await startGame(page, 'Rainmaker Typhon', [
		'rainmaker',
		'wagonmaster',
		'apothecary',
		'peepingtom',
		'cardcounter',
		'pianoplayer',
		'deputy'
	]);
	await choose(page, 1, 'Rainmaker');
	await choose(page, 2, 'Apothecary');
	await choose(page, 3, 'Card Counter');
	await choose(page, 4, 'Piano Player');
	await putRunReminder(page, 'Night 3', 1);
	await closeBin(page);

	const step = await openStep(page, 'Rainmaker');
	await expect(step.getByTestId('neighbour-becomes')).toContainText(
		/Wagon Master\s*:\s+if\s+created,\s+they\s+must\s+neighbour\s+a\s+Henchman,\s+and\s+their\s+other\s+neighbour\s+becomes\s+an\s+evil\s+one\./
	);
	await step.getByTestId('change-character').getByRole('button', { name: 'Choose' }).tap();
	await page
		.getByRole('dialog', { name: 'Becomes the Beast' })
		.getByRole('button', { name: /Card Counter/ })
		.tap();
	await page
		.getByRole('dialog', { name: 'Choose a Beast' })
		.getByRole('button', { name: 'Wagon Master', exact: true })
		.tap();
	const minions = page.getByRole('dialog', { name: 'Neighbour becomes a Henchman' });
	await expect(minions.getByRole('button', { name: 'Apothecary', exact: true })).toHaveCount(0);
	await minions.getByRole('button', { name: 'Peeping Tom', exact: true }).tap();
	await expect(step.getByTestId('change-character')).toContainText('Peeping Tom');
	await closeStep(page, step);
	await expect(await openSeat(page, 4)).toContainText(/Henchman · Evil · Seat 4[\s\S]*Peeping Tom/);
});

// A second living Beast summoned with the Taxidermist on the script: deaths tonight are arbitrary.
test('the Rainmaker who makes a second living Beast is told deaths are arbitrary', async ({
	page
}) => {
	test.slow();
	await startGame(page, 'Rainmaker Taxidermist', [
		'rainmaker',
		'taxidermist',
		'outlaw',
		'bodyhopper',
		'cardcounter',
		'pianoplayer',
		'deputy'
	]);
	await choose(page, 1, 'Rainmaker');
	await choose(page, 2, 'Outlaw');
	await choose(page, 3, 'Card Counter');
	await putRunReminder(page, 'Night 3', 1);
	await closeBin(page);

	const step = await openStep(page, 'Rainmaker');
	const line = step.getByTestId('arbitrary-deaths');
	await expect(line).toHaveText(
		/If\s+this\s+makes\s+a\s+second\s+living\s+Beast,\s+deaths\s+tonight\s+are\s+arbitrary\./
	);
	await step.getByTestId('change-character').getByRole('button', { name: 'Choose' }).tap();
	await page
		.getByRole('dialog', { name: 'Becomes the Beast' })
		.getByRole('button', { name: /Card Counter/ })
		.tap();
	await page
		.getByRole('dialog', { name: 'Choose a Beast' })
		.getByRole('button', { name: 'Body Hopper', exact: true })
		.tap();
	await expect(line).toHaveText(
		/A\s+second\s+living\s+Beast:\s+deaths\s+tonight\s+are\s+arbitrary\./
	);
	await expect(line).toHaveAttribute('role', 'alert');
});

// The Assayer with the Rainmaker ability (L121): on Night 3 the gained ability
// runs at the Rainmaker's step; they choose the Beast, the Storyteller the player.
test('the Assayer-Summoner chooses the Beast on Night 3, the Storyteller the player', async ({
	page
}) => {
	test.slow();
	await startGame(page, 'Assayer Rainmaker', [
		'assayer',
		'rainmaker',
		'outlaw',
		'apothecary',
		'cardcounter',
		'pianoplayer',
		'deputy'
	]);
	await choose(page, 1, 'Assayer');
	await choose(page, 2, 'Apothecary');
	await choose(page, 3, 'Card Counter');
	await choose(page, 4, 'Piano Player');
	// The Assayer's Henchman ability, from Gain ability: still the good Assayer.
	const alchemist = await openSeat(page, 1);
	await alchemist.getByRole('button', { name: 'Seat actions' }).tap();
	await page.getByRole('dialog').getByRole('button', { name: 'Gain ability…' }).last().tap();
	await page
		.getByRole('dialog', { name: 'Gain ability' })
		.getByRole('button', { name: 'Assayer ability' })
		.tap();
	await page
		.getByRole('dialog', { name: 'Ability Seat 1 gains' })
		.getByRole('button', { name: 'Rainmaker', exact: true })
		.tap();
	await page.keyboard.press('Escape');
	await expect(alchemist).toContainText(/Citizen · Good · Seat 1[\s\S]*Assayer/);
	await closeSheet(page);
	await putRunReminder(page, 'Night 3', 1);
	await closeBin(page);

	// The Assayer's own step first, then the step for the Rainmaker ability they hold.
	const strip = await walkTo(page, 'Assayer');
	await leaveChecklist(page);
	const name = strip.locator('[data-walk-name]');
	const next = strip.getByRole('button', { name: 'Next step' });
	await next.tap();
	for (let i = 0; i < 30 && (await name.textContent()) !== 'Assayer'; i++) await next.tap();
	await expect(name).toHaveText('Assayer');
	await openWalkStep(page);
	const step = nightStep(page, 'Assayer');
	await expect(step.getByTestId('picks-character-only')).toContainText(
		/Assayer\s+has\s+this\s+ability:\s+they\s+choose\s+only\s+the\s+character,\s+the\s+Storyteller\s+chooses\s+which\s+player\./
	);
	await step.getByTestId('change-character').getByRole('button', { name: 'Choose' }).tap();
	await page
		.getByRole('dialog', { name: 'Becomes the Beast' })
		.getByRole('button', { name: /Card Counter/ })
		.tap();
	await page
		.getByRole('dialog', { name: 'Choose a Beast' })
		.getByRole('button', { name: 'Outlaw', exact: true })
		.tap();
	await expect(step.getByTestId('change-character')).toContainText('Outlaw');
	await closeStep(page, step);
	await expect(await openSeat(page, 3)).toContainText(/Beast · Evil · Seat 3[\s\S]*Outlaw/);
});

// On its Night 2 the Rainmaker may make only a Rattlesnake; with the Fog Bank alive the
// Storyteller chooses the player.
test('the Rainmaker may summon only a Rattlesnake a night early', async ({ page }) => {
	test.slow();
	await startGame(page, 'Rainmaker Rattlesnake', [
		'rainmaker',
		'rattlesnake',
		'outlaw',
		'fogbank',
		'cardcounter',
		'pianoplayer',
		'deputy'
	]);
	await choose(page, 1, 'Rainmaker');
	await choose(page, 2, 'Fog Bank');
	await choose(page, 3, 'Card Counter');
	await putRunReminder(page, 'Night 2', 1);
	await closeBin(page);

	const step = await openStep(page, 'Rainmaker');
	await expect(step.getByTestId('early-only')).toContainText(
		/Tonight\s+only\s*Rattlesnake\s*may\s+be\s+made,\s+a\s+night\s+early\./
	);
	await expect(step.getByTestId('storyteller-picks-now')).toContainText(
		/Fog Bank\s+is\s+alive:\s+the\s+Storyteller\s+chooses\s+which\s+player,\s+only\s+the\s+character\s+is\s+chosen\s+here\./
	);
	await step.getByTestId('change-character').getByRole('button', { name: 'Choose' }).tap();
	await page
		.getByRole('dialog', { name: 'Becomes the Beast' })
		.getByRole('button', { name: /Card Counter/ })
		.tap();
	const demons = page.getByRole('dialog', { name: 'Choose a Beast' });
	await expect(demons.getByRole('button', { name: 'Outlaw', exact: true })).toHaveCount(0);
	await demons.getByRole('button', { name: 'Rattlesnake', exact: true }).tap();
	await expect(step.getByTestId('change-character')).toContainText('Rattlesnake');
});

// The Train Dispatcher who changes the living Rainmaker gives the Storyteller the Rainmaker ability.
test('the Train Dispatcher who removes the Rainmaker gives the Storyteller its ability', async ({
	page
}) => {
	test.slow();
	await startGame(page, 'Rainmaker Train Dispatcher', [
		'rainmaker',
		'traindispatcher',
		'apothecary',
		'outlaw',
		'cardcounter',
		'pianoplayer',
		'deputy'
	]);
	await choose(page, 1, 'Rainmaker');
	await choose(page, 2, 'Train Dispatcher');
	await choose(page, 3, 'Card Counter');

	const step = await openStep(page, 'Train Dispatcher');
	await expect(step.getByTestId('storyteller-gains')).toContainText(
		/Rainmaker\s*:\s+if\s+its\s+living\s+player\s+changes\s+character,\s+the\s+Storyteller\s+has\s+its\s+ability\./
	);
	await step.getByTestId('change-character').getByRole('button', { name: 'Choose' }).tap();
	await page
		.getByRole('dialog', { name: 'Changes character' })
		.getByRole('button', { name: /Rainmaker/ })
		.tap();
	await page
		.getByRole('dialog', { name: 'Choose a character' })
		.getByRole('button', { name: 'Apothecary', exact: true })
		.tap();
	await expect(step.getByTestId('change-character')).toContainText('Apothecary');
	await closeStep(page, step);
	// The Rainmaker's step, now the Storyteller's: before the Train Dispatcher's on the first night.
	const strip = walkThrough(page);
	await leaveChecklist(page);
	const name = strip.locator('[data-walk-name]');
	const back = strip.getByRole('button', { name: 'Previous step' });
	for (let i = 0; i < 10 && (await name.textContent()) !== 'Rainmaker'; i++) await back.tap();
	await expect(name).toHaveText('Rainmaker');
	await openWalkStep(page);
	const summoner = nightStep(page, 'Rainmaker');
	await expect(summoner.getByTestId('step-who')).toHaveText('Storyteller');
});

// While the Illusionist is alive, the Beast doesn't know which neighbour is the Patsy
//.
test('Beast info with the Illusionist alive leaves the Patsy out of the Henchmen', async ({
	page
}) => {
	test.slow();
	await startGame(page, 'Illusionist Patsy', [
		'illusionist',
		'patsy',
		'cardcounter',
		'pianoplayer',
		'deputy',
		'sheriff',
		'barkeep',
		'outlaw'
	]);
	// Seven players, so the first night has Beast info.
	await choose(page, 1, 'Outlaw');
	await choose(page, 2, 'Card Counter');
	await choose(page, 3, 'Illusionist');
	await choose(page, 4, 'Piano Player');
	await choose(page, 5, 'Deputy');
	await choose(page, 6, 'Sheriff');
	await choose(page, 7, 'Barkeep');
	await putReminder(page, 'Is The Patsy', 2);
	const ask = page.getByRole('alertdialog');
	if (await ask.isVisible()) await ask.getByRole('button', { name: 'Confirm', exact: true }).tap();
	await closeBin(page);

	const info = await openStep(page, 'Beast info');
	const minions = info.locator('[data-testid="evil-info-card"][data-row="minions"]');
	await expect(minions).not.toContainText('Seat 2');
	await expect(minions).toContainText(/the\s+Beast\s+doesn’t\s+learn\s+which\s+neighbour/);
});

// A custom script's own jinx (M44): its custom Lamplighter's entry says that if the Black Lace would
// poison the Lamplighter, the Storyteller chooses another player, so the Black Lace's first-night step
// says so for the Lamplighter's player. The Lamplighter is invented for this test; the House Exceptions's
// rule for a pair is the script's own.
test('a custom jinx has the Black Lace step say the Storyteller chooses another player', async ({
	page
}) => {
	test.slow();
	const lamplighter = {
		id: 'lamplighter',
		name: 'Lamplighter',
		team: 'townsfolk',
		ability: 'Each night, choose a player: you learn whether they woke tonight.',
		jinxes: [
			{
				id: 'blacklace',
				reason:
					'If the Black Lace would poison the Lamplighter, the Storyteller chooses another player.',
				rules: { storytellerChooses: { who: 'partner', what: 'another-player' } }
			}
		]
	};
	await startGame(page, 'Lamplighter Black Lace', [
		lamplighter,
		'blacklace',
		'outlaw',
		'cardcounter',
		'pianoplayer',
		'deputy'
	]);
	await choose(page, 1, 'Lamplighter');
	await choose(page, 2, 'Black Lace');
	await choose(page, 3, 'Outlaw');
	const step = await openStep(page, 'Black Lace');
	await expect(step.getByTestId('night-alerts')).toContainText(
		/Lamplighter\s*,\s*if\s*Black Lace\s*chooses them, the Storyteller chooses another player instead/
	);
});

// M46's general givenInstead: a script's own jinx sends the Quack's ability for its
// Hexer to up to two players, who each become a Citizen instead (the Railroad Tycoon's shape, reused).
// The Hexer is invented for this test; the House Exceptions's rule for a pair is the script's own
//.
test('a custom Quack jinx makes up to two players Citizens instead', async ({ page }) => {
	test.slow();
	const plagueDoctor = {
		id: 'quack',
		jinxes: [
			{
				id: 'hexer',
				reason:
					'If the Storyteller would gain the Hexer ability, up to two players become Citizens instead.',
				rules: { givenInstead: { instead: 'becomes', type: 'townsfolk', upTo: 2 } }
			}
		]
	};
	const hexer = {
		id: 'hexer',
		name: 'Hexer',
		team: 'minion',
		ability: 'Each night, choose a player: they feel uneasy.'
	};
	await startGame(page, 'Plague Hexer', [
		plagueDoctor,
		hexer,
		'outlaw',
		'apothecary',
		'cardcounter',
		'pianoplayer',
		'deputy',
		'folkhero',
		'sheriff'
	]);
	await choose(page, 1, 'Quack');
	await choose(page, 2, 'Outlaw');
	await choose(page, 3, 'Apothecary');
	await choose(page, 4, 'Folk Hero');
	await toSecondNight(page, 1);

	const step = await openStep(page, 'Quack');
	const row = step.getByTestId('storyteller-ability');
	await row.getByRole('button', { name: 'Choose' }).tap();
	await page
		.getByRole('dialog', { name: "Storyteller's ability" })
		.getByRole('button', { name: 'Hexer', exact: true })
		.tap();
	// A player, then the Citizen they become, not in play.
	const seats = page.getByRole('dialog', { name: 'Becomes a Citizen' });
	await seats.getByRole('button', { name: /Folk Hero/ }).tap();
	const townsfolk = page.getByRole('dialog', { name: 'Choose a Citizen' });
	await expect(townsfolk.getByRole('button', { name: 'Piano Player', exact: true })).toBeVisible();
	await expect(townsfolk.getByRole('button', { name: 'Folk Hero', exact: true })).toHaveCount(0);
	await townsfolk.getByRole('button', { name: 'Deputy', exact: true }).tap();
	await expect(townsfolk).toBeHidden();
	const given = step.getByTestId('given-instead');
	await expect(given).toContainText('Deputy');
	await expect(given).toContainText('Seat 4');
	await expect(step.getByTestId('given-instead-note')).toContainText(
		/Up\s+to\s+two\s+players\s+become\s+Citizens\s+instead\./
	);
	// One more may become one.
	await given.getByRole('button', { name: 'Choose' }).tap();
	await seats.getByRole('button', { name: /Apothecary/ }).tap();
	await townsfolk.getByRole('button', { name: 'Card Counter', exact: true }).tap();
	await expect(given).toContainText('Card Counter');
	await expect(given.getByRole('button', { name: 'Choose' })).toHaveCount(0);
	// Nothing on the board for the Storyteller.
	await expect(page.getByTestId('storyteller-ability-token')).toHaveCount(0);
});
