import { TABLE_READERS } from '../src/lib/core/data/ruleset/table-kinds.ts';
import { openTab } from './tabs.ts';
import { paneDay } from './players.ts';
import { expectInRoom } from './player-status.ts';
import { readFile } from 'node:fs/promises';
import { expect, test, type Locator, type Page } from '@playwright/test';
import {
	addPlayers,
	chooseCollection,
	chooseGame,
	chooseRulesOnSetup,
	chooseScript,
	createGame,
	modesAndRules,
	openCustomSheet,
	openModesAndRules,
	pickModes,
	openGameInfo,
	pickScript,
	toBoard,
	chooseCustom
} from './new-game.ts';
import { BOTC_VERSION, openSettingsDialog } from './shell.ts';
import { openCogSettings } from './player-name.ts';
import { savesSettled, trackSaves } from './saves.ts';
import { touchDrag } from './touch.ts';
import { pickNumber } from './number-select.ts';
import { withMotion } from './motion.ts';
import { buildBag, openStep, setPlayers } from './bag-steps.ts';

/**
 * Game modes on New game (Trevor, 2026-10-17): choose a mode, inspect every part of it, and
 * restrict characters. Whale Buffet's rules: https://whalebuffet.com/.
 */
const modesPanel = (page: Page) => page.getByRole('main');

/**
 * Plays a game in this one game mode, picked alone in New game's Modes and rules dialog
 * (Trevor, 2026-12-17); Standard is none picked.
 */
async function chooseMode(page: Page, name: string) {
	await pickModes(page, ...(name === 'Standard' ? [] : [betaName(name)]));
	await expect(modesAndRules(page)).toContainText(name);
}

/** Every mode but Standard is marked Beta where it is picked (Trevor, 2026-12-16). */
function betaName(name: string) {
	return name === 'Standard' ? name : `${name} (Beta)`;
}

/** Inspects a picked or unpicked mode or rule from the Modes and rules dialog. */
async function inspectPick(page: Page, name: string): Promise<Locator> {
	const picks = await openModesAndRules(page);
	await picks
		.getByRole('button', { name: `Inspect ${name}` })
		.first()
		.tap();
	const dialog = page.getByRole('dialog', { name });
	await expect(dialog).toBeVisible();
	return dialog;
}

/** Character selection's Special rules sheet for a new Standard game (Trevor, 2026-10-29). */
async function openRulesOnSetup(page: Page) {
	await page.goto('/new');
	await modesPanel(page).getByRole('button', { name: 'Create game' }).tap();
	await expect(page).toHaveURL(/\/setup$/);
	await page.getByTestId('setup-special-rules').tap();
	const dialog = page.getByRole('dialog', { name: 'Special rules' });
	await expect(dialog).toBeVisible();
	return dialog;
}

async function noSidewaysScroll(page: Page) {
	const overflow = await page.evaluate(
		() => document.documentElement.scrollWidth - document.documentElement.clientWidth
	);
	expect(overflow).toBeLessThanOrEqual(0);
}

test('New game is one screen: Standard by default, a mode fills in its About and settings', async ({
	page
}) => {
	await page.goto('/new');
	await expect(modesAndRules(page)).toHaveText(/^\s*Standard\s*0$/);
	await expect(page.getByRole('tab')).toHaveCount(0);
	// Trevor, 2026-12-16: "mark alternative (non-standard) game modes as Beta". Standard is
	// what no mode picked means, so it has no switch of its own.
	const picks = await openModesAndRules(page);
	const modes = picks.getByTestId('game-modes');
	await expect(
		modes.getByRole('checkbox', { name: 'Sushi Buffet (Beta)', includeHidden: true })
	).toBeVisible();
	await expect(modes.getByRole('checkbox', { name: /^Standard/, includeHidden: true })).toHaveCount(
		0
	);
	await picks.getByRole('button', { name: 'Close' }).tap();
	// Standard has its About too, crediting The Pandemonium Institute (Trevor, 2026-10-18).
	const modeAbout = page.getByTestId('mode-about');
	await expect(modeAbout.getByTestId('inspect-authors')).toHaveText(
		'The Pandemonium Institute · bloodontheclocktower.com'
	);
	// Trevor's own wording (2026-10-19), so it shows without our own wording on.
	await expect(modeAbout.getByTestId('inspect-about')).toHaveText(
		'Normal rules for Blood on the Clocktower'
	);
	// Standard's count is Character selection's (Trevor, 2026-10-28); a mode keeps its own.
	await expect(page.getByTestId('player-count')).toHaveCount(0);
	// Game mode (with its About) and Script share the page's one section header (Trevor,
	// 2026-10-19), each a card (Trevor, 2026-12-17).
	const headings = (names: string[]) =>
		Promise.all(
			names.map((name) =>
				expect(modesPanel(page).getByRole('heading', { level: 2, name, exact: true })).toBeVisible()
			)
		);
	await headings(['Modes and rules', 'Script']);
	await chooseMode(page, 'Whale Buffet');
	await expect(page.getByTestId('mode-about')).toBeVisible();
	await expect(page.getByTestId('player-count')).toHaveCount(1);
	await headings(['Modes and rules', 'Game mode settings', 'Script']);
	await chooseMode(page, 'Standard');
	await expect(modeAbout.getByTestId('inspect-authors')).toHaveText(
		'The Pandemonium Institute · bloodontheclocktower.com'
	);
	await page.getByRole('button', { name: 'Create game' }).tap();
	await toBoard(page);
});

test('on a phone a swipe over the script preview scrolls the page, and every script has its name', async ({
	page
}) => {
	// Trevor, 2026-12-18: "Couldn't scroll through page on the script preview", and
	// "Collection was missing names for scripts".
	await page.setViewportSize({ width: 390, height: 844 });
	await page.goto('/new');
	await chooseCollection(page, 'First games');
	const list = page.getByTestId('script-list');
	await expect(list).toContainText('Trouble with Violets');
	await expect(list).not.toContainText('136');
	await chooseScript(page, 'Trouble with Violets');
	const preview = page.getByTestId('script-preview');
	await expect(preview.getByRole('heading', { name: 'Trouble with Violets' })).toBeVisible();
	// Swipes up over the preview reach the foot of the page.
	await preview.scrollIntoViewIfNeeded();
	const bottom = await page.evaluate(() => document.scrollingElement!.scrollHeight - innerHeight);
	await expect(async () => {
		await touchDrag(page, { x: 195, y: 700 }, { x: 195, y: 200 });
		expect(await page.evaluate(() => scrollY)).toBeGreaterThanOrEqual(bottom - 1);
	}).toPass({ timeout: 20_000 });
});

test('on a computer only the script preview scrolls when the settings fit the window', async ({
	page
}) => {
	// Trevor, 2026-12-16: the page grew to the preview's height and showed a second scrollbar.
	// A window tall enough for every settings card (Game, Host, Players, Visibility, Game mode,
	// Script; 2026-12-18), with the Game card's Category, games list and Version (2026-12-18),
	// the Players card's Room and the Script card's Collections or Custom (2026-12-22).
	await page.setViewportSize({ width: 3024, height: 2100 });
	await page.goto('/new');
	const preview = page.getByTestId('script-preview');
	await expect(preview.getByRole('listitem').first()).toBeVisible();
	const sizes = await page.evaluate(() => {
		// The preview's card scrolls under its heading (Trevor, 2026-12-17: cards).
		const body = document.querySelector<HTMLElement>(
			'[data-testid="script-preview"] section > .body'
		)!;
		const doc = document.scrollingElement!;
		return {
			page: doc.scrollHeight - doc.clientHeight,
			preview: body.scrollHeight - body.clientHeight
		};
	});
	expect(sizes.page).toBeLessThanOrEqual(0);
	expect(sizes.preview).toBeGreaterThan(0);
});

// Modes and special rules are one framework: any number stack, and a part two of them set
// differently is a conflict, shown, never blocking (Trevor, 2026-12-17: "allow stacking rules
// until there is potential unavoidable overlap, and show storytellers the conflicts"; one
// button and one dialog, option A).
test('modes and rules stack on New game, which shows their conflicts', async ({ page }) => {
	await page.goto('/new');
	const line = modesPanel(page).getByTestId('modes-conflicts');
	// The line is kept, so nothing moves when a conflict shows.
	await expect(line).toBeHidden();
	// Measured from the panel's own top: the cards above it may still be loading.
	const top = async () =>
		(await modesPanel(page).getByTestId('mode-about').boundingBox())!.y -
		(await modesPanel(page).boundingBox())!.y;
	const before = await top();
	await pickModes(page, 'Sushi Buffet (Beta)', 'Whale Buffet (Beta)');
	await expect(modesAndRules(page)).toHaveText(/^\s*Sushi Buffet, Whale Buffet\s*2$/);
	await expect(line).toBeVisible();
	await expect(line).toContainText(/conflicts: Sushi Buffet and Whale Buffet both change “[^”]+”/);
	expect(await top()).toBeCloseTo(before, 0);
	// The first mode is the game's: its About and settings show.
	await expect(
		modesPanel(page).getByTestId('mode-about').getByTestId('inspect-about')
	).toContainText('three drafted characters');
	// The dialog lists the conflicts first, each side with its own switch.
	const picks = await openModesAndRules(page);
	const conflicts = picks.getByTestId('rule-conflicts');
	await expect(conflicts.first()).toContainText('Both change');
	const whale = conflicts
		.first()
		.getByRole('checkbox', { name: 'Whale Buffet (Beta)', includeHidden: true });
	await expect(whale.first()).toBeChecked();
	const conflictsBox = await conflicts.first().boundingBox();
	const modesBox = await picks.getByTestId('game-modes').boundingBox();
	expect(conflictsBox!.y).toBeLessThan(modesBox!.y);
	// A special rule stacks with them.
	await picks.getByTestId('special-rules').getByText('Binary Supernovae', { exact: true }).tap();
	await picks.getByRole('button', { name: 'Close' }).tap();
	await expect(modesAndRules(page)).toHaveText(
		/^\s*Sushi Buffet, Whale Buffet, Binary Supernovae\s*3$/
	);
	// The game keeps every pick: Character selection lists the same conflicts.
	await modesPanel(page).getByRole('button', { name: 'Create game' }).tap();
	await expect(page).toHaveURL(/\/setup$/);
	await page.getByTestId('setup-special-rules').tap();
	const rules = page.getByRole('dialog', { name: 'Special rules' });
	await expect(rules.getByTestId('rule-conflicts').first()).toContainText(
		'Game mode: Whale Buffet'
	);
	await expect(
		rules.getByTestId('special-rules').getByRole('checkbox', {
			name: 'Binary Supernovae',
			includeHidden: true
		})
	).toBeChecked();
	await noSidewaysScroll(page);
});

test('a mode’s own settings sit under Game mode settings, each with its description', async ({
	page
}) => {
	// Trevor, 2026-10-19: a Game mode settings header beneath About and before the setup sheet,
	// holding every mode setting (Role Recycling, Restricted characters), each described.
	await page.goto('/new');
	await expect(page.getByTestId('mode-settings')).toHaveCount(0);
	await chooseMode(page, 'Sushi Buffet');
	const settings = page.getByTestId('mode-settings');
	await expect(settings.getByRole('heading', { name: 'Game mode settings' })).toBeVisible();
	await expect(settings.getByRole('checkbox', { name: 'Role Recycling' })).toBeVisible();
	// A setting is on or off, so its description says what it does (Trevor, 2026-10-19).
	await expect(settings).toContainText(
		'Declined characters return to character pool for future players.'
	);
	await expect(settings.getByRole('button', { name: /^Restricted characters/ })).toBeVisible();
	await expect(settings).toContainText('Characters kept out of this game.');
	// Above the setup sheet.
	const sheet = modesPanel(page).getByTestId('player-count');
	const [a, b] = await Promise.all([settings.boundingBox(), sheet.boundingBox()]);
	expect(a!.y + a!.height).toBeLessThanOrEqual(b!.y);
});

test('Inspect shows every part of a mode with its status and the mode file', async ({ page }) => {
	await page.goto('/new');
	await chooseMode(page, 'Whale Buffet');
	const dialog = await inspectPick(page, 'Whale Buffet');
	await expect(dialog.getByRole('link', { name: 'Whalebuffet', exact: true })).toHaveAttribute(
		'href',
		'https://whalebuffet.com/'
	);
	const banned = dialog.locator('[data-part="restricted"]');
	await expect(banned).toContainText('Run by the app');
	for (const name of ['Atheist', 'Engineer', 'Pit-Hag'])
		await expect(banned.getByRole('button', { name, exact: true })).toBeVisible();
	await expect(dialog.locator('[data-part="assignment"]')).toContainText('Run by the Storyteller');
	// Built-in Storyteller instructions show once Trevor approves them, as descriptions do
	// (2026-10-19); the line he took out, about who is asked to reconsider, stays hidden.
	await expect(
		dialog.locator('[data-part="assignment"] [data-field="instructions"]')
	).toContainText('You may ask a player to reconsider their choice.');
	await expect(dialog.locator('[data-part="information"] [data-field="instructions"]')).toHaveCount(
		0
	);
	// Only the parts the mode changes, until Changed only is turned off (Trevor, 2026-10-19).
	await expect(dialog.locator('[data-part="towns"]')).toHaveCount(0);
	await dialog.getByText('Changed only', { exact: true }).tap();
	await expect(dialog.locator('[data-part="towns"]')).toContainText('Standard');
	// The mode file starts closed every time (Trevor, 2026-10-18).
	await expect(dialog.locator('pre')).toBeHidden();
	await dialog.getByRole('button', { name: 'Mode file', exact: true }).tap();
	await expect(dialog.locator('pre')).toContainText('"id": "whale-buffet"');
	// JSON is coloured by kind of piece (Trevor, 2026-10-19).
	// The mode's own id comes first; each of its games has an id too.
	await expect(dialog.locator('pre .key', { hasText: '"id"' }).first()).toBeVisible();
	await expect(dialog.locator('pre .string', { hasText: '"whale-buffet"' })).toBeVisible();
	// Download sits beside Copy and saves the file under the mode's name.
	const [download] = await Promise.all([
		page.waitForEvent('download'),
		dialog.getByRole('button', { name: 'Download mode file' }).tap()
	]);
	expect(download.suggestedFilename()).toBe('whale-buffet.json');
	// Our own wording is off by default (no authored content, Trevor 2026-10-15); this
	// description shows anyway, since Trevor approved it (2026-10-24).
	await expect(dialog.getByTestId('inspect-about')).toContainText(
		'Every character is on the script'
	);
	// The dialog's content scrolls to its last part (Trevor, 2026-10-18).
	const scroll = dialog.getByTestId('mode-inspect-scroll');
	const sizes = await scroll.evaluate((el) => ({
		scroll: el.scrollHeight,
		client: el.clientHeight
	}));
	expect(sizes.scroll).toBeGreaterThan(sizes.client);
	await scroll.evaluate((el) => el.scrollTo(0, el.scrollHeight));
	expect(await scroll.evaluate((el) => el.scrollTop)).toBeGreaterThan(0);
	await noSidewaysScroll(page);
	// The choice is remembered.
	await dialog.getByRole('button', { name: 'Close' }).first().tap();
	await page
		.getByRole('dialog', { name: 'Modes and rules' })
		.getByRole('button', { name: 'Inspect Whale Buffet' })
		.tap();
	await expect(dialog.locator('[data-part="towns"]')).toContainText('Standard');
});

test(
	'restricted characters stay out of the game, and the mode’s bans can be lifted',
	{ tag: '@rule-check' },
	async ({ page }) => {
		await page.goto('/new');
		await chooseMode(page, 'Whale Buffet');
		const restricted = modesPanel(page).getByRole('button', { name: /^Restricted characters/ });
		await expect(restricted.locator('.count-badge')).toHaveText('3');
		await restricted.tap();
		const dialog = page.getByRole('dialog', { name: 'Restricted characters' });
		await dialog.getByRole('searchbox').fill('Pit-Hag');
		await dialog.getByRole('button', { name: /^Pit-Hag/ }).tap();
		await dialog.getByRole('searchbox').fill('Imp');
		await dialog.getByRole('button', { name: /^Imp\b/ }).tap();
		await dialog.getByRole('button', { name: 'Close' }).tap();
		await expect(restricted.locator('.count-badge')).toHaveText('3');

		await modesPanel(page).getByRole('button', { name: 'Create game' }).tap();
		// Whale Buffet opens on Character selection, greyed out with the reason, then goes on to
		// choosing (Trevor, 2026-10-29); the list shows the game's characters all the same.
		await expect(page).toHaveURL(/\/game\/[\w-]+\/setup$/);
		await expect(page.getByTestId('setup-dealt')).toHaveText(
			"Whale Buffet: each player chooses their own character, so there's no bag to build here."
		);
		await expect(page.getByTestId('setup-next')).toHaveText('Choose characters');
		const list = page.getByTestId('character-picker');
		// Every character is in the pool, less the restricted ones.
		await expect(list.getByRole('button', { name: 'Vortox', exact: true })).toBeVisible();
		await expect(list.getByRole('button', { name: 'Pit-Hag', exact: true })).toBeVisible();
		await expect(list.getByRole('button', { name: 'Imp', exact: true })).toHaveCount(0);
		await expect(list.getByRole('button', { name: 'Atheist', exact: true })).toHaveCount(0);
	}
);

/**
 * Starts a 5-player Trouble Brewing game in `mode` and goes on from Character selection to the
 * draft or choose screen. `setting`, when given, is a New game switch to turn on first.
 */
async function startIn(page: Page, mode: string, setting?: string) {
	await page.goto('/new');
	await chooseMode(page, mode);
	const panel = modesPanel(page);
	// Whale Buffet plays every character, so it has no script to choose.
	if (await panel.getByTestId('script-choice').count()) {
		await chooseScript(page, 'Trouble Brewing', panel);
	}
	await pickNumber(panel, 'Players', 5);
	if (setting) await panel.locator('[data-setting]').getByText(setting, { exact: true }).tap();
	await panel.getByRole('button', { name: 'Create game' }).tap();
	await expect(page).toHaveURL(/\/game\/[\w-]+\/setup$/);
	await expect(page.getByTestId('setup-dealt')).toBeVisible();
	await page.getByTestId('setup-next').tap();
	await expect(page).toHaveURL(/\/game\/[\w-]+\/deal$/);
}

const rows = (page: Page) =>
	page.getByTestId('character-picker').locator('button[data-character-id]');

/** The same tile bag as setup's draw (Trevor, 2026-10-18). */
const bagTiles = (page: Page) =>
	page.getByRole('list', { name: 'Bag' }).locator('button[data-state="in-bag"]');

/** A player draws a tile; it opens their offer or dealt type. */
async function drawTile(page: Page) {
	await bagTiles(page).first().tap();
	await expect(rows(page).first()).toBeVisible();
}

/** The player keeps the first character, sees it as in setup's draw and confirms. */
async function keepFirst(page: Page): Promise<string> {
	const first = rows(page).first();
	const id = (await first.getAttribute('data-character-id'))!;
	await first.tap();
	const reveal = page.getByTestId('reveal');
	await expect(reveal).toBeVisible();
	await page.getByRole('button', { name: 'Confirm' }).tap();
	await expect(reveal).toBeHidden();
	// The Storyteller answers what a drafted character asks, in turn: an Atheist kept as drafted
	// (not the Drunk), an Alchemist's ability later, and the lowest count for a Godfather, Xaan
	// or the like (Legion asks more than one count).
	const asked = page.locator(
		'[data-testid="draft-hidden-choice"], [data-testid="draft-ability"], [data-testid="draft-ask"]'
	);
	const shown = () =>
		asked
			.first()
			.waitFor({ timeout: 1000 })
			.then(
				() => true,
				() => false
			);
	for (let n = 0; n < 6 && (await shown()); n++) {
		const which = await asked.first().getAttribute('data-testid');
		const question = await asked.first().innerText();
		if (which === 'draft-hidden-choice')
			await asked.first().getByRole('button', { name: 'As drafted' }).tap();
		else if (which === 'draft-ability')
			await asked.first().getByRole('button', { name: 'Later' }).tap();
		else await asked.first().getByRole('button').first().tap();
		// Gone, or the next question (Legion asks its Demons, then its Outsiders).
		const now = page.getByTestId(which!);
		await expect
			.poll(async () => !(await now.isVisible()) || (await now.innerText()) !== question)
			.toBe(true);
	}
	// Lil' Monsta turns its player into a Minion: they draft again, offered Minions only.
	if (await page.getByTestId('turned-by').isVisible()) return keepFirst(page);
	return id;
}

const BOARD = /\/game\/[\w-]+(#setup-reminders)?$/;

/**
 * Ends a random draft on the board. A drafted character that turns other players (such as
 * the Lord of Typhon, https://wiki.bloodontheclocktower.com/Lord_of_Typhon) asks first who
 * and what; this picks the first of each, so a random draft can't leave the test on /deal.
 */
async function toBoardAfterDraft(page: Page) {
	const character = page
		.getByTestId('convert-character')
		.locator('.list button[data-character-id]');
	const seat = page.getByTestId('convert-seats').getByRole('listitem');
	const onBoard = () => BOARD.test(page.url());
	for (let n = 0; n < 6; n++) {
		await expect
			.poll(async () => onBoard() || (await character.first().or(seat.first()).isVisible()))
			.toBe(true);
		if (onBoard()) return;
		if (await character.first().isVisible()) await character.first().tap();
		else await seat.first().getByRole('button').first().tap();
	}
	await expect(page).toHaveURL(BOARD);
}

test(
	'Sushi Buffet drafts seat by seat from the tile bag: offers of 3, 2 and 1, then the board',
	{ tag: '@rule-check' },
	async ({ page }) => {
		// https://grimbits.com/draft-buffet/
		await startIn(page, 'Sushi Buffet');
		await expect(page.getByRole('heading', { name: 'Draft', level: 1 })).toBeVisible();
		// No count of seats left (Trevor, 2026-10-18).
		await expect(page.getByTestId('seats-left')).toHaveCount(0);
		// Nothing of the draft on the screen passed round the table (Trevor, 2026-10-19).
		await expect(page.getByRole('group', { name: 'Open slots' })).toHaveCount(0);
		await expect(page.getByText('Setup changes to apply by hand')).toHaveCount(0);
		// No "Next: Seat 1": the draw order is never shown (Trevor, 2026-10-19).
		await expect(page.getByTestId('next-seat')).toHaveCount(0);
		await expect(bagTiles(page)).toHaveCount(5);
		await drawTile(page);
		await expect(rows(page)).toHaveCount(3);
		await page.getByRole('button', { name: 'Refuse offer' }).tap();
		await expect(rows(page)).toHaveCount(2);
		await page.getByRole('button', { name: 'Refuse offer' }).tap();
		await expect(rows(page)).toHaveCount(1);
		await expect(page.getByRole('button', { name: 'Refuse offer' })).toBeDisabled();
		const kept: string[] = [];
		for (let seat = 1; seat <= 5; seat++) {
			if (seat > 1) {
				await drawTile(page);
			}
			kept.push(await keepFirst(page));
		}
		// No character twice, but for Legion: a drafted one gives most players it
		// (https://wiki.bloodontheclocktower.com/Legion).
		const single = kept.filter((id) => id !== 'legion');
		expect(kept).toHaveLength(5);
		expect(new Set(single).size).toBe(single.length);
		await expect(bagTiles(page)).toHaveCount(0);
		await page.getByRole('button', { name: 'Finish' }).tap();
		// The Drunk is never offered: the Storyteller picks a drafted Townsfolk to be it, or none
		// (https://wiki.bloodontheclocktower.com/Drunk).
		const hidden = page.getByRole('dialog', { name: 'Hidden character' });
		await expect(hidden.getByTestId('draft-hidden')).toBeVisible();
		await hidden.getByRole('button', { name: 'None', exact: true }).tap();
		await toBoardAfterDraft(page);
		await expect(page.getByText('Is The Drunk')).toHaveCount(0);
		await noSidewaysScroll(page);
	}
);

test(
	'Sushi Buffet ends with the Storyteller picking which drafted Townsfolk is the Drunk',
	{ tag: '@rule-check' },
	async ({ page }) => {
		// Grimbits' draft hides the Drunk among drafted Townsfolk (https://grimbits.com/draft-buffet/).
		await startIn(page, 'Sushi Buffet');
		for (let seat = 1; seat <= 5; seat++) {
			await drawTile(page);
			await keepFirst(page);
		}
		await page.getByRole('button', { name: 'Finish' }).tap();
		const hidden = page.getByRole('dialog', { name: 'Hidden character' });
		const seats = hidden.getByTestId('hidden-seats').getByRole('listitem');
		// One row per seat that drafted a Townsfolk, then None.
		await expect(seats.last()).toHaveText('None');
		await seats.first().getByRole('button').first().tap();
		await toBoardAfterDraft(page);
		await expect(page.getByText('Is The Drunk').first()).toBeVisible();
	}
);

// Grimbits' draft (https://grimbits.com/draft-buffet/) lets a drafted Atheist really be the Drunk,
// who thinks they are a Townsfolk (https://wiki.bloodontheclocktower.com/Drunk).
test(
	'Sushi Buffet asks whether a drafted Atheist is really the Drunk',
	{ tag: '@rule-check' },
	async ({ page }) => {
		await startIn(page, 'Sushi Buffet');
		await drawTile(page);
		await page.keyboard.press('Escape');
		// The held tile's offer is the Atheist.
		const gameId = new URL(page.url()).pathname.split('/')[2];
		const key = `grim-games:mode-deal:v1:${gameId}`;
		await page.evaluate((key) => {
			const deal = JSON.parse(localStorage.getItem(key)!);
			deal.state.offer = ['atheist'];
			localStorage.setItem(key, JSON.stringify(deal));
		}, key);
		await page.reload();
		await page.getByRole('list', { name: 'Bag' }).locator('button[data-state="held"]').tap();
		await rows(page).first().tap();
		await page.getByRole('button', { name: 'Confirm' }).tap();
		const choice = page.getByRole('dialog', { name: 'Setup change' });
		await expect(choice.getByTestId('draft-hidden-choice')).toBeVisible();
		await expect(choice.getByText('Drunk')).toBeVisible();
		await choice.getByRole('button', { name: 'Really hidden' }).tap();
		await expect(choice).toBeHidden();
		const state = await page.evaluate((key) => JSON.parse(localStorage.getItem(key)!).state, key);
		expect(state.hiddenSeats).toEqual({ 0: 'drunk' });
		// No setup change: the game keeps its evil seats.
		expect(state.slots.minion + state.slots.demon).toBeGreaterThan(0);
		for (let seat = 2; seat <= 5; seat++) {
			await drawTile(page);
			await keepFirst(page);
		}
		// The Drunk is placed already, so Finish asks no more.
		await page.getByRole('button', { name: 'Finish' }).tap();
		await toBoardAfterDraft(page);
		await expect(page.getByText('Is The Drunk').first()).toBeVisible();
	}
);

// Grimbits' draft (https://grimbits.com/draft-buffet/) lets a drafted Alchemist take a Minion
// ability that changes setup now (https://wiki.bloodontheclocktower.com/Alchemist): the Baron's
// +2 Outsiders apply (https://wiki.bloodontheclocktower.com/Baron).
test(
	'Sushi Buffet asks which Minion ability a drafted Alchemist has, or later',
	{ tag: '@rule-check' },
	async ({ page }) => {
		await startIn(page, 'Sushi Buffet');
		await drawTile(page);
		await page.keyboard.press('Escape');
		const gameId = new URL(page.url()).pathname.split('/')[2];
		const key = `grim-games:mode-deal:v1:${gameId}`;
		await page.evaluate((key) => {
			const deal = JSON.parse(localStorage.getItem(key)!);
			deal.state.offer = ['alchemist'];
			localStorage.setItem(key, JSON.stringify(deal));
		}, key);
		await page.reload();
		const before = await page.evaluate((key) => JSON.parse(localStorage.getItem(key)!).state, key);
		await page.getByRole('list', { name: 'Bag' }).locator('button[data-state="held"]').tap();
		await rows(page).first().tap();
		await page.getByRole('button', { name: 'Confirm' }).tap();
		const dialog = page.getByRole('dialog', { name: 'Setup change' });
		const options = dialog.getByTestId('ability-options').getByRole('listitem');
		await expect(options.last()).toHaveText('Later');
		await options.filter({ hasText: 'Baron' }).getByRole('button', { name: 'Has this' }).tap();
		await expect(dialog).toBeHidden();
		const state = await page.evaluate((key) => JSON.parse(localStorage.getItem(key)!).state, key);
		expect(state.abilities).toEqual({ 0: 'baron' });
		expect(state.pool).not.toContain('baron');
		expect(state.slots.outsider).toBe(before.slots.outsider + 2);
	}
);

// https://wiki.bloodontheclocktower.com/Marionette: with three Minions a second Minion seat is
// kept, and a good player becomes that Minion on the first night.
test(
	'Sushi Buffet with Marionette on and three Minions: the Storyteller turns a good player into a Minion',
	{ tag: '@rule-check' },
	async ({ page }) => {
		await startIn(page, 'Sushi Buffet', 'Marionette');
		await drawTile(page);
		await page.keyboard.press('Escape');
		const gameId = new URL(page.url()).pathname.split('/')[2];
		// Every seat drafted, as a game with three Minions would have it.
		await page.evaluate((key) => {
			const deal = JSON.parse(localStorage.getItem(key)!);
			const picks = ['imp', 'chef', 'empath', 'monk', 'soldier'];
			Object.assign(deal.state, {
				picks,
				offer: [],
				slots: { townsfolk: 0, outsider: 0, minion: 0, demon: 0 },
				reserved: true,
				reservedExtra: 1
			});
			for (const id of picks) deal.state.types[id] = id === 'imp' ? 'demon' : 'townsfolk';
			deal.drawn = [1, 2, 3, 4, 5];
			delete deal.held;
			localStorage.setItem(key, JSON.stringify(deal));
		}, `grim-games:mode-deal:v1:${gameId}`);
		await page.reload();
		await page.getByRole('button', { name: 'Finish' }).tap();
		const drunk = page.getByTestId('draft-hidden');
		const reserved = page.getByTestId('reserved-seats');
		await expect(drunk.or(reserved)).toBeVisible();
		if (await drunk.isVisible())
			await drunk.getByRole('button', { name: 'None', exact: true }).tap();
		// Seat 1 is the Imp: Seat 2 is the Marionette.
		await reserved.getByRole('button', { name: 'Seat 2', exact: true }).tap();
		const convert = page.getByTestId('draft-convert');
		await expect(convert).toContainText('Which player does this character make a Minion?');
		// Not the Marionette's seat.
		await expect(convert.getByRole('button', { name: 'Seat 2', exact: true })).toHaveCount(0);
		await convert.getByRole('button', { name: 'Seat 4', exact: true }).tap();
		const minion = page
			.getByTestId('convert-character')
			.locator('.list button[data-character-id]')
			.first();
		const name = (await minion.innerText()).split('\n')[0].trim();
		await minion.tap();
		await expect(page).toHaveURL(BOARD);
		await expect(page.getByText('Is The Marionette').first()).toBeVisible();
		await expect(
			page.getByRole('button', { name: new RegExp(`^Seat 4: .*${name}$`) })
		).toBeVisible();
	}
);

// Grimbits' draft (https://grimbits.com/draft-buffet/): no Minions are drafted with a Kazali, and
// once everyone has drafted it picks which players are which Minions
// (https://wiki.bloodontheclocktower.com/Kazali).
test(
	'Sushi Buffet ends with a drafted Kazali choosing which players are which Minions',
	{ tag: '@rule-check' },
	async ({ page }) => {
		await startIn(page, 'Sushi Buffet');
		await drawTile(page);
		await page.keyboard.press('Escape');
		const gameId = new URL(page.url()).pathname.split('/')[2];
		const key = `grim-games:mode-deal:v1:${gameId}`;
		await page.evaluate((key) => {
			const deal = JSON.parse(localStorage.getItem(key)!);
			deal.state.offer = ['kazali'];
			localStorage.setItem(key, JSON.stringify(deal));
		}, key);
		await page.reload();
		await page.getByRole('list', { name: 'Bag' }).locator('button[data-state="held"]').tap();
		await keepFirst(page);
		const state = await page.evaluate((key) => JSON.parse(localStorage.getItem(key)!).state, key);
		expect(state.slots.minion).toBe(0);
		for (let seat = 2; seat <= 5; seat++) {
			await drawTile(page);
			await keepFirst(page);
		}
		await page.getByRole('button', { name: 'Finish' }).tap();
		const drunk = page.getByTestId('draft-hidden');
		const convert = page.getByTestId('draft-convert');
		await expect(drunk.or(convert)).toBeVisible();
		if (await drunk.isVisible())
			await drunk.getByRole('button', { name: 'None', exact: true }).tap();
		// The seats that drafted a good character, then Done; then the Minion for the chosen seat.
		const seats = page.getByTestId('convert-seats').getByRole('listitem');
		await expect(seats.last()).toHaveText('Done');
		await expect(seats).toHaveCount(5);
		await seats.first().getByRole('button').first().tap();
		const minion = page
			.getByTestId('convert-character')
			.locator('button[data-character-id]')
			.first();
		const name = (await minion.innerText()).split('\n')[0].trim();
		await minion.tap();
		await expect(page).toHaveURL(/\/game\/[\w-]+(#setup-reminders)?$/);
		// The chosen seat is that Minion now.
		await expect(
			page.getByRole('button', { name: new RegExp(`^Seat \\d+: .*${name}$`) })
		).toBeVisible();
	}
);

// Grimbits' draft (https://grimbits.com/draft-buffet/): Lil' Monsta is never dealt, so its player
// becomes a Minion and picks their Minion (https://wiki.bloodontheclocktower.com/Lil%27_Monsta).
test(
	'Sushi Buffet turns the player who drafts Lil’ Monsta into a Minion of their choice',
	{ tag: '@rule-check' },
	async ({ page }) => {
		await startIn(page, 'Sushi Buffet');
		await drawTile(page);
		await page.keyboard.press('Escape');
		const gameId = new URL(page.url()).pathname.split('/')[2];
		const key = `grim-games:mode-deal:v1:${gameId}`;
		await page.evaluate((key) => {
			const deal = JSON.parse(localStorage.getItem(key)!);
			deal.state.offer = ['lilmonsta'];
			localStorage.setItem(key, JSON.stringify(deal));
		}, key);
		await page.reload();
		await page.getByRole('list', { name: 'Bag' }).locator('button[data-state="held"]').tap();
		await rows(page).first().tap();
		await page.getByRole('button', { name: 'Confirm' }).tap();
		// The same player chooses again, told why, from Minions only.
		await expect(page.getByTestId('turned-by')).toContainText("Lil' Monsta");
		const state = await page.evaluate((key) => JSON.parse(localStorage.getItem(key)!).state, key);
		expect(state.picks).toEqual([]);
		expect(state.undealt).toEqual(['lilmonsta']);
		expect(state.slots.demon).toBe(0);
		for (const id of state.offer) expect(state.types[id]).toBe('minion');
		await keepFirst(page);
		const after = await page.evaluate((key) => JSON.parse(localStorage.getItem(key)!).state, key);
		expect(after.picks).toHaveLength(1);
		expect(after.types[after.picks[0]]).toBe('minion');
		for (let seat = 2; seat <= 5; seat++) {
			await drawTile(page);
			await keepFirst(page);
		}
		await expect(page.getByRole('button', { name: 'Finish' })).toBeEnabled();
	}
);

// Trevor (2026-10-26): "modifiers are made dynamically for outsider count", as Grimbits' draft
// does (https://grimbits.com/draft-buffet/, https://wiki.bloodontheclocktower.com/Godfather).
test(
	'Sushi Buffet asks the Storyteller for a drafted Godfather’s Outsiders before the next tile',
	{ tag: '@rule-check' },
	async ({ page }) => {
		await startIn(page, 'Sushi Buffet');
		await expect(bagTiles(page)).toHaveCount(5);
		// A tile drawn saves the draft on this device.
		await drawTile(page);
		await page.keyboard.press('Escape');
		// The draft as it is just after a player keeps the Godfather: its −1 or +1 waits.
		const gameId = new URL(page.url()).pathname.split('/')[2];
		await page.evaluate((key) => {
			const deal = JSON.parse(localStorage.getItem(key)!);
			deal.state.offer = [];
			deal.state.pending = [
				{ characterId: 'godfather', op: { kind: 'delta', type: 'outsider', values: [-1, 1] } }
			];
			deal.state.ask = { characterId: 'godfather', type: 'outsider', options: [0, 1], current: 0 };
			localStorage.setItem(key, JSON.stringify(deal));
		}, `grim-games:mode-deal:v1:${gameId}`);
		await page.reload();
		const ask = page.getByRole('dialog', { name: 'Setup change' });
		await expect(ask).toContainText('How many Outsiders in all?');
		await expect(ask.getByText('Godfather')).toBeVisible();
		await ask.getByRole('button', { name: '1', exact: true }).tap();
		await expect(ask).toBeHidden();
		// The held tile opens the next offer.
		await bagTiles(page).first().tap();
		await expect(rows(page)).toHaveCount(3);
	}
);

// Jinxed characters can be drafted together unless the Storyteller says otherwise (Trevor,
// 2026-10-26: "just because a character is jinxed doesn't mean that it cannot be on the script").
test('Sushi Buffet allows jinxed pairs by default', { tag: '@rule-check' }, async ({ page }) => {
	await startIn(page, 'Sushi Buffet');
	await drawTile(page);
	await page.keyboard.press('Escape');
	const gameId = new URL(page.url()).pathname.split('/')[2];
	const state = await page.evaluate(
		(key) => JSON.parse(localStorage.getItem(key)!).state,
		`grim-games:mode-deal:v1:${gameId}`
	);
	expect(state.config.jinxes).toBe('allow');
	expect(state.jinxed).toBeUndefined();
});

// Grimbits' Redraft: the Storyteller lets the last player draft again, optionally of one type.
test(
	'Sushi Buffet lets the last player draft again, offered one character type',
	{ tag: '@rule-check' },
	async ({ page }) => {
		await startIn(page, 'Sushi Buffet');
		const again = page.getByRole('button', { name: 'Draft again' });
		await expect(again).toBeDisabled();
		await drawTile(page);
		const kept = await keepFirst(page);
		await again.tap();
		const dialog = page.getByTestId('redraft');
		await dialog.getByRole('button', { name: 'Minion', exact: true }).tap();
		await expect(dialog).toBeHidden();
		// Their tile is back with them: it opens the new offer.
		await page.getByRole('list', { name: 'Bag' }).locator('button[data-state="held"]').tap();
		await expect(rows(page).first()).toBeVisible();
		await page.keyboard.press('Escape');
		const gameId = new URL(page.url()).pathname.split('/')[2];
		const state = await page.evaluate(
			(key) => JSON.parse(localStorage.getItem(key)!).state,
			`grim-games:mode-deal:v1:${gameId}`
		);
		expect(state.picks).toEqual([]);
		expect(state.discarded).toContain(kept);
		expect(state.offer.every((id: string) => state.types[id] === 'minion')).toBe(true);
		await expect(again).toBeDisabled();
	}
);

// Grimbits lets the Storyteller reject a drafted Legion, and the player picks again
// (https://grimbits.com/draft-buffet/): any asked setup change can be answered by a redraft.
test(
	'Sushi Buffet can answer a drafted character’s setup change with a redraft',
	{ tag: '@rule-check' },
	async ({ page }) => {
		await startIn(page, 'Sushi Buffet');
		await drawTile(page);
		await keepFirst(page);
		// As if the kept character's Outsider count were asked (a Legion's or a Godfather's).
		const gameId = new URL(page.url()).pathname.split('/')[2];
		await page.evaluate((key) => {
			const deal = JSON.parse(localStorage.getItem(key)!);
			deal.state.offer = [];
			deal.state.pending = [
				{ characterId: 'godfather', op: { kind: 'delta', type: 'outsider', values: [-1, 1] } }
			];
			deal.state.ask = { characterId: 'godfather', type: 'outsider', options: [0, 1], current: 0 };
			localStorage.setItem(key, JSON.stringify(deal));
		}, `grim-games:mode-deal:v1:${gameId}`);
		await page.reload();
		const ask = page.getByRole('dialog', { name: 'Setup change' });
		await ask.getByRole('button', { name: 'Draft again' }).tap();
		await expect(ask).toBeHidden();
		const state = await page.evaluate(
			(key) => JSON.parse(localStorage.getItem(key)!).state,
			`grim-games:mode-deal:v1:${gameId}`
		);
		expect(state.ask).toBeUndefined();
		expect(state.picks).toEqual([]);
		expect(state.offer).toHaveLength(3);
	}
);

// Grimbits' draft deals the King once a Choirboy is drafted
// (https://grimbits.com/draft-buffet/, https://wiki.bloodontheclocktower.com/Choirboy).
test(
	'Sushi Buffet offers only the King after a Choirboy, saying why, with no refusing',
	{ tag: '@rule-check' },
	async ({ page }) => {
		await startIn(page, 'Sushi Buffet');
		await drawTile(page);
		await page.keyboard.press('Escape');
		const gameId = new URL(page.url()).pathname.split('/')[2];
		await page.evaluate((key) => {
			const deal = JSON.parse(localStorage.getItem(key)!);
			deal.state.offer = ['king'];
			deal.state.offerIndex = 2;
			deal.state.forcedBy = 'choirboy';
			localStorage.setItem(key, JSON.stringify(deal));
		}, `grim-games:mode-deal:v1:${gameId}`);
		await page.reload();
		await bagTiles(page).first().tap();
		await expect(page.getByTestId('forced-by')).toContainText('Choirboy');
		await expect(rows(page)).toHaveCount(1);
		await expect(rows(page).first()).toHaveAttribute('data-character-id', 'king');
		await expect(page.getByRole('button', { name: 'Refuse offer' })).toBeDisabled();
	}
);

test('Sushi Buffet with the slot machine on: reels spin in each offer, one more crossed out per refusal', async ({
	page
}) => {
	// Trevor (2026-10-23): the 3-2-1 reel is Sushi Buffet's offers of 3, 2 and 1.
	// The reels only spin with motion on.
	await withMotion(page);
	await page.addInitScript(() =>
		localStorage.setItem('grim-games:preferences:v1', JSON.stringify({ slotMachine: true }))
	);
	await startIn(page, 'Sushi Buffet');
	await bagTiles(page).first().tap();
	const reels = page.getByTestId('offer-reels');
	const crossed = reels.locator('[data-testid="offer-reel"][data-crossed]');
	const refuse = page.getByRole('button', { name: 'Refuse offer' });
	// While the reels spin, the offer's list waits and it can't be refused.
	await expect(reels).toHaveAttribute('data-spinning', '');
	await expect(refuse).toBeDisabled();
	await expect(reels.getByTestId('offer-reel')).toHaveCount(3);
	await expect(crossed).toHaveCount(0);
	await expect(reels).not.toHaveAttribute('data-spinning');
	await expect(rows(page)).toHaveCount(3);
	await expect(rows(page).first()).toBeVisible();
	await refuse.tap();
	await expect(crossed).toHaveCount(1);
	await expect(reels).not.toHaveAttribute('data-spinning');
	await expect(rows(page)).toHaveCount(2);
	await refuse.tap();
	await expect(crossed).toHaveCount(2);
	await expect(reels).not.toHaveAttribute('data-spinning');
	await expect(rows(page)).toHaveCount(1);
	await expect(refuse).toBeDisabled();
	await keepFirst(page);
	await noSidewaysScroll(page);
});

test(
	'Sushi Buffet has no script to choose: it drafts from every official character',
	{ tag: '@rule-check' },
	async ({ page }) => {
		await page.goto('/new');
		await chooseMode(page, 'Sushi Buffet');
		await expect(modesPanel(page).getByTestId('script-choice')).toHaveCount(0);
		// Its About names the source, with Trevor's approved description (2026-10-18).
		const about = modesPanel(page).getByTestId('mode-about');
		await expect(about.getByTestId('inspect-about')).toContainText('three drafted characters');
		await expect(about.locator('a[href="https://grimbits.com/draft-buffet/"]')).toHaveCount(1);
		// The description wraps so it reads whole, never cut off (Trevor, 2026-10-18).
		const description = about.getByTestId('inspect-about');
		expect(await description.evaluate((el) => el.scrollWidth <= el.clientWidth + 1)).toBe(true);
		await expect(description).toContainText('The demon gets no bluffs.');

		// Role Recycling is the Storyteller's choice (Trevor, 2026-10-18): off by default.
		const recycling = modesPanel(page).getByRole('checkbox', { name: 'Role Recycling' });
		await expect(recycling).not.toBeChecked();
		await modesPanel(page).getByText('Role Recycling').tap();
		await expect(recycling).toBeChecked();
		// Jinxed pairs, as Grimbits' draft tool offers: allowed by default (Trevor, 2026-10-26).
		const jinxed = modesPanel(page).getByRole('combobox', { name: 'Pairs with jinxes' });
		await expect(jinxed).toHaveText(/Allow/);
		await jinxed.tap();
		await page.getByRole('option', { name: 'Less likely', exact: true }).tap();
		await expect(jinxed).toHaveText(/Less likely/);
		// Ivory draft, as Grimbits' draft tool offers: off by default.
		const ivory = modesPanel(page).getByRole('checkbox', { name: 'Ivory draft' });
		await expect(ivory).not.toBeChecked();
		await modesPanel(page).getByText('Ivory draft', { exact: true }).tap();
		await expect(ivory).toBeChecked();
		// Don't mix types, as Grimbits' draft tool offers: the mode's own setting (off).
		const oneType = modesPanel(page).getByRole('checkbox', { name: 'Don’t mix types' });
		await expect(oneType).not.toBeChecked();
		await modesPanel(page).getByText('Don’t mix types', { exact: true }).tap();
		await expect(oneType).toBeChecked();
		// Deal needed characters (a Choirboy's King), on by default; Grimbits can turn it off.
		const needed = modesPanel(page).getByRole('checkbox', { name: 'Deal needed characters' });
		await expect(needed).toBeChecked();
		await modesPanel(page).getByText('Deal needed characters', { exact: true }).tap();
		await expect(needed).not.toBeChecked();
		await modesPanel(page).getByRole('button', { name: 'Create game' }).tap();
		await expect(page).toHaveURL(/\/game\/[\w-]+\/setup$/);
		const gameId = new URL(page.url()).pathname.split('/')[2];
		const record = await page.evaluate(
			(id) => JSON.parse(localStorage.getItem(`grim-games:game-mode:v4:${id}`) ?? '{}'),
			gameId
		);
		expect(record.roleRecycling).toBe(true);
		expect(record.jinxedPairs).toBe('reduce');
		expect(record.ivoryDraft).toBe(true);
		expect(record.oneTypePerOffer).toBe(true);
		expect(record.dealsRequired).toBe(false);
		await expect(page.getByTestId('setup-next')).toHaveText('Draft');
		await page.getByTestId('setup-next').tap();
		await expect(page).toHaveURL(/\/game\/[\w-]+\/deal$/);
		// The draft knows each character's jinxed partners
		// (https://wiki.bloodontheclocktower.com/Heretic#Related_Jinxes).
		await drawTile(page);
		await page.keyboard.press('Escape');
		const state = await page.evaluate(
			(key) => JSON.parse(localStorage.getItem(key)!).state,
			`grim-games:mode-deal:v1:${gameId}`
		);
		expect(state.config.jinxes).toBe('reduce');
		expect(state.jinxed.heretic).toContain('baron');
		expect(state.config.ivory).toBe(true);
		expect(state.config.oneTypePerOffer).toBe(true);
		// Offers of 3, then 2, then 1: Trevor (2026-10-26) dropped Grimbits' 3 → 1 option.
		expect(state.config.offers).toEqual([3, 2, 1]);
		expect(state.requires).toBeUndefined();
		// The first offer is all one character type.
		const types = new Set(state.offer.map((id: string) => state.types[id]));
		expect(types.size).toBe(1);
		expect(state.extraEvil).toContain('goon');
	}
);

test('with our own wording on, each mode shows its About description', async ({ page }) => {
	await page.addInitScript(() =>
		localStorage.setItem('grim-games:preferences:v1', JSON.stringify({ ownWording: true }))
	);
	await page.goto('/new');
	await chooseMode(page, 'Whale Buffet');
	await expect(modesPanel(page).getByTestId('mode-about')).toContainText(
		'Every character is on the script'
	);
	const dialog = await inspectPick(page, 'Whale Buffet');
	await expect(dialog.getByTestId('inspect-about')).toContainText(
		'Every character is on the script'
	);
	// So do the Storyteller instructions, first in each part the Storyteller runs.
	await expect(dialog.locator('[data-part="assignment"] tr').first()).toContainText(
		'Storyteller instructions'
	);
	await expect(dialog.locator('[data-part="assignment"] tr').first()).toContainText(
		'On the first night each player chooses a character of that type.'
	);
});

test(
	'Whale Buffet deals a type from the tile bag and each player chooses; the Storyteller can ask for a new choice',
	{ tag: '@rule-check' },
	async ({ page }) => {
		// https://whalebuffet.com/
		await startIn(page, 'Whale Buffet');
		await expect(page.getByRole('heading', { name: 'Choose characters', level: 1 })).toBeVisible();
		await drawTile(page);
		await expect(page.getByText(/^Choose a (Townsfolk|Minion|Demon)$/)).toBeVisible();
		await expect(page.locator('button[data-character-id="drunk"]')).toHaveCount(0);
		await keepFirst(page);
		await page.getByRole('button', { name: 'Choose again' }).tap();
		// The tile stays in Seat 1's hand: tapping it reopens their choice.
		await page.getByRole('list', { name: 'Bag' }).locator('button[data-state="held"]').tap();
		await keepFirst(page);
		for (let seat = 2; seat <= 5; seat++) {
			await drawTile(page);
			await keepFirst(page);
		}
		await page.getByRole('button', { name: 'Finish' }).tap();
		await toBoardAfterDraft(page);
	}
);

/** Taps characters in a setup's list. */
async function pick(page: Page, names: readonly string[]) {
	await openStep(page, 'Characters');
	for (const name of names)
		await page.getByRole('button', { name, exact: true }).and(page.locator('[aria-pressed]')).tap();
}

// Trevor, 2026-10-26: one game stops at 20 players; towns sharing their players go to 40.
test('Two games at once takes more than 20 players', async ({ page }) => {
	await page.goto('/new');
	await chooseMode(page, 'Two games at once');
	await pickNumber(modesPanel(page), 'Players', 21);
	await expect(modesPanel(page).getByTestId('player-count')).toHaveText('21');
});

test(
	'Two games at once: one setup for both bags, then one token for both games',
	{ tag: '@rule-check' },
	async ({ page }) => {
		// Trevor, 2026-10-17: players play two scripts at once; nobody is the Demon in both.
		// Trevor, 2026-10-18: bag 1, then bag 2, then the draw, with no trip home in between;
		// "The same one token will account for both pulls"; names are typed at the draw.
		await page.goto('/new');
		await chooseMode(page, 'Two games at once');
		const panel = modesPanel(page);
		await panel.getByRole('combobox', { name: 'Town 2 script' }).tap();
		await page.getByRole('option', { name: 'Bad Moon Rising', exact: true }).tap();
		await pickNumber(panel, 'Players', 5);
		await panel.getByRole('button', { name: 'Create game' }).tap();

		// Town 1's setup opens straight away; its bag opens town 2's setup.
		await expect(page).toHaveURL(/\/game\/[\w-]+\/setup$/);
		await expect(page.getByRole('heading', { name: 'Build the bag', level: 1 })).toBeVisible();
		const first = page.url();
		await pick(page, ['Washerwoman', 'Empath', 'Monk', 'Poisoner', 'Imp']);
		await buildBag(page);
		await expect(page).not.toHaveURL(first);
		await expect(page).toHaveURL(/\/game\/[\w-]+\/setup$/);
		await openStep(page, 'Characters');
		await expect(page.getByRole('button', { name: 'Grandmother', exact: true })).toBeVisible();
		await pick(page, ['Grandmother', 'Sailor', 'Chambermaid', 'Godfather', 'Zombuul']);
		await buildBag(page);

		// The last bag opens a review of both towns' characters, then the draw (Trevor, 2026-10-18).
		await expect(page).toHaveURL(/\/towns\/[\w-]+\/review$/);
		const review = page.getByTestId('review-town');
		await expect(review).toHaveCount(2);
		await expect(review.first()).toContainText('Town 1 · Trouble Brewing');
		for (const name of ['Washerwoman', 'Empath', 'Monk', 'Poisoner', 'Imp'])
			await expect(review.first().getByRole('button', { name, exact: true })).toBeVisible();
		for (const name of ['Grandmother', 'Sailor', 'Chambermaid', 'Godfather', 'Zombuul'])
			await expect(review.nth(1).getByRole('button', { name, exact: true })).toBeVisible();
		await expect(page.getByRole('button', { name: 'Edit town 2' })).toBeVisible();
		await noSidewaysScroll(page);
		await page.getByRole('button', { name: 'Draw', exact: true }).tap();
		await expect(page).toHaveURL(/\/towns\/[\w-]+\/draw$/);
		// Back to the review, as one town's Draw goes back to its Characters (Trevor, 2026-10-26).
		await expect(
			page
				.getByRole('navigation', { name: 'Setup' })
				.getByRole('link', { name: 'Review characters' })
		).toBeVisible();
		for (let n = 1; n <= 5; n++) {
			await page.getByRole('button', { name: `Tile ${n}`, exact: true }).tap();
			const reveal = page.getByTestId('reveal');
			// One token, both games' characters.
			await expect(reveal.getByTestId('reveal-face')).toHaveCount(2);
			await expect(reveal).toContainText('Town 1');
			await expect(reveal).toContainText('Town 2');
			if (n === 1) {
				await reveal.getByRole('button', { name: 'Change your name' }).tap();
				await reveal.getByRole('textbox', { name: 'Other name' }).fill('Ana');
				await page.getByRole('button', { name: 'Reveal' }).tap();
			}
			await page.getByRole('button', { name: 'Confirm' }).tap();
			await expect(reveal).toBeHidden();
		}
		await page.getByRole('link', { name: 'Done' }).tap();
		await expect(page).toHaveURL(/\/towns\/[\w-]+$/);
		const towns = page.url();
		await expect(page.getByTestId('town')).toHaveCount(2);
		await expect(page.getByTestId('town').first()).toContainText('Trouble Brewing');
		await expect(page.getByTestId('town').nth(1)).toContainText('Bad Moon Rising');
		// The draw is random, so one seat may get the Demon in both games: the app warns and
		// never stops it (towns.test.ts covers the warning itself). Names aren't asked up front.
		await expect(page.getByTestId('town-warnings')).toHaveText(
			/Warnings\s*(None|Seat \d+ is a Demon in every town)$/
		);
		await expect(page.getByRole('heading', { name: 'Player names' })).toHaveCount(0);
		// The title keeps its row: Inspect is an icon, so no word breaks (Trevor, 2026-10-18).
		const title = page.getByRole('heading', { name: 'Two games at once', level: 1 });
		const lines = await title.evaluate(
			(el) => el.getBoundingClientRect().height / parseFloat(getComputedStyle(el).lineHeight)
		);
		expect(lines).toBeLessThan(2.5);
		await expect(page.getByRole('button', { name: 'Inspect Two games at once' })).toBeVisible();
		await noSidewaysScroll(page);

		// The name typed at the draw is on both boards. The corner name switches towns.
		await page.getByRole('button', { name: 'Open town 1' }).tap();
		await expect(page).toHaveURL(/\/game\/[\w-]+$/);
		await expect(page.getByText('Ana', { exact: true }).first()).toBeVisible();
		const board = page.url();
		await page.getByTestId('mode-menu').tap();
		const menu = page.getByRole('dialog', { name: 'Game info', exact: true });
		await expect(menu.getByRole('button', { name: 'Town 1 · Trouble Brewing' })).toHaveAttribute(
			'aria-current',
			'page'
		);
		await menu.getByRole('button', { name: 'Town 2 · Bad Moon Rising' }).tap();
		// Moving between the mode's boards isn't leaving the game, so it never asks (Trevor,
		// 2026-10-19); leaving for anywhere else still does (grimoire.e2e.ts).
		await expect(page).not.toHaveURL(board);
		await expect(page.getByRole('alertdialog', { name: 'Leave the game?' })).toHaveCount(0);
		await expect(page).toHaveURL(/\/game\/[\w-]+$/);
		await expect(page.getByTestId('script-title')).toContainText('Bad Moon Rising');
		await expect(page.getByText('Ana', { exact: true }).first()).toBeVisible();
		await page.getByTestId('mode-menu').tap();
		await page
			.getByRole('dialog', { name: 'Game info', exact: true })
			.getByRole('button', { name: 'Towns' })
			.tap();
		await expect(page).toHaveURL(towns);
		await expect(page.getByRole('alertdialog', { name: 'Leave the game?' })).toHaveCount(0);
	}
);

test(
	'Two Towns and a Boomdandy starts two towns with their own scripts',
	{ tag: '@rule-check' },
	async ({ page }) => {
		// https://ekins.blog/2026/04/29/two-towns-and-a-boomdandy-rules/
		// The two scripts come from BotC Scripts through our Worker.
		await page.route('**/api/botcscripts/**', async (route) => {
			const zombuul = /6382/.test(route.request().url());
			await route.fulfill({
				json: {
					scriptId: zombuul ? 6382 : 6383,
					versionId: zombuul ? 1 : 2,
					name: zombuul ? 'Zombuul town' : 'Leviathan town',
					version: '1.0.0',
					author: 'Ekin',
					content: [
						{ id: '_meta', name: zombuul ? 'Zombuul town' : 'Leviathan town', author: 'Ekin' },
						'washerwoman',
						'librarian',
						'investigator',
						'chef',
						'mayor',
						'saint',
						'boomdandy',
						'poisoner',
						zombuul ? 'zombuul' : 'leviathan'
					]
				}
			});
		});
		await page.goto('/new');
		await chooseMode(page, 'Two Towns and a Boomdandy');
		const panel = modesPanel(page);
		await expect(panel.getByRole('link', { name: /Zombuul/ })).toBeVisible();
		// Each town sets its own count on its own setup sheet (Trevor, 2026-10-19), split evenly
		// to start; towns further apart than the rules allow warn, and never block.
		await expect(panel.getByTestId('player-count')).toHaveCount(0);
		await expect(panel.getByTestId('town-1-player-count')).toHaveText('5');
		await expect(panel.getByTestId('town-2-player-count')).toHaveText('5');
		await expect(panel.getByRole('heading', { name: 'Town 2 setup sheet' })).toBeVisible();
		const warning = panel.getByTestId('town-sizes-warning');
		const town2 = panel.getByRole('region', { name: 'Town 2 setup sheet' });
		await pickNumber(town2, 'Players', 6);
		await expect(panel.getByTestId('town-2-player-count')).toHaveText('6');
		await expect(warning).toBeHidden();
		await pickNumber(town2, 'Players', 7);
		await expect(warning).toBeVisible();
		await expect(warning).toHaveText('The towns’ player counts differ by more than 1.');
		await pickNumber(town2, 'Players', 5);
		await expect(panel.getByTestId('town-2-player-count')).toHaveText('5');
		await expect(panel.getByTestId('town-1-player-count')).toHaveText('5');
		await panel.getByRole('button', { name: 'Create game' }).tap();

		// "Boomdandy and Mayor are guaranteed to be in play": the Boomdandy in the Zombuul town,
		// the Mayor in the other, each already chosen when its setup opens. Town 1's setup opens
		// first, and its bag opens town 2's (Trevor, 2026-10-18).
		await expect(page).toHaveURL(/\/setup$/);
		await expect(page.getByTestId('count-minion')).toHaveText('1');
		await expect(page.getByTestId('count-townsfolk')).toHaveText('0');
		// Required by the mode, so it can't be taken out; its lock is on and says why (Trevor,
		// 2026-10-22).
		await openStep(page, 'Characters');
		const boomdandy = page.locator('.ring-row', {
			has: page.locator('.main[data-character-id="boomdandy"]')
		});
		await boomdandy.locator('.main').tap();
		await expect(boomdandy.locator('.main')).toHaveAttribute('aria-pressed', 'true');
		await expect(page.getByText('Must be in the bag')).toBeVisible();
		await expect(boomdandy.getByTestId('lock-character')).toHaveAttribute('aria-pressed', 'true');
		// Clear never takes it out, so with only it chosen there is nothing to clear.
		await expect(page.getByRole('button', { name: 'Clear selection' })).toBeDisabled();
		const first = page.url();
		await pick(page, ['Washerwoman', 'Librarian', 'Investigator', 'Zombuul']);
		await buildBag(page);
		await expect(page).not.toHaveURL(first);
		await expect(page).toHaveURL(/\/setup$/);
		await expect(page.getByTestId('count-townsfolk')).toHaveText('1');
		await expect(page.getByTestId('count-minion')).toHaveText('0');
		// The last bag opens the review, and its Draw town 1's draw: each town draws its own players.
		await pick(page, ['Chef', 'Librarian', 'Poisoner', 'Leviathan']);
		await buildBag(page);
		await expect(page).toHaveURL(/\/towns\/[\w-]+\/review$/);
		await expect(page.getByTestId('review-town').nth(1)).toContainText('Mayor');
		await page.getByRole('button', { name: 'Draw', exact: true }).tap();
		await expect(page).toHaveURL(first.replace(/\/setup$/, '/draw'));

		const groupId = await page.evaluate(
			() => JSON.parse(localStorage.getItem('grim-games:town-groups:v1') ?? '[]')[0]?.groupId
		);
		await page.goto(`/towns/${groupId}`);
		await expect(page.getByTestId('town')).toHaveCount(2);
		await expect(page.getByTestId('town').first()).toContainText('Zombuul town');
		await expect(page.getByTestId('town').nth(1)).toContainText('Leviathan town');
		await expect(page.getByTestId('town-moves')).toHaveText('None before the end of day 1');
		await expect(page.getByRole('button', { name: 'Move a player' })).toBeDisabled();
		await noSidewaysScroll(page);
	}
);

test('a mode file someone wrote can be added, inspected and deleted', async ({ page }) => {
	// Trevor, 2026-10-17: modes are inspectable so people can add their own.
	await page.goto('/new');
	const panel = modesPanel(page);
	// Only a mode added on this device can be deleted.
	const picks = await openModesAndRules(page);
	await expect(picks.getByRole('button', { name: 'Delete Whale Buffet' })).toHaveCount(0);
	await picks.getByRole('button', { name: 'Import', exact: true }).tap();
	const dialog = page.getByRole('dialog', { name: 'Import', exact: true });
	// How to write one (Trevor, 2026-10-18): every part, with the rolling revision.
	await dialog.getByRole('button', { name: 'How to write a mode file' }).tap();
	const guide = page.getByRole('dialog', { name: 'Writing a mode file' });
	await expect(guide.getByTestId('mode-guide-version')).toContainText(/Format 2, revision \d+/);
	// Two panes: the sections listed, the chosen one beside them (Trevor, 2026-10-18); a phone
	// lists them behind Back.
	const sections = guide.getByRole('navigation', { name: 'Sections' });
	if (!(await sections.isVisible()))
		await guide.getByRole('button', { name: 'Sections', exact: true }).tap();
	// Every part of the one format for game modes and special rules (2026-11-01), less the five
	// that moved into the file's rules block (M61e), then each kind of game played its own way.
	const kinds = Object.keys(TABLE_READERS).length;
	await expect(sections.getByRole('button')).toHaveCount(23 + kinds);
	await sections.getByRole('button', { name: 'Character pool', exact: true }).tap();
	await expect(guide.locator('section[data-part="pool"]')).toBeVisible();
	if (!(await sections.isVisible()))
		await guide.getByRole('button', { name: 'Sections', exact: true }).tap();
	await sections.getByRole('button', { name: 'Deaths', exact: true }).tap();
	await expect(guide.locator('section[data-part="deaths"]')).toBeVisible();
	// A Fabled as a rule file (M103): the Angel, with its rule type and token.
	if (!(await sections.isVisible()))
		await guide.getByRole('button', { name: 'Sections', exact: true }).tap();
	await sections.getByRole('button', { name: 'A Fabled: the Angel', exact: true }).tap();
	await expect(guide.getByText('"group": "fabled"')).toBeVisible();
	// A whole game of elections: every object of the file, and Dry County's to start from.
	if (!(await sections.isVisible()))
		await guide.getByRole('button', { name: 'Sections', exact: true }).tap();
	await sections.getByRole('button', { name: 'A game of elections', exact: true }).tap();
	await expect(guide.locator('section[data-part="game.election.quests"]')).toBeVisible();
	await expect(guide.getByText('"id": "my-dry-county"')).toBeVisible();
	// A whole one night game, with One Night to start from.
	if (!(await sections.isVisible()))
		await guide.getByRole('button', { name: 'Sections', exact: true }).tap();
	await sections.getByRole('button', { name: 'A one night game', exact: true }).tap();
	await expect(guide.getByText('"id": "my-one-night"')).toBeVisible();
	await noSidewaysScroll(page);
	// The whole guide downloads as Markdown or plain text.
	await guide.getByRole('button', { name: 'Download the guide' }).tap();
	const [download] = await Promise.all([
		page.waitForEvent('download'),
		page.getByRole('button', { name: 'Markdown (.md)' }).tap()
	]);
	expect(download.suggestedFilename()).toBe('writing-a-mode-file.md');
	await guide.getByRole('button', { name: 'Close' }).first().tap();
	await expect(guide).toBeHidden();
	await dialog.getByTestId('import-text').fill('{"format": 2, "id": "Bad Id"}');
	await dialog.getByRole('button', { name: 'Confirm' }).tap();
	await expect(dialog.getByRole('status')).toContainText('id: must be lower-case');
	await expect(dialog.getByRole('status')).toContainText('sources: must be a list of links');

	const mine = {
		format: 2,
		revision: 8,
		id: 'tiny-buffet',
		name: 'Tiny Buffet',
		games: [{ id: 'botc', version: BOTC_VERSION }],
		sources: [{ title: 'Our group', url: 'https://example.com/tiny' }],
		setup: {
			pool: { kind: 'all-characters' },
			restricted: { banned: ['pithag'] },
			assignment: { kind: 'choose-own', when: 'first-night', reconsider: false }
		}
	};
	// A part the Storyteller runs says what they do (Trevor, 2026-10-19).
	await dialog.getByTestId('import-text').fill(JSON.stringify(mine));
	await dialog.getByRole('button', { name: 'Confirm' }).tap();
	await expect(dialog.getByRole('status')).toContainText(
		'setup.assignment.instructions: the Storyteller runs this section'
	);
	const instructions = 'Each player picks any character of the type they drew.';
	mine.setup.assignment = {
		...mine.setup.assignment,
		instructions
	} as typeof mine.setup.assignment;
	await dialog.getByTestId('import-text').fill(JSON.stringify(mine));
	await dialog.getByRole('button', { name: 'Confirm' }).tap();
	await expect(dialog).toHaveCount(0);
	// Added, it is picked.
	await expect(
		picks.getByRole('checkbox', { name: 'Tiny Buffet (Beta)', includeHidden: true })
	).toBeChecked();
	await picks.getByRole('button', { name: 'Inspect Tiny Buffet' }).tap();
	const inspect = page.getByRole('dialog', { name: 'Tiny Buffet' });
	await expect(inspect.locator('[data-part="assignment"] tr').first()).toHaveText(
		`Storyteller instructions${instructions}`
	);
	await inspect.getByRole('button', { name: 'Close' }).first().tap();
	await expect(inspect).toHaveCount(0);
	await picks.getByRole('button', { name: 'Close' }).tap();
	const modes = modesAndRules(page);
	await expect(modes).toContainText('Tiny Buffet');
	await expect(
		panel.getByRole('button', { name: /^Restricted characters/ }).locator('.count-badge')
	).toHaveText('1');

	// It stays on this device.
	await page.reload();
	await chooseMode(page, 'Tiny Buffet');
	const again = await openModesAndRules(page);
	await again.getByRole('button', { name: 'Delete Tiny Buffet' }).tap();
	await page.getByRole('alertdialog').getByRole('button', { name: 'Confirm' }).tap();
	await expect(
		again.getByRole('checkbox', { name: betaName('Tiny Buffet'), includeHidden: true })
	).toHaveCount(0);
	await again.getByRole('button', { name: 'Close' }).tap();
	await expect(modes).not.toContainText('Tiny Buffet');
	await noSidewaysScroll(page);
});

test(
	'A Script of Infinite Possibilities rolls hidden characters from off the script into the selection',
	{ tag: '@rule-check' },
	async ({ page }) => {
		// https://chillclocktower.com/2024/04/28/a-script-of-infinite-possibilities/; Trevor,
		// 2026-10-18: "Any script, with 1-4 hidden extra characters from off the script".
		// A fixed random() keeps every row, so the roll is the same each run.
		await page.addInitScript(() => (Math.random = () => 0.99));
		await page.goto('/new');
		const panel = modesPanel(page);
		await chooseScript(page, 'Trouble Brewing', panel);
		await panel.getByRole('button', { name: 'Create game' }).tap();
		await chooseRulesOnSetup(page, 'A Script of Infinite Possibilities');
		// Picked on Character selection, no step of their own (Trevor, 2026-10-29).
		await expect(page).toHaveURL(/\/game\/[\w-]+\/setup$/);
		await openStep(page, 'Characters');
		await expect(page.getByTestId('setup-off-script')).toContainText('Off the script');
		const extras = page.getByTestId('extras').locator('li');
		// Up to four, one of each type (Trevor, 2026-10-19).
		await expect(extras).toHaveCount(4);
		await expect(extras.nth(0)).toContainText('Townsfolk');
		await expect(extras.nth(1)).toContainText('Outsider');
		await expect(extras.nth(2)).toContainText('Minion');
		await expect(extras.nth(3)).toContainText('Demon');
		// Any range that holds the real number, within 1 to 4 (Trevor, 2026-10-19).
		const fewest = page.getByRole('combobox', {
			name: 'Fewest hidden characters to tell the table'
		});
		const most = page.getByRole('combobox', { name: 'Most hidden characters to tell the table' });
		await expect(fewest).toContainText('3');
		await expect(most).toContainText('4');
		// Rolling one again swaps it for another off-script character of the same type.
		const reroll = extras.nth(0).getByRole('button', { name: /^Roll again instead of / });
		const before = await reroll.getAttribute('aria-label');
		await reroll.tap();
		await expect(
			extras.nth(0).getByRole('button', { name: /^Roll again instead of / })
		).not.toHaveAttribute('aria-label', before!);
		// The Storyteller can choose the character, or leave a row empty.
		await extras.nth(1).getByRole('button', { name: 'Choose a hidden Outsider' }).tap();
		const picker = page.getByRole('dialog', { name: 'Choose a hidden Outsider' });
		await picker.getByRole('searchbox').fill('Goon');
		await picker.getByRole('button', { name: /^Goon\b/ }).tap();
		await expect(picker).toBeHidden();
		await expect(extras.nth(1)).toContainText('Goon');
		// A long name ends in "…" in its badge; the row's tools keep their place (Trevor,
		// 2026-10-23: "long name pushes rest of stuff to side").
		await extras.nth(2).getByRole('button', { name: 'Choose a hidden Minion' }).tap();
		const minions = page.getByRole('dialog', { name: 'Choose a hidden Minion' });
		await minions.getByRole('searchbox').fill('Devil');
		await minions.getByRole('button', { name: /^Devil.s Advocate\b/ }).tap();
		await expect(minions).toBeHidden();
		await expect(extras.nth(2)).toContainText(/Devil.s Advocate/);
		const row = (await extras.nth(2).boundingBox())!;
		const clear = (await extras
			.nth(2)
			.getByRole('button', { name: 'Clear the hidden Minion' })
			.boundingBox())!;
		expect(clear.x + clear.width).toBeLessThanOrEqual(row.x + row.width + 1);
		await noSidewaysScroll(page);
		await extras.nth(2).getByRole('button', { name: 'Clear the hidden Minion' }).tap();
		await expect(extras.nth(2)).toContainText('None');
		await extras.nth(3).getByRole('button', { name: 'Clear the hidden Demon' }).tap();
		await expect(fewest).toContainText('1');
		await expect(most).toContainText('3');
		// "The story teller puts in 2, any statement that includes 2 would be accurate 1-3, 1-4,
		// 2-3, 2": the exact number, or a wider range.
		await fewest.tap();
		await page.getByRole('option', { name: '2', exact: true }).tap();
		await most.tap();
		await expect(page.getByRole('option')).toHaveText(['2', '3', '4']);
		await page.getByRole('option', { name: '2', exact: true }).tap();
		await expect(page.getByTestId('extras-range')).toContainText('Tell the table:');
		await expect(fewest).toContainText('2');
		await expect(most).toContainText('2');
		await noSidewaysScroll(page);

		const hidden = await page
			.getByTestId('extras')
			.locator('[data-character-id]')
			.evaluateAll((els) => els.map((el) => el.getAttribute('data-character-id')!));
		expect(hidden).toHaveLength(2);
		// Off the script but chosen for the bag: listed under their own types (Trevor,
		// 2026-10-18), and not marked as off the script, since the rule put them in play
		// (Trevor, 2026-10-23).
		await expect(page.getByTestId('count-townsfolk')).toHaveText('1');
		await expect(page.getByTestId('count-outsider')).toHaveText('1');
		await expect(page.getByTestId('count-minion')).toHaveText('0');
		await expect(page.locator('.ring-row[data-dashed]')).toHaveCount(0);
		const first = page.locator(`.main[data-character-id="${hidden[0]}"]`);
		await expect(first).toHaveAttribute('aria-pressed', 'true');
		await expect(page.locator('.ring-row', { has: first })).not.toContainText('Not on script');
		// Taking one out keeps it listed, so it can go back in.
		await first.tap();
		await expect(page.getByTestId('count-townsfolk')).toHaveText('0');
		await expect(first).toHaveAttribute('aria-pressed', 'false');
		await expect(page.locator(`.main[data-character-id="${hidden[1]}"]`)).toBeVisible();
	}
);

test('with no hidden character, Infinite Possibilities says how many are needed', async ({
	page
}) => {
	await page.goto('/new');
	await modesPanel(page).getByRole('button', { name: 'Create game' }).tap();
	await chooseRulesOnSetup(page, 'A Script of Infinite Possibilities');
	await expect(page).toHaveURL(/\/setup$/);
	await openStep(page, 'Characters');
	const extras = page.getByTestId('extras').locator('li');
	await expect(extras).toHaveCount(4);
	const needed = page.getByTestId('extras-needed');
	await expect(needed).toBeHidden();
	// The roll fills at least one row.
	await expect(
		extras.getByRole('button', { name: /^Roll again instead of / }).first()
	).toBeVisible();
	// One row of each type (Trevor, 2026-10-19).
	for (const [i, type] of ['Townsfolk', 'Outsider', 'Minion', 'Demon'].entries()) {
		const clear = extras.nth(i).getByRole('button', { name: `Clear the hidden ${type}` });
		if (await clear.isEnabled()) await clear.tap();
	}
	// Build bag waits until the rule is complete (Trevor, 2026-10-30); its line is always there.
	await expect(needed).toBeVisible();
	await expect(needed).toHaveText('1–4 needed');
	await expect(page.getByTestId('setup-next')).toBeDisabled();
});

test(
	'Flesh and Bone runs a campaign: the next game adds a Demon once the current game has ended',
	{ tag: '@rule-check' },
	async ({ page }) => {
		// https://fleshandbone.app/rules.php
		await page.goto('/new');
		await chooseMode(page, 'Flesh and Bone');
		const panel = modesPanel(page);
		// No campaign yet: a new one starts from the chosen script.
		await expect(panel.getByRole('combobox', { name: 'Campaign' })).toHaveCount(0);
		await chooseScript(page, 'Trouble Brewing', panel);
		await panel.getByRole('button', { name: 'Create game' }).tap();
		await expect(page).toHaveURL(/\/game\/[\w-]+/);
		const { campaignId, gameId } = await page.evaluate(() => {
			const [c] = JSON.parse(localStorage.getItem('grim-games:campaigns:v1') ?? '[]');
			return { campaignId: c.campaignId as string, gameId: c.games[0].gameId as string };
		});

		await page.goto(`/campaigns/${campaignId}`);
		await expect(page.getByRole('heading', { name: 'Flesh and Bone', level: 1 })).toBeVisible();
		const games = page.getByTestId('campaign-games').locator('li');
		await expect(games).toHaveCount(1);
		await expect(page.getByTestId('campaign-eliminated')).toHaveText('None');
		const next = page.getByRole('button', { name: 'Next game' });
		await expect(next).toBeDisabled();
		await expect(page.getByTestId('campaign-next-hint')).toHaveText(
			'End the current game to start the next'
		);
		await noSidewaysScroll(page);

		// Ending the game itself is covered by the grimoire tests; here it is recorded directly.
		await page.evaluate((id) => {
			localStorage.setItem(
				'grim-games:ended-games:v1',
				JSON.stringify({ [id]: { endedAt: Date.now(), winner: 'good' } })
			);
		}, gameId);
		await page.reload();
		await expect(next).toBeEnabled();
		await next.tap();
		const plan = page.getByRole('dialog', { name: 'Next game' });
		await expect(plan.getByTestId('campaign-plan')).toContainText('Executed');
		// Nobody was executed, so the script changes by one more Demon.
		const changes = plan.getByTestId('campaign-changes').locator('li');
		await expect(changes).toHaveCount(1);
		await expect(changes.first()).toContainText('Added');
		await plan.getByRole('button', { name: 'Confirm', exact: true }).tap();
		await expect(page).toHaveURL(/\/game\/[\w-]+\/setup$/);

		await page.goto(`/campaigns/${campaignId}`);
		await expect(games).toHaveCount(2);
		await expect(games.nth(0)).toContainText('Ended');
		await expect(next).toBeDisabled();

		// Every version of the living script is in the Library (Trevor, 2026-10-18).
		await page.goto('/library');
		await page.getByTestId('library-sidebar').getByRole('combobox', { name: 'Kinds' }).tap();
		await page.getByRole('option', { name: 'Campaigns', exact: true }).tap();
		const campaigns = page.getByTestId('library-campaigns').locator('tbody tr');
		await expect(campaigns).toHaveCount(1);
		await expect(campaigns.first()).toContainText('Flesh and Bone');
		await expect(campaigns.first()).toContainText('2 versions');
		await campaigns.first().getByRole('button').tap();
		const versions = page.getByRole('dialog', { name: 'Flesh and Bone' });
		await expect(versions.getByTestId('campaign-script-scroll')).toContainText('game 2');
		await expect(versions.getByRole('link', { name: 'Campaign' })).toBeVisible();

		// New game asks which campaign; an ongoing one plays a saved version, the latest unless
		// changed (Trevor, 2026-10-18).
		await page.goto('/new');
		await chooseMode(page, 'Flesh and Bone');
		const campaign = panel.getByRole('combobox', { name: 'Campaign' });
		await expect(campaign).toContainText('New campaign');
		await campaign.tap();
		await page.getByRole('option', { name: /Trouble Brewing/ }).tap();
		await expect(panel.getByTestId('script-choice')).toHaveCount(0);
		const version = panel.getByRole('combobox', { name: 'Script version' });
		await expect(version).toContainText('Game 2');
		await version.tap();
		await page.getByRole('option', { name: /^Game 1/ }).tap();
		await panel.getByRole('button', { name: 'Create game' }).tap();
		await expect(page).toHaveURL(/\/game\/[\w-]+/);
		await page.goto(`/campaigns/${campaignId}`);
		await expect(games).toHaveCount(3);
	}
);

test(
	'Specters: spectators vote on their phones and the Storyteller sees the count',
	{ tag: '@rule-check' },
	async ({ page, browser }, testInfo) => {
		// https://www.youtube.com/watch?v=-R34QbIgDh8
		await page.goto('/new');
		const panel = modesPanel(page);
		await chooseScript(page, 'Trouble Brewing', panel);
		await panel.getByRole('button', { name: 'Create game' }).tap();
		await chooseRulesOnSetup(page, 'Specters');
		await expect(page).toHaveURL(/\/game\/[\w-]+/);
		const gameId = new URL(page.url()).pathname.split('/')[2];

		await page.goto(`/game/${gameId}/room`);
		// Read the code once the room is open: before that the share code isn't the room's yet.
		await expect(page.getByRole('status').filter({ hasText: 'Connected' })).toBeVisible();
		const shareCode = page.getByTestId('share-code');
		await expect(shareCode).toHaveText(/^\s*\d{3}\s?\d{3}\s*$/);
		const code = (await shareCode.textContent())!.replace(/\s/g, '');

		// Specters opens over the board from Game info (Trevor, 2026-10-18: the grimoire stays in
		// reach). Where the corner has no room for the name before setup, the pane's Session has it.
		await page.goto(`/game/${gameId}`);
		await openGameInfo(page);
		await page
			.getByRole('dialog', { name: 'Game info', exact: true })
			.getByRole('button', { name: 'Specters vote and ability' })
			.tap();
		const sheet = page.getByRole('dialog', { name: 'Specters vote and ability' });
		// The rule behind the sheet sits at its top (Trevor, 2026-10-23).
		await expect(sheet.getByTestId('rule-header')).toContainText('Specters');
		await expect(sheet.getByRole('button', { name: 'Inspect Specters' })).toBeVisible();
		await expect(sheet).toBeVisible();
		await expect(page).toHaveURL(new RegExp(`/game/${gameId}$`));
		// The Storyteller sets the ability: the Wizard's by default, or their own words.
		await expect(sheet.getByRole('button', { name: 'Wizard' })).toBeVisible();
		await sheet.getByRole('combobox', { name: 'Kind of ability' }).tap();
		await page.getByRole('option', { name: 'Custom' }).tap();
		await sheet.getByRole('textbox', { name: 'Ability' }).fill('Swap two players’ seats');

		// A phone without a seat is a spectator.
		const phoneContext = await browser.newContext({ ...testInfo.project.use });
		const phone = await phoneContext.newPage();
		await phone.goto(`/join/${code}`);
		await expectInRoom(phone);
		await expect(page.getByTestId('specters-room')).toHaveText('0/1 spectators voted');
		// Only phones connected now count: the room keeps every phone that joined (2026-10-25).
		const leaverContext = await browser.newContext({ ...testInfo.project.use });
		const leaver = await leaverContext.newPage();
		await leaver.goto(`/join/${code}`);
		await expectInRoom(leaver);
		await expect(page.getByTestId('specters-room')).toHaveText('0/2 spectators voted');
		await leaverContext.close();
		await expect(page.getByTestId('specters-room')).toHaveText('0/1 spectators voted');

		await sheet.getByRole('button', { name: 'Open vote' }).tap();
		const vote = phone.getByRole('dialog', { name: 'Spectators’ vote' });
		await expect(vote).toBeVisible();
		await expect(vote.getByTestId('spectator-ability')).toHaveText('Swap two players’ seats');
		await vote.getByRole('button', { name: /^2\s*Seat 2$/ }).tap();
		await expect(vote.getByRole('button', { name: /^2\s*Seat 2$/ })).toHaveAttribute(
			'aria-pressed',
			'true'
		);
		await expect(page.getByTestId('specters-room')).toHaveText('1/1 spectators voted');
		const tally = page.getByTestId('specters-tally').locator('li');
		await expect(tally.nth(1)).toHaveAttribute('data-most', 'true');
		await expect(tally.nth(1)).toContainText('1');

		// Closing the vote closes it on the phone; the count stays for the Storyteller.
		await sheet.getByRole('button', { name: 'Close vote' }).tap();
		await expect(vote).toBeHidden();
		await expect(tally.nth(1)).toHaveAttribute('data-most', 'true');
		await noSidewaysScroll(page);
		await phoneContext.close();
	}
);

test('New game shows each script’s author under its name, and its versions in a drop-down', async ({
	page
}) => {
	await page.addInitScript(() => {
		localStorage.setItem(
			'grim-games:scripts:quick-play',
			JSON.stringify({
				schemaVersion: 1,
				scriptId: 'quick-play',
				name: 'Byline Test',
				json: [{ id: '_meta', name: 'Byline Test', author: 'Test Author' }, 'washerwoman', 'imp'],
				source: { kind: 'botcscripts', scriptId: 1, version: '2.1' },
				addedAt: 1,
				lastUsedAt: 1,
				revision: 1
			})
		);
	});
	await page.goto('/new');
	// Under the picker once chosen, on a line that was already there (Trevor, 2026-10-19):
	// Saved chooses the most recent saved script. Its version is a drop-down, kept in
	// place but hidden while an official script is chosen (Trevor, 2026-11-15).
	const line = page.getByTestId('chosen-script');
	const version = page.getByRole('combobox', { name: 'Script version' });
	await expect(version).toBeHidden();
	const before = await line.boundingBox();
	await chooseCustom(page);
	await expect(page.getByTestId('chosen-script').getByTestId('script-byline')).toHaveText(
		'by Test Author'
	);
	await expect(version).toContainText('v2.1');
	expect((await line.boundingBox())?.height).toBe(before?.height);
	// In the Choose a script sheet's list too, on Standard and in a mode alike.
	const sheet = page.getByTestId('script-sheet');
	const option = sheet.getByRole('button').filter({ hasText: 'Byline Test' });
	await openCustomSheet(page);
	await expect(option).toContainText('by Test Author');
	await expect(option).toContainText('2.1');
	await page.keyboard.press('Escape');
	await expect(sheet).toBeHidden();
	await chooseMode(page, 'Flesh and Bone');
	await openCustomSheet(page);
	await expect(option).toContainText('by Test Author');
});

test('a BotC Scripts script offers every version it has, and Game info links its page', async ({
	page
}) => {
	// Trevor, backlog L14: "a script with multiple versions shows only the saved version",
	// and the script name in Game info links to its source page.
	await page.addInitScript(() => {
		localStorage.setItem(
			'grim-games:scripts:quick-play',
			JSON.stringify({
				schemaVersion: 1,
				scriptId: 'quick-play',
				name: 'Many Versions',
				json: [{ id: '_meta', name: 'Many Versions', author: 'Test Author' }, 'washerwoman', 'imp'],
				source: { kind: 'botcscripts', scriptId: 7, version: '2.1' },
				addedAt: 1,
				lastUsedAt: 1,
				revision: 1
			})
		);
	});
	await page.route('**/api/botcscripts/versions/7', (route) =>
		route.fulfill({ json: { scriptId: 7, latest: '2.2', versions: ['2.2', '2.1', '2.0'] } })
	);
	// The version arrives only when the test says, so its loading state can be seen.
	let release = () => {};
	const held = new Promise<void>((done) => (release = done));
	await page.route('**/api/botcscripts/script/7/2.2', async (route) =>
		held.then(() =>
			route.fulfill({
				json: {
					scriptId: 7,
					versionId: 70,
					name: 'Many Versions',
					version: '2.2',
					author: 'Test Author',
					content: [{ id: '_meta', name: 'Many Versions', author: 'Test Author' }, 'chef', 'imp']
				}
			})
		)
	);
	await page.goto('/new');
	await chooseCustom(page);
	const version = page.getByRole('combobox', { name: 'Script version' });
	await expect(version).toContainText('v2.1');
	await version.tap();
	await expect(page.getByRole('option')).toHaveText([/v2\.2/, /v2\.1/, /v2\.0/]);
	await page.getByRole('option', { name: /v2\.2/ }).tap();
	// While it loads, a spinner sits on the drop-down, which waits (Trevor, 2026-10-22).
	const loading = page.getByTestId('version-loading');
	await expect(loading).toBeVisible();
	await expect(loading).toHaveAccessibleName('Loading this version…');
	await expect(version).toBeDisabled();
	const box = (await version.boundingBox())!;
	release();
	await expect(loading).toHaveCount(0);
	await expect(version).toContainText('v2.2');
	expect(await version.boundingBox()).toEqual(box);
	// The chosen script's source page opens from New game too (Trevor, 2026-10-22).
	await expect(
		page.getByTestId('chosen-script').getByRole('link', { name: "Open the script's source page" })
	).toHaveAttribute('href', /\/script\/7\/2\.2/);
	await page.getByRole('button', { name: 'Create game' }).tap();
	await toBoard(page);

	await openGameInfo(page);
	const info = page.getByTestId('game-info');
	await expect(info.getByRole('link', { name: 'Many Versions' })).toHaveAttribute(
		'href',
		/\/script\/7\/2\.2/
	);
	await expect(info.locator('[data-field="version"] td:last-child')).toHaveText('2.2');
	// Its file is saved from beside its name (Trevor, 2026-10-22, plan G3; 2026-10-27).
	await expect(page.getByTestId('share-source')).toHaveCount(0);
	await expect(
		info.locator('[data-field="script"]').getByTestId('game-info-download')
	).toBeVisible();
	const download = page.waitForEvent('download');
	await page.getByTestId('game-info-download').tap();
	const file = await download;
	expect(file.suggestedFilename()).toBe('many-versions.json');
	const json = JSON.parse(await readFile((await file.path())!, 'utf8')) as unknown[];
	expect(json).toContainEqual(expect.objectContaining({ id: '_meta', name: 'Many Versions' }));
	expect(json).toContain('chef');
});

test('Game info opens a special rule in full when tapped, and a base script links no page', async ({
	page
}) => {
	// Trevor, 2026-10-22 (plan G5): "allow clicking game mode or special rules in game info to
	// see exact detalis of that game mode".
	await page.goto('/new');
	await pickScript(page, 'Trouble Brewing');
	await modesPanel(page).getByRole('button', { name: 'Create game' }).tap();
	await chooseRulesOnSetup(page, 'Stowed Away');
	await toBoard(page);
	await openGameInfo(page);
	const info = page.getByTestId('game-info');
	// Standard is no mode to open; the rule's name opens its About, parts and rule file.
	await expect(info.locator('[data-field="mode"] td:last-child button')).toHaveCount(0);
	// A base script has no source page: the wiki is never linked (Trevor, 2026-12-17).
	await expect(info.getByText('Trouble Brewing').first()).toBeVisible();
	await expect(info.getByRole('link', { name: 'Trouble Brewing' })).toHaveCount(0);
	await info.getByRole('button', { name: 'Inspect Stowed Away' }).tap();
	const inspect = page.getByRole('dialog', { name: 'Stowed Away' });
	await expect(inspect.getByTestId('mode-about')).toBeVisible();
	await expect(inspect.getByRole('button', { name: 'Rule file', exact: true })).toBeVisible();
	await noSidewaysScroll(page);
});

test('New game links no wiki page for the game or a base script', async ({ page }) => {
	// Trevor, 2026-12-17: the app never links the BotC wiki.
	await page.goto('/new');
	await chooseScript(page, 'Bad Moon Rising');
	await expect(
		page.getByTestId('chosen-script').getByRole('button', { name: "Open the script's source page" })
	).toBeDisabled();
	await expect(page.locator('a[href*="wiki.bloodontheclocktower.com"]')).toHaveCount(0);
});

test('a custom script without a version shows N/A as its version', async ({ page }) => {
	// Trevor, 2026-10-19: N/A in the version drop-down, not an empty one.
	await page.addInitScript(() => {
		localStorage.setItem(
			'grim-games:scripts:quick-play',
			JSON.stringify({
				schemaVersion: 1,
				scriptId: 'quick-play',
				name: 'No Version Test',
				json: [{ id: '_meta', name: 'No Version Test' }, 'washerwoman', 'imp'],
				source: { kind: 'file', fileName: 'no-version.json' },
				addedAt: 1,
				lastUsedAt: 1,
				revision: 1
			})
		);
	});
	await page.goto('/new');
	const version = page.getByRole('combobox', { name: 'Script version' });
	await expect(version).toBeHidden();
	await chooseCustom(page);
	await expect(page.getByTestId('script-choice')).toHaveText('No Version Test');
	await expect(version).toHaveText('N/A');
	await expect(version).toBeDisabled();
	// A file has no page: the source button stays in place, disabled, naming the file.
	await expect(
		page.getByRole('button', { name: 'No source page (no-version.json)' })
	).toBeDisabled();
});

test('a collection, then a script: nothing moves, and Find more scripts opens the sheet', async ({
	page
}) => {
	// Trevor, 2026-12-16: script collections in place of Official or Custom (option B, two
	// drop-downs side by side); 2026-11-06, option B: one sheet with this device's scripts,
	// online sources and Import, never leaving New game.
	await page.goto('/new');
	const collection = page.getByTestId('script-collection');
	const script = page.getByTestId('script-choice');
	await expect(collection).toHaveText('Starter');
	await expect(script).toHaveText('Trouble Brewing');
	await collection.tap();
	await expect(page.getByRole('option')).toHaveText([
		'Starter',
		'First games',
		'Crowd favourites',
		'Teensy',
		'Bloodbath',
		'Find more scripts'
	]);
	await page.keyboard.press('Escape');
	// Another collection chooses its first script; nothing below moves.
	const create = page.getByRole('button', { name: 'Create game' });
	await collection.scrollIntoViewIfNeeded();
	const before = await create.boundingBox();
	await chooseCollection(page, 'Crowd favourites');
	await expect(script).toHaveText('Catfishing');
	await expect(page.getByTestId('chosen-script').getByTestId('script-byline')).toHaveText(
		'by Emily'
	);
	expect(await create.boundingBox()).toEqual(before);
	// Custom with nothing saved: its list says None, and nothing below moves.
	await chooseCustom(page);
	await expect(script).toHaveCount(0);
	await expect(page.getByTestId('script-list')).toContainText('None');
	expect(await create.boundingBox()).toEqual(before);
	await openCustomSheet(page);
	const sheet = page.getByTestId('script-sheet');
	await sheet.getByRole('searchbox', { name: 'Find a script' }).fill('no such script');
	await expect(sheet).toContainText('None');
	// Nothing in the list leaves New game.
	await expect(sheet.getByRole('link')).toHaveCount(0);
	await expect(
		page
			.getByRole('dialog', { name: 'Choose a script' })
			.getByRole('button', { name: 'Import', exact: true })
	).toBeVisible();
	await page.keyboard.press('Escape');
	await expect(sheet).toBeHidden();
	await expect(page).toHaveURL(/\/new$/);
	await chooseScript(page, 'Trouble Brewing');
	await expect(collection).toHaveText('Starter');
});

test('New game groups its settings in cards, and the script is a line in a list beside its preview', async ({
	page
}) => {
	// Trevor, 2026-12-17: "i don't want these floating" (option A, Cards), and "only dropdown
	// for collection, script becomes a list, because it gets previewed next to it".
	await page.goto('/new');
	for (const name of ['Game', 'Host', 'Players', 'Modes and rules', 'Script', 'Script preview']) {
		await expect(page.getByRole('heading', { level: 2, name, exact: true })).toBeVisible();
	}
	const list = page.getByTestId('script-list');
	await expect(list.getByTestId('script-choice')).toHaveText('Trouble Brewing');
	await list.getByText('Bad Moon Rising', { exact: true }).tap();
	await expect(list.getByTestId('script-choice')).toHaveText('Bad Moon Rising');
	await expect(
		page.getByTestId('script-preview').getByRole('heading', { name: 'Bad Moon Rising' })
	).toBeVisible();
	// The list keeps its height in every collection, so nothing under it moves.
	const before = await list.boundingBox();
	await chooseCollection(page, 'Crowd favourites');
	expect((await list.boundingBox())?.height).toBe(before?.height);
});

test('every game gets the same New game cards, off where the game cannot use them yet', async ({
	page
}) => {
	// Trevor, 2026-12-19: "these items on the new game screen should not disappear for each game.
	// they should appear for all games".
	await page.goto('/new');
	const keepSeats = page.getByRole('checkbox', { name: 'Keep seats' });
	const hostChoice = page.getByRole('combobox', { name: 'Host' });
	const room = page.getByRole('combobox', { name: 'Room', exact: true });
	const isPublic = page.getByRole('checkbox', { name: 'Public', exact: true });
	for (const [game, how, unlisted] of [
		[
			'Imposter (Beta)',
			'The app runs Imposter. Players can join on their own devices.',
			'Not in this game yet'
		],
		[
			'Dry County (Beta)',
			'The app runs Dry County. Players can join on their own devices.',
			'Not in this game yet'
		]
	] as const) {
		await chooseGame(page, game);
		for (const name of ['Game', 'Host', 'Players', 'Visibility']) {
			await expect(page.getByRole('heading', { level: 2, name, exact: true })).toBeVisible();
		}
		await expect(page.getByTestId('game-about')).toBeVisible();
		await expect(hostChoice).toBeDisabled();
		await expect(page.getByTestId('host-hint')).toHaveText(how);
		// No game of it yet, so no players to keep; it has no board for a room.
		// Each switch says why beside it (Trevor, 2026-12-22, option B).
		await expect(keepSeats).toBeDisabled();
		await expect(keepSeats).toHaveAccessibleDescription('No last game yet');
		await expect(room).toBeDisabled();
		await expect(isPublic).toBeDisabled();
		await expect(isPublic).toHaveAccessibleDescription(unlisted);
	}
	// Back to a game with a board: its host is chosen again, and Public goes by it.
	await chooseGame(page, 'Werewolf');
	await expect(hostChoice).toBeEnabled();
	await expect(isPublic).toBeEnabled();
	await expect(isPublic).toHaveAccessibleDescription('');
	// The listing is there to edit only while the game is Public.
	await expect(page.getByRole('button', { name: 'Public listing' })).toHaveCount(0);
	await page.goto('/');
	await page.goto('/new#public');
	await expect(page.getByRole('button', { name: 'Public listing' })).toBeVisible();
});

test('Keep seats offers a word game its last players, or none when it is off', async ({ page }) => {
	await createGame(page, 'Imposter (Beta)', /\/imposter$/);
	await addPlayers(page, ['Ann', 'Ben', 'Cat', 'Dan']);
	await page.getByRole('button', { name: 'Start', exact: true }).tap();
	await expect(page.getByTestId('word-game-card')).toBeVisible();

	await page.goto('/new');
	await chooseGame(page, 'Imposter (Beta)');
	const keepSeats = page.getByRole('checkbox', { name: 'Keep seats' });
	await expect(keepSeats).toBeChecked();
	await page.getByRole('button', { name: 'Create game' }).tap();
	const players = page.getByTestId('word-game-player');
	await expect(players).toHaveText([/Ann/, /Ben/, /Cat/, /Dan/]);

	await page.goto('/new');
	await chooseGame(page, 'Imposter (Beta)');
	await page.getByText('Keep seats', { exact: true }).tap();
	await expect(keepSeats).not.toBeChecked();
	await page.getByRole('button', { name: 'Create game' }).tap();
	await expect(page.getByTestId('word-game-add-player')).toBeVisible();
	await expect(players).toHaveCount(0);
});

test('the Game card says what the chosen game is, as the Game mode card does for the mode', async ({
	page
}) => {
	// Trevor, 2026-12-18, option A: Description, Authors and Additional resources under the Game
	// drop-down.
	await page.goto('/new');
	const about = page.getByTestId('game-about');
	// Trevor approved each game's summary word for word ("Those are fine for now").
	await expect(about).toContainText('A social deduction game run by a Storyteller.');
	// The wiki is never linked (Trevor, 2026-12-17), so Clocktower has no source page.
	await expect(about.getByRole('link')).toHaveCount(0);
	await chooseGame(page, 'Werewolf');
	await expect(about).toContainText('Werewolves secretly kill a villager each night');
	await expect(about.getByRole('link', { name: 'eblong.com' })).toBeVisible();
});

test('How to win opens the Script preview: each team, the game mode and the script’s characters', async ({
	page
}) => {
	// Trevor, 2026-12-17, option B: "a win-condition space that showcases how each team wins,
	// or if special win cons are potentially in play based upon the game or script".
	await page.goto('/new');
	const win = page.getByTestId('script-preview').getByTestId('how-to-win').first();
	await expect(win.getByRole('button', { name: 'How to win' })).toBeVisible();
	await expect(win).toContainText('Every Demon is dead.');
	// Trevor: evil's two players left alive include the Demon.
	await expect(win).toContainText('Only 2 players are alive, and one is the Demon.');
	// Trouble Brewing: the Saint and the Mayor change how the game is won; the Imp only keeps it
	// going.
	const characters = win.getByTestId('how-to-win-characters');
	await expect(characters).toContainText('Saint');
	await expect(characters).toContainText('Mayor');
	await expect(characters).not.toContainText('Imp');
	await page.getByTestId('script-list').getByText('Sects & Violets', { exact: true }).tap();
	for (const name of ['Klutz', 'Evil Twin', 'Vortox']) await expect(characters).toContainText(name);
	await expect(win.getByTestId('how-to-win-mode')).toHaveCount(0);
	// A game mode with its own way to win adds its line, in every town's preview. Its two
	// scripts come from BotC Scripts through our Worker.
	await page.route('**/api/botcscripts/**', async (route) => {
		const zombuul = /6382/.test(route.request().url());
		const name = zombuul ? 'Zombuul town' : 'Leviathan town';
		await route.fulfill({
			json: {
				scriptId: zombuul ? 6382 : 6383,
				versionId: 1,
				name,
				version: '1.0.0',
				author: 'Ekin',
				content: [{ id: '_meta', name, author: 'Ekin' }, 'mayor', zombuul ? 'zombuul' : 'leviathan']
			}
		});
	});
	await chooseMode(page, 'Two Towns and a Boomdandy');
	const modeLines = page.getByTestId('script-preview').getByTestId('how-to-win-mode');
	await expect(modeLines).toHaveCount(2);
	await expect(modeLines.first()).toContainText('Two Towns and a Boomdandy');
	await expect(modeLines.first()).toContainText('after day 5');
});

test(
	'special rules stack on a mode: two at once, a conflict warns, and the game starts anyway',
	{ tag: '@rule-check' },
	async ({ page }) => {
		// Whale Buffet plays every character; Infinite Possibilities adds hidden extras to a
		// script, so the two set the character pool differently (format-design.md: warn, never
		// stop the game).
		await page.goto('/new');
		await chooseMode(page, 'Whale Buffet');
		await modesPanel(page).getByRole('button', { name: 'Create game' }).tap();
		await chooseRulesOnSetup(page, 'Stowed Away', 'A Script of Infinite Possibilities');
		await page.getByTestId('setup-special-rules').tap();
		const dialog = page.getByRole('dialog', { name: 'Special rules' });
		// Conflicts come first, in plain words, with each side's description, Inspect and switch
		// (Trevor, 2026-10-22).
		const conflicts = dialog.getByTestId('rule-conflicts');
		await expect(conflicts).toContainText(
			'Both change “Character pool” in different ways, so only one can apply.'
		);
		await expect(conflicts).toContainText('Game mode: Whale Buffet');
		await expect(conflicts.getByRole('button', { name: 'Inspect Whale Buffet' })).toBeVisible();
		const infinite = conflicts.getByRole('checkbox', {
			name: 'A Script of Infinite Possibilities',
			includeHidden: true
		});
		await expect(infinite).toBeChecked();
		const conflictsBox = await conflicts.boundingBox();
		const listBox = await dialog.getByTestId('special-rules').boundingBox();
		expect(conflictsBox!.y).toBeLessThan(listBox!.y);
		// Turning a side off there settles it.
		await conflicts.getByText('A Script of Infinite Possibilities', { exact: true }).tap();
		await expect(conflicts).toHaveText('None');
		await dialog
			.getByTestId('special-rules')
			.getByText('A Script of Infinite Possibilities', { exact: true })
			.tap();
		await expect(conflicts).toContainText('Game mode: Whale Buffet');
		// Inspect shows a rule's own parts and its rule file.
		await dialog
			.getByTestId('special-rules')
			.getByRole('button', { name: 'Inspect A Script of Infinite Possibilities' })
			.tap();
		const inspect = page.getByRole('dialog', { name: 'A Script of Infinite Possibilities' });
		await expect(inspect.locator('li[data-part="pool"]')).toHaveAttribute('data-status', 'runs');
		await expect(inspect.getByRole('button', { name: 'Rule file', exact: true })).toBeVisible();
		await inspect.getByRole('button', { name: 'Close' }).tap();
		await dialog.getByRole('button', { name: 'Close' }).tap();
		await noSidewaysScroll(page);

		await page.getByTestId('setup-next').tap();
		await expect(page).toHaveURL(/\/game\/[\w-]+\/deal$/);
		// The game is named for its mode and rules wherever it is listed.
		await page.goto('/join');
		await expect(page.getByTestId('game-mode').first()).toContainText(
			'Whale Buffet + Stowed Away + A Script of Infinite Possibilities'
		);
	}
);

test('New game has no Special rules for any mode: they are chosen on Character selection', async ({
	page
}) => {
	// Trevor, 2026-10-29: special rules on the Character selection screen, Buffets too.
	await page.goto('/new');
	const rules = modesPanel(page).getByRole('button', { name: /^Special rules/ });
	await expect(rules).toHaveCount(0);
	await chooseMode(page, 'Whale Buffet');
	await expect(rules).toHaveCount(0);
});

test('each special rule shows its description beside its switch, with a line between rules', async ({
	page
}) => {
	// Trevor, 2026-10-19: descriptions when toggling, the rest behind Inspect. Only approved
	// descriptions show (I See Dead People's was approved the same day).
	const dialog = await openRulesOnSetup(page);
	const rows = dialog.getByTestId('special-rules').locator('li');
	const specters = rows.filter({ hasText: 'Specters' });
	await expect(specters.locator('.toggle-description')).toHaveText(
		'Spectators share one ability and vote during the game on how it is used.'
	);
	// A rule with its own rule text shows that text (Trevor, 2026-10-22; reworded 2026-11-06).
	await expect(
		rows.filter({ hasText: 'I See Dead People' }).locator('.toggle-description')
	).toHaveText(
		'Characters die as normal, but the Storyteller does not announce deaths. Dead players may still nominate. Poisoned players do not wake at night.'
	);
	// Trevor (2026-10-22): no text beneath a switch; the switch stays on the name's line.
	const text = (await specters.locator('.toggle-description').boundingBox())!;
	const control = (await specters.locator('[data-part="control"]').first().boundingBox())!;
	expect(text.x + text.width).toBeLessThanOrEqual(control.x);
	const name = (await specters.getByText('Specters', { exact: true }).boundingBox())!;
	expect(control.y).toBeLessThan(name.y + name.height);
	await expect(rows.nth(1)).toHaveCSS('border-top-style', 'solid');
	await noSidewaysScroll(page);
});

test('special rules read plainly in Inspect, and Special rules looks like the controls beside it', async ({
	page
}) => {
	await page.goto('/new');
	await modesPanel(page).getByRole('button', { name: 'Create game' }).tap();
	// Trevor, 2026-10-19: "Special rules button looks different from other button on page".
	const options = page.getByTestId('game-options');
	const button = page.getByTestId('setup-special-rules');
	const modes = options.getByRole('button', { name: 'Game settings' });
	const look = (l: typeof button) =>
		l.evaluate((el) => {
			const s = getComputedStyle(el);
			return [s.borderTopWidth, s.borderTopStyle, s.backgroundColor, s.justifyContent];
		});
	const [width, style, background, justify] = await look(modes);
	expect(await look(button)).toEqual([width, style, background, justify]);
	// Both labels sit at the start. Chromium 158 (the cloud sandboxes') reports flex-start as
	// flow-start; Playwright's own Chromium 156 (CI) says flex-start.
	expect(['flex-start', 'flow-start']).toContain(justify);

	await button.tap();
	const dialog = page.getByRole('dialog', { name: 'Special rules' });
	const inspect = async (name: string) => {
		await dialog.getByRole('button', { name: `Inspect ${name}` }).tap();
		return page.getByRole('dialog', { name });
	};
	const close = async (d: Locator) => {
		await d.getByRole('button', { name: 'Close' }).tap();
		await expect(d).toBeHidden();
	};
	// Seat 7's seat count was labelled Towns.
	const seat7 = await inspect('The Ballad of Seat 7');
	const seats = seat7.locator('li[data-part="seats"]');
	await expect(seats.locator('tr[data-field="count"] th')).toHaveText('Seats');
	await expect(seats.locator('tr[data-field="speaks"] td')).toHaveText('Once per game');
	await close(seat7);
	// Stowed Away is 0 to 2 Travellers in the bag; its rule text reads as sentences, as its
	// description, and isn't listed again as a part (Trevor, 2026-10-22).
	const stowed = await inspect('Stowed Away');
	await expect(stowed.locator('tr[data-field="inBag"] td')).toHaveText('0–2');
	await expect(stowed.getByTestId('inspect-about')).not.toContainText('., ');
	await expect(stowed.locator('li[data-part="text"]')).toHaveCount(0);
	await close(stowed);
	// Infinite Possibilities: one of each type, nothing restricted, and the Storyteller may
	// tell the table how many.
	const infinite = await inspect('A Script of Infinite Possibilities');
	await expect(infinite.locator('li[data-part="restricted"]')).toHaveCount(0);
	await expect(infinite.locator('li[data-part="information"]')).toHaveCount(0);
	const extras = infinite.locator('tr[data-field="extras"] td tr');
	await expect(extras).toHaveText([/Townsfolk\s*1/, /Outsiders\s*1/, /Minions\s*1/, /Demons\s*1/]);
	await expect(infinite.locator('tr[data-field="announceRange"]')).toContainText('Yes');
	await noSidewaysScroll(page);
});

test('each special rule takes its own line under the script name in the board corner', async ({
	page
}) => {
	// Trevor (2026-10-19): a line each, so none is run together or cut off with the others.
	await page.goto('/new');
	await pickScript(page, 'Trouble Brewing');
	await modesPanel(page).getByRole('button', { name: 'Create game' }).tap();
	await chooseRulesOnSetup(page, 'Stowed Away', 'I See Dead People');
	await toBoard(page);
	const corner = page.getByTestId('script-title');
	const lines = corner.getByTestId('game-mode');
	await expect(corner).toBeVisible();
	if (test.info().project.name === 'phone') {
		// A phone's corner beside seat 5 has room for the name and one line: the rules share it.
		await expect(lines).toHaveText(['Stowed Away + I See Dead People']);
		return;
	}
	await expect(lines).toHaveText(['Stowed Away', 'I See Dead People']);
	const [first, second] = [
		(await lines.nth(0).boundingBox())!,
		(await lines.nth(1).boundingBox())!
	];
	expect(second.y).toBeGreaterThanOrEqual(first.y + first.height - 1);
	await expect(page.getByTestId('script-title')).not.toContainText('+');
});

test(
	'with I See Dead People a death is marked not to announce, its detail kept for the Storyteller',
	{ tag: '@rule-check' },
	async ({ page }) => {
		// World Cup thread (2026-10-19): the rule hides deaths, so the day says not to announce.
		await page.goto('/new');
		await pickScript(page, 'Trouble Brewing');
		await modesPanel(page).getByRole('button', { name: 'Create game' }).tap();
		await chooseRulesOnSetup(page, 'I See Dead People');
		await toBoard(page);
		// The death is marked on the board (Trevor, 2026-10-20), then read in the day view.
		await page.getByRole('button', { name: /^Seat 1:/ }).tap();
		const sheet = page.locator('[data-scope="drawer"][data-part="content"]');
		await sheet.getByRole('combobox', { name: 'Status: Alive' }).tap();
		await page.getByRole('listbox').getByRole('option', { name: 'The Demon', exact: true }).tap();
		await page.keyboard.press('Escape');
		await expect(sheet).toBeHidden();
		await paneDay(page);
		const announcements = page.getByTestId('announcements');
		await expect(announcements.getByTestId('dont-announce')).toHaveText('Don’t announce');
		await expect(announcements.getByTestId('spoken')).toHaveCount(0);
		await expect(announcements.getByTestId('storyteller-only')).toHaveText(
			'No character, killed by the Demon'
		);
	}
);

test(
	'+1 with May be none needs no character from off the script',
	{ tag: '@rule-check' },
	async ({ page }) => {
		// Trevor (2026-10-22): +1 always deals its extra; a game where it may or may not be in play
		// "would be beneficial to be built". Asked to build on 2026-11-12.
		await page.goto('/new');
		const panel = modesPanel(page);
		await chooseScript(page, 'Trouble Brewing', panel);
		await panel.getByRole('button', { name: 'Create game' }).tap();
		await chooseRulesOnSetup(page, '+1');
		await page.getByTestId('setup-special-rules').tap();
		const dialog = page.getByRole('dialog', { name: 'Special rules' });
		const plusOne = dialog
			.getByTestId('special-rules')
			.locator(':scope > li')
			.filter({ hasText: '+1' })
			.first();
		const none = plusOne.getByRole('checkbox', { name: 'May be none', includeHidden: true });
		await expect(none).toBeEnabled();
		await plusOne.getByText('May be none', { exact: true }).tap();
		await expect(none).toBeChecked();
		await dialog.getByRole('button', { name: 'Close' }).tap();
		await expect(dialog).toBeHidden();
		// The rule rolled a character, and the screen stays on the step it was chosen from.
		await expect(page.getByTestId('setup-special-rules')).toBeVisible();
		await openStep(page, 'Characters');
		const extras = page.getByTestId('extras').locator('li');
		for (const [i, type] of ['Townsfolk', 'Outsider', 'Minion', 'Demon'].entries()) {
			const clear = extras.nth(i).getByRole('button', { name: `Clear the hidden ${type}` });
			if (await clear.isEnabled()) await clear.tap();
		}
		// Without the switch this shows "1 needed" (the test below); with it, none is enough.
		await expect(page.getByTestId('extras-needed')).toBeHidden();
		await noSidewaysScroll(page);
	}
);

test(
	'+1 adds exactly one character from off the script',
	{ tag: '@rule-check' },
	async ({ page }) => {
		// Trevor (2026-10-22): the chosen script plus exactly one off-script character in play.
		await page.goto('/new');
		const panel = modesPanel(page);
		await chooseScript(page, 'Trouble Brewing', panel);
		await panel.getByRole('button', { name: 'Create game' }).tap();
		await chooseRulesOnSetup(page, '+1');
		await expect(page).toHaveURL(/\/game\/[\w-]+\/setup$/);
		await openStep(page, 'Characters');
		const extras = page.getByTestId('extras').locator('li');
		await expect(extras).toHaveCount(4);
		// The roll fills one row; the table is told there is one, so no range is offered.
		const filled = extras.getByRole('button', { name: /^Roll again instead of / });
		await expect(filled).toHaveCount(1);
		await expect(page.getByTestId('extras-range')).toHaveCount(0);
		const needed = page.getByTestId('extras-needed');
		await expect(needed).toBeHidden();
		// A second one is too many.
		for (const [i, type] of ['Townsfolk', 'Outsider', 'Minion', 'Demon'].entries()) {
			const clear = extras.nth(i).getByRole('button', { name: `Clear the hidden ${type}` });
			if (await clear.isEnabled()) await clear.tap();
		}
		await expect(needed).toHaveText('1 needed');
		await expect(needed).toBeVisible();
		const build = page.getByTestId('setup-next');
		await expect(build).toBeDisabled();
		await extras.nth(1).getByRole('button', { name: 'Choose a hidden Outsider' }).tap();
		const picker = page.getByRole('dialog', { name: 'Choose a hidden Outsider' });
		await picker.getByRole('searchbox').fill('Goon');
		await picker.getByRole('button', { name: /^Goon\b/ }).tap();
		await expect(needed).toBeHidden();
		await extras.nth(2).getByRole('button', { name: 'Choose a hidden Minion' }).tap();
		const minions = page.getByRole('dialog', { name: 'Choose a hidden Minion' });
		await minions.getByRole('searchbox').fill('Witch');
		await minions.getByRole('button', { name: /^Witch\b/ }).tap();
		await expect(needed).toBeVisible();
		await expect(build).toBeDisabled();
		await extras.nth(2).getByRole('button', { name: 'Clear the hidden Minion' }).tap();
		await expect(build).toBeEnabled();
		await noSidewaysScroll(page);

		// Listed, but not marked as off the script: +1 put it in play (Trevor, 2026-10-23).
		await expect(page.locator('.main[data-character-id="goon"]')).toHaveAttribute(
			'aria-pressed',
			'true'
		);
		await expect(page.locator('.ring-row[data-dashed]')).toHaveCount(0);
	}
);

test('Game info’s Special rules opens the screen once the game is set up', async ({ page }) => {
	// Trevor (2026-10-23): "This special rules button seems to do nothing but flash the page".
	await trackSaves(page);
	await page.goto('/new');
	const panel = modesPanel(page);
	await chooseScript(page, 'Trouble Brewing', panel);
	await panel.getByRole('button', { name: 'Create game' }).tap();
	await chooseRulesOnSetup(page, '+1');
	await expect(page).toHaveURL(/\/game\/[\w-]+\/setup$/);
	const board = new URL(page.url()).pathname.replace(/\/setup$/, '');
	await openStep(page, 'Characters');
	const extras = page.getByTestId('extras').locator('li');
	for (const [i, type] of ['Townsfolk', 'Outsider', 'Minion', 'Demon'].entries()) {
		const clear = extras.nth(i).getByRole('button', { name: `Clear the hidden ${type}` });
		if (await clear.isEnabled()) await clear.tap();
	}
	await extras.nth(1).getByRole('button', { name: 'Choose a hidden Outsider' }).tap();
	const picker = page.getByRole('dialog', { name: 'Choose a hidden Outsider' });
	await picker.getByRole('searchbox').fill('Goon');
	await picker.getByRole('button', { name: /^Goon\b/ }).tap();
	await setPlayers(page, 5);
	for (const name of ['Washerwoman', 'Empath', 'Poisoner', 'Imp'])
		await page
			.getByTestId('character-picker')
			.getByRole('button', { name: new RegExp(`^${name}\\b`) })
			.first()
			.tap();
	await buildBag(page);
	const confirm = page.getByRole('alertdialog').getByRole('button', { name: 'Confirm' });
	if (await confirm.isVisible()) await confirm.tap();
	await expect(page).toHaveURL(`${board}/draw`);
	for (let n = 1; n <= 5; n++) {
		await page.getByRole('button', { name: `Tile ${n}`, exact: true }).tap();
		await page.getByRole('button', { name: 'Confirm' }).tap();
	}
	await savesSettled(page);
	await page.goto(board);
	// +1 put the Goon in play, so its seat is not flagged as off the script (Trevor,
	// 2026-10-23).
	await expect(page.getByRole('button', { name: /, Goon\b/ })).toBeVisible();
	await expect(page.getByRole('button', { name: /not on the script/ })).toHaveCount(0);
	await expect(page.getByTestId('issue-mark')).toHaveCount(0);
	await page.getByTestId('mode-menu').tap();
	await page
		.getByRole('dialog', { name: 'Game info', exact: true })
		.getByRole('button', { name: 'Special rules', exact: true })
		.tap();
	// It stays on the screen rather than going straight back to the board.
	await expect(page).toHaveURL(`${board}/extras`);
	await expect(page.getByRole('heading', { name: 'Special rules', level: 1 })).toBeVisible();
	await expect(extras.nth(1)).toContainText('Goon');
	await page.waitForTimeout(500);
	await expect(page).toHaveURL(`${board}/extras`);
	// Characters are chosen by now: the bar goes back to the board.
	const bar = page.getByRole('navigation', { name: 'Setup', exact: true });
	await expect(bar.getByRole('button', { name: 'Game settings' })).toHaveCount(0);
	await bar.getByRole('link', { name: 'Grimoire' }).tap();
	await expect(page).toHaveURL(board);
});

// Trevor (2026-10-24): "add special rule, Duplicate Characters. There can be multiple copies
// of characters in the bag."
test(
	'Duplicate Characters lets any character but a Demon be chosen twice and sit on two seats',
	{ tag: '@rule-check' },
	async ({ page }) => {
		await page.goto('/new');
		const panel = modesPanel(page);
		await chooseScript(page, 'Trouble Brewing', panel);
		await panel.getByRole('button', { name: 'Create game' }).tap();
		await chooseRulesOnSetup(page, 'Duplicate Characters');
		await expect(page).toHaveURL(/\/game\/[\w-]+\/setup$/);
		await openStep(page, 'Characters');
		const chef = page
			.getByRole('button', { name: 'Chef', exact: true })
			.and(page.locator('[aria-pressed]'));
		await chef.tap();
		await page.getByRole('button', { name: 'Add another Chef' }).tap();
		await expect(page.getByTestId('count-townsfolk')).toHaveText('2');
		await noSidewaysScroll(page);
		await toBoard(page);
		const assign = async (number: number, name: string) => {
			await page.getByRole('button', { name: new RegExp(`^Seat ${number}:`) }).tap();
			const sheet = page.locator('[data-scope="drawer"][data-part="content"]');
			await sheet.getByRole('button', { name: 'Choose' }).first().tap();
			await page
				.getByRole('dialog', { name: `Character for Seat ${number}` })
				.getByRole('button', { name, exact: true })
				.tap();
			await page.keyboard.press('Escape');
			await expect(sheet).toBeHidden();
		};
		const flagged = page.getByText('That character is already on another seat.');
		await assign(1, 'Chef');
		await assign(2, 'Chef');
		await expect(
			page.locator('[data-testid="seat"][aria-label^="Seat 2: no name, Chef"]')
		).toBeAttached();
		await expect(flagged).toHaveCount(0);
		// A second Demon is still flagged unless the rule's Duplicate Demons switch is on (Trevor,
		// 2026-10-24).
		await assign(3, 'Imp');
		await assign(4, 'Imp');
		await expect(flagged).toBeVisible();
	}
);

test('a rule’s own switches sit under it in the list, usable while it is on', async ({ page }) => {
	// Trevor (2026-10-31): no "In this game" section restating the chosen rules; a rule's own
	// switches (Trevor, 2026-10-23) stay in place under it, disabled while it is off.
	await page.goto('/new');
	await modesPanel(page).getByRole('button', { name: 'Create game' }).tap();
	await chooseRulesOnSetup(page, 'Binary Supernovae');
	await page.getByTestId('setup-special-rules').tap();
	const dialog = page.getByRole('dialog', { name: 'Special rules' });
	await expect(dialog.getByTestId('rules-in-game')).toHaveCount(0);
	const list = dialog.getByTestId('special-rules');
	const plusOne = list.locator(':scope > li').filter({ hasText: '+1' }).first();
	const announce = plusOne.getByRole('checkbox', {
		name: 'Storyteller announces character',
		includeHidden: true
	});
	await expect(announce).toBeDisabled();
	await plusOne.getByText('+1', { exact: true }).tap();
	await expect(announce).toBeEnabled();
	await expect(announce).not.toBeChecked();
	await plusOne.getByText('Storyteller announces character', { exact: true }).tap();
	await expect(announce).toBeChecked();
	await noSidewaysScroll(page);
	// Kept as the screen opens again on them.
	await dialog.getByRole('button', { name: 'Close' }).tap();
	await expect(dialog).toBeHidden();
	await page.getByTestId('setup-special-rules').tap();
	await expect(announce).toBeChecked();
});

test('Special rules has a search box', async ({ page }) => {
	// Trevor (2026-10-22): "add search bar for special rules, since it may grow large over time".
	const dialog = await openRulesOnSetup(page);
	const list = dialog.getByTestId('special-rules');
	await dialog.getByRole('searchbox', { name: 'Search special rules' }).fill('supernova');
	await expect(list.locator('li')).toHaveCount(1);
	await expect(list).toContainText('Binary Supernovae');
	await dialog.getByRole('searchbox', { name: 'Search special rules' }).fill('zzzz');
	await expect(list).toHaveText('None');
	await dialog.getByRole('button', { name: 'Clear' }).tap();
	await expect(list.getByText('+1', { exact: true })).toBeVisible();
	await noSidewaysScroll(page);
});

test('+1 has a switch for naming its character, shown in its instructions', async ({ page }) => {
	// Trevor (2026-10-22): "add setting for +1", with his two instructions. Its switch is set
	// only once the rule is in the game (Trevor, 2026-10-24); until then it is disabled in place.
	const dialog = await openRulesOnSetup(page);
	const plusOne = dialog
		.getByTestId('special-rules')
		.locator(':scope > li')
		.filter({ hasText: '+1' })
		.first();
	const named = plusOne.getByRole('checkbox', {
		name: 'Storyteller announces character',
		includeHidden: true
	});
	await expect(named).toBeDisabled();
	await dialog.getByTestId('special-rules').getByText('+1', { exact: true }).tap();
	const inspectPlusOne = async (text: string) => {
		await dialog.getByTestId('special-rules').getByRole('button', { name: 'Inspect +1' }).tap();
		const inspect = page.getByRole('dialog', { name: '+1' });
		await expect(inspect).toContainText(text);
		await inspect.getByRole('button', { name: 'Close' }).tap();
		await expect(inspect).toBeHidden();
	};
	await inspectPlusOne('Tell the table that one character from off the script is in play.');
	await expect(named).not.toBeChecked();
	await plusOne.getByText('Storyteller announces character', { exact: true }).tap();
	await expect(named).toBeChecked();
	await noSidewaysScroll(page);
	await inspectPlusOne('Tell the table which character from off the script is in play.');
});

test(
	'Binary Supernovae asks for one more Demon, and an executed Demon wins it for good',
	{ tag: '@rule-check' },
	async ({ page }) => {
		// Trevor (2026-10-22): https://beardytas.com/garden-of-djinn/binary-supernovae/ on any script.
		await page.goto('/new');
		await pickScript(page, 'Trouble Brewing');
		await modesPanel(page).getByRole('button', { name: 'Create game' }).tap();
		await chooseRulesOnSetup(page, 'Binary Supernovae');
		await toBoard(page);
		const gameId = new URL(page.url()).pathname.split('/')[2];
		await page.goto(`/game/${gameId}/setup`);
		await expect(page.getByRole('heading', { name: 'Build the bag', level: 1 })).toBeVisible();
		await expect(page.locator('[data-testid="setup-counts"] [data-type="demon"]')).toContainText(
			'/ 2'
		);
		await noSidewaysScroll(page);

		// On the board, a Demon executed ends it under the rule, even with another Demon alive.
		await page.goto(`/game/${gameId}`);
		const sheet = page.locator('[data-scope="drawer"][data-part="content"]');
		await page.getByRole('button', { name: /^Seat 1:/ }).tap();
		await sheet.getByRole('button', { name: 'Choose' }).first().tap();
		await page
			.getByRole('dialog', { name: 'Character for Seat 1' })
			.getByRole('button', { name: 'Imp', exact: true })
			.tap();
		await sheet.getByRole('combobox', { name: 'Status: Alive' }).tap();
		await page.getByRole('listbox').getByRole('option', { name: 'Executed' }).tap();
		const prompt = page.getByRole('alertdialog', { name: 'End game?' });
		const line = prompt.locator('[data-rule="demon-executed"]');
		await expect(line).toContainText('Binary Supernovae');
		await expect(line).toContainText('Good wins');
	}
);

test('New game previews the script as it will play, beside the settings', async ({ page }) => {
	// Trevor, 2026-10-22: always open, never collapsed, beside the settings on a computer and
	// under them on a phone, with the game mode's and special rules' changes.
	await page.goto('/new');
	const preview = page.getByRole('complementary', { name: 'Script preview' });
	await expect(preview.getByRole('heading', { name: 'Script preview' })).toBeVisible();
	await expect(preview).toContainText('Washerwoman');
	await expect(preview).not.toContainText('One seat is dealt a character but has no player');
	await chooseScript(page, 'Bad Moon Rising', modesPanel(page));
	await expect(preview).toContainText('Grandmother');
	await expect(preview).not.toContainText('Washerwoman');
	// A mode with two towns previews each town's script.
	await chooseMode(page, 'Two games at once');
	await expect(preview.getByRole('heading', { name: 'Town 2 script' })).toBeVisible();
	await noSidewaysScroll(page);
});

test('the script preview’s background is a choice of neutral colours, also in Settings > Player', async ({
	page
}) => {
	// A device that picked parchment opens on it.
	await page.addInitScript(() => {
		if (!sessionStorage.getItem('seeded')) {
			localStorage.setItem(
				'grim-games:player-settings:v1',
				JSON.stringify({ sheetBackground: 'parchment' })
			);
			sessionStorage.setItem('seeded', '1');
		}
	});
	await page.goto('/new');
	const copy = page.getByTestId('script-preview').getByTestId('script-copy');
	await copy.getByText('Chef').first().waitFor();
	// The script's name with its logo, above the author, as players see it (Trevor, 2026-10-24).
	const title = copy.getByTestId('script-copy-title');
	await expect(title).toHaveText('Trouble Brewing');
	await expect(title.getByTestId('script-logo')).toBeAttached();
	expect((await title.boundingBox())!.y).toBeLessThan(
		(await copy.getByTestId('script-byline').boundingBox())!.y
	);
	await expect(copy).toHaveCSS('background-color', 'rgb(251, 248, 241)');

	// Grey, tan and the other neutral colours (Trevor, 2026-10-24); nothing moves.
	const background = copy.getByRole('combobox', { name: 'Sheet background' });
	const size = async () => {
		const box = await copy.boundingBox();
		return box && { width: box.width, height: box.height };
	};
	const before = await size();
	await background.tap();
	await expect(page.getByRole('option')).toHaveText([
		'Theme',
		'Off-white',
		'Parchment',
		'Tan',
		'Grey',
		'Slate',
		'Charcoal'
	]);
	await page.getByRole('option', { name: 'Tan' }).tap();
	await expect(copy).toHaveCSS('background-color', 'rgb(233, 220, 194)');
	expect(await size()).toEqual(before);

	// Remembered on this device, and the same setting in Settings > Player.
	await page.reload();
	await expect(copy).toHaveCSS('background-color', 'rgb(233, 220, 194)');
	await openSettingsDialog(page);
	const dialog = page.getByRole('dialog', { name: 'Settings' });
	await dialog
		.getByRole('navigation', { name: 'Settings sections' })
		.getByRole('button', { name: 'Player' })
		.tap();
	const setting = dialog.getByRole('combobox', { name: 'Sheet background' });
	await expect(setting).toContainText('Tan');
	await setting.tap();
	await page.getByRole('option', { name: 'Slate' }).tap();
	await page.keyboard.press('Escape');
	await expect(copy).toHaveCSS('background-color', 'rgb(44, 51, 59)');
});

test('the Script sheet’s background choice sits beside Settings in Theme, and covers the night order too', async ({
	page
}) => {
	await page.goto('/new');
	await pickScript(page, 'Trouble Brewing');
	await page.getByRole('button', { name: 'Create game' }).tap();
	await toBoard(page);
	await page.getByRole('button', { name: 'Script', exact: true }).tap();
	const sheet = page.getByRole('dialog', { name: 'Trouble Brewing' });
	// One choice, in More's Theme as on a player's game screen (Trevor, 2026-12-17); none in
	// the copy itself.
	await openTab(sheet, 'Theme');
	const choice = sheet.getByTestId('sheet-background');
	await expect(choice).toHaveCount(1);
	await expect(sheet.getByTestId('script-copy').getByTestId('sheet-background')).toHaveCount(0);
	// A drop-down with its colours named, Settings beside it.
	const trigger = choice.getByRole('combobox', { name: 'Sheet background' });
	await expect(trigger).toBeVisible();
	await expect(
		choice.locator('xpath=..').getByRole('button', { name: 'Settings', exact: true })
	).toBeVisible();
	await trigger.tap();
	await page.getByRole('option', { name: 'Grey' }).tap();
	await openTab(sheet, 'Script');
	await expect(sheet.getByTestId('script-copy')).toHaveCSS(
		'background-color',
		'rgb(218, 218, 218)'
	);
	await openTab(sheet, 'Night');
	await expect(sheet.getByTestId('night-sheet')).toHaveCSS(
		'background-color',
		'rgb(218, 218, 218)'
	);
	// A character type's band marks where it starts, with no line above it (Trevor,
	// 2026-10-31), nor above the section after a band. Players has its own gold outline
	// band now (2026-11-03, picked "B"), so no line above it either.
	await openTab(sheet, 'Script');
	const sections = sheet.getByTestId('script-copy').locator('.section-stack > section');
	await expect(sections.nth(1)).toHaveCSS('border-top-width', '0px');
	await expect(sections.first()).toHaveCSS('border-top-width', '0px');
	await expect(sections.last()).toHaveCSS('border-top-width', '0px');
});

test('the Script sheet has the players’ settings cog, opening the one Settings', async ({
	page
}) => {
	// Trevor, 2026-10-26: "settings does not show up in storyteller view of player view. This
	// should always be parity and invoke same parts".
	await page.goto('/new');
	await pickScript(page, 'Trouble Brewing');
	await page.getByRole('button', { name: 'Create game' }).tap();
	await toBoard(page);
	await page.getByRole('button', { name: 'Script', exact: true }).tap();
	const sheet = page.getByRole('dialog', { name: 'Trouble Brewing' });
	// The one Settings, at its list of sections (Trevor, 2026-10-27).
	const settings = await openCogSettings(page, sheet);
	const sections = settings.getByRole('navigation', { name: 'Settings sections' });
	await expect(sections).toBeVisible();
	// No room phone here, so no name to set.
	await sections.getByRole('button', { name: 'Player', exact: true }).tap();
	await expect(settings.getByRole('heading', { name: 'Player', level: 2 })).toBeVisible();
	await expect(settings.getByRole('button', { name: 'Edit your name' })).toHaveCount(0);
	await page.keyboard.press('Escape');
	await expect(settings).toBeHidden();
	await expect(sheet).toBeVisible();
});

test('built-in special rules have no Delete; custom rules sit beneath, shared by a link that adds them on another device', async ({
	page
}) => {
	// Trevor, 2026-10-31: no trash on the app's own rules, a Custom section beneath them, and
	// mode files shared as scripts, characters and character collections are.
	const dialog = await openRulesOnSetup(page);
	await expect(
		dialog.getByTestId('special-rules').getByRole('button', { name: /^Delete/ })
	).toHaveCount(0);
	const custom = dialog.getByTestId('custom-rules');
	await expect(custom).toHaveText('None');

	const rule = {
		kind: 'special-rule',
		format: 2,
		id: 'house-rule',
		name: 'Our House Rule',
		games: [{ id: 'botc', version: BOTC_VERSION }],
		sources: [{ title: 'Our group', url: 'https://example.com/house' }],
		setup: { text: ['Our house rule.'] }
	};
	await dialog.getByRole('button', { name: 'Import', exact: true }).tap();
	const add = page.getByRole('dialog', { name: 'Import', exact: true });
	await add.getByTestId('import-text').fill(JSON.stringify(rule));
	await add.getByRole('button', { name: 'Confirm' }).tap();
	await expect(add).toHaveCount(0);
	await expect(dialog.getByTestId('special-rules')).not.toContainText('Our House Rule');
	await expect(custom.getByRole('button', { name: 'Delete Our House Rule' })).toBeVisible();

	await custom.getByRole('button', { name: 'Share Our House Rule' }).tap();
	const share = page.getByRole('dialog', { name: 'Share Our House Rule' });
	const url = share.getByTestId('share-url');
	await expect(url).toHaveValue(/\/new#m=1\./);
	const link = await url.inputValue();
	await noSidewaysScroll(page);

	// On a device without it: the link opens New game with Import holding the file.
	await page.evaluate(() => localStorage.removeItem('grim-games:custom-rules:v1'));
	await page.goto(link);
	const opened = page.getByRole('dialog', { name: 'Import', exact: true });
	await expect(opened.getByTestId('import-text')).toHaveValue(/"id": "house-rule"/);
	await expect(page).toHaveURL(/\/new$/);
	await opened.getByRole('button', { name: 'Confirm' }).tap();
	await expect(opened).toHaveCount(0);
	expect(await page.evaluate(() => localStorage.getItem('grim-games:custom-rules:v1'))).toContain(
		'house-rule'
	);
});

test('an added rule with a built-in rule’s id takes its place until it is deleted @data-check', async ({
	page
}) => {
	// Trevor, 2026-12-23: the app's own rules move to the Workshop, so its copies must load
	// while the app still has them.
	const dialog = await openRulesOnSetup(page);
	const builtIn = dialog.getByTestId('special-rules');
	const custom = dialog.getByTestId('custom-rules');
	await expect(builtIn.getByText('The Warrens', { exact: true })).toBeVisible();
	const rule = {
		kind: 'special-rule',
		format: 2,
		id: 'warrens',
		name: 'The Warrens',
		games: [{ id: 'botc', version: BOTC_VERSION }],
		sources: [{ title: 'The Warrens', url: 'https://example.com/warrens' }],
		setup: { text: ['The Workshop’s copy.'] }
	};
	await dialog.getByRole('button', { name: 'Import', exact: true }).tap();
	const add = page.getByRole('dialog', { name: 'Import', exact: true });
	await add.getByTestId('import-text').fill(JSON.stringify(rule));
	await add.getByRole('button', { name: 'Confirm' }).tap();
	await expect(add).toHaveCount(0);
	await expect(custom).toContainText('The Workshop’s copy.');
	await expect(builtIn.getByText('The Warrens', { exact: true })).toHaveCount(0);

	await custom.getByRole('button', { name: 'Delete The Warrens' }).tap();
	await page.getByRole('alertdialog').getByRole('button', { name: 'Confirm' }).tap();
	await expect(custom).toHaveText('None');
	await expect(builtIn.getByText('The Warrens', { exact: true })).toBeVisible();
});

test('a custom game mode can be shared; a built-in one cannot', async ({ page }) => {
	await page.goto('/new');
	const picks = await openModesAndRules(page);
	await expect(picks.getByRole('button', { name: 'Share Whale Buffet' })).toHaveCount(0);
	await picks.getByRole('button', { name: 'Import', exact: true }).tap();
	const add = page.getByRole('dialog', { name: 'Import', exact: true });
	await add.getByTestId('import-text').fill(
		JSON.stringify({
			format: 2,
			id: 'tiny-mode',
			name: 'Tiny Mode',
			games: [{ id: 'botc', version: BOTC_VERSION }],
			sources: [{ title: 'Our group', url: 'https://example.com/tiny' }],
			// Dealt from the bag: a whole-game part, so the file is a game mode (2026-11-01).
			setup: { assignment: { kind: 'bag' }, restricted: { banned: ['pithag'] } }
		})
	);
	await add.getByRole('button', { name: 'Confirm' }).tap();
	await expect(add).toHaveCount(0);
	await picks.getByRole('button', { name: 'Share Tiny Mode' }).tap();
	await expect(
		page.getByRole('dialog', { name: 'Share Tiny Mode' }).getByTestId('share-url')
	).toHaveValue(/\/new#m=1\./);
});
