import { addBackgrounds } from './backgrounds.ts';
import { libraryItem, openImport } from './library-actions.ts';
import { frameNames, openTab } from './tabs.ts';
import { chooseExecution, toDayOne } from './execution.ts';
import { readFileSync } from 'node:fs';
import { tapStartGame } from './start-game.ts';
import { expect, test, type Locator, type Page } from '@playwright/test';
import { addGameFiles } from './game-files.ts';
import { withMotion } from './motion.ts';
import {
	addNote,
	assignNote,
	deleteNoteFromMenu,
	expectNotes,
	leaveNote,
	newNoteRow,
	noteRows,
	noteText,
	noteTitle
} from './notes.ts';
import {
	closePane,
	closeStep,
	paneBar,
	paneIsSheet,
	paneTab,
	openPane,
	openPlayers,
	storytellerPane,
	paneDay,
	paneButton,
	closeTimerSheet,
	roomAboveBar,
	timerControls
} from './players.ts';
import {
	chooseRulesOnSetup,
	GAME_INFO,
	openGameInfo,
	pickScript,
	nameStoryteller,
	toBoard,
	chooseScript,
	chooseGame,
	chooseCollection,
	modesAndRules,
	pickModes
} from './new-game.ts';
import { APP_NAME } from '../src/lib/core/brand.ts';
import { GAME_VERSION, openSettingsDialog, theMenu, goTo, openFeedback } from './shell.ts';
import { savesSettled, trackSaves } from './saves.ts';
import { escapeFrom } from './overlays.ts';
import {
	bankHandle,
	binToken,
	closeBin,
	boardSeat,
	dragToSeat,
	confirmToken,
	heldAction,
	inHand,
	openBin,
	pickLook,
	moveOnBoard,
	putReminder,
	placeFromStep,
	putRunReminder,
	tapToSeat,
	undoDead,
	deadToast
} from './reminder-bank.ts';
import { pickNumber } from './number-select.ts';
import { addSeat, distributeButton, enterSeating, leaveSeating, seatingTools } from './seating.ts';
import { leaveChecklist, nightStep, openWalkStep, walkThrough } from './night-step.ts';
import { openInfoTokens } from './toolbar.ts';
import { openBoardTheme } from './theme.ts';
import { savedGame } from './saved-game.ts';
import { buildBag, openStep as openBagStep, setPlayers } from './bag-steps.ts';
import { openFilter } from './tables.ts';
import { addSpecialRules } from './special-rules.ts';
import { addGameModes } from './game-mode-files.ts';

// The Storyteller's grimoire board: saved games, seats and the seat sheet (ROADMAP Phase 2).

/** Settings › Last Orders › Remove reminders that run out. */
async function removeReminders(
	page: Page,
	choice: 'Automatically remove' | 'Ask at dawn to remove' = 'Automatically remove'
) {
	await boardSettings(page, 'Last Orders');
	const settings = page.getByRole('dialog', { name: 'Settings' });
	await settings.getByRole('combobox', { name: 'Remove reminders that run out' }).tap();
	await page.getByRole('option', { name: choice, exact: true }).tap();
	await settings.getByRole('button', { name: 'Close' }).tap();
	await expect(settings).toBeHidden();
}

/**
 * A new game on the board, loaded from a saved copy after the worker's first walk (saved-game.ts).
 * A test of the browser's Back walks New game itself: a loaded game has no New game behind it.
 */
async function startGame(page: Page, script = 'First Round', walk = false) {
	const create = async () => {
		await page.goto('/new-game');
		await pickScript(page, script);
		await page.getByRole('button', { name: 'Create game' }).tap();
		await toBoard(page);
	};
	if (walk) await create();
	else await savedGame(page, script, create);
	await expect(page.getByTestId('seat')).toHaveCount(8);
}

/** A seat by the start of its label; the board is hidden from the a11y tree under a sheet. */
/** Dismisses the toasts showing, one at a time, each gone before the next. */
/** Every saved game as stored on the device, to tell when a change has been saved. */
function storedGames(page: Page): Promise<string> {
	return page.evaluate(
		() =>
			new Promise<string>((resolve, reject) => {
				const open = indexedDB.open('grim-games');
				open.onerror = () => reject(open.error);
				open.onsuccess = () => {
					const all = open.result.transaction('games', 'readonly').objectStore('games').getAll();
					all.onerror = () => reject(all.error);
					all.onsuccess = () => {
						resolve(JSON.stringify(all.result));
						open.result.close();
					};
				};
			})
	);
}

async function dismissToasts(page: Page) {
	const close = page.getByRole('button', { name: 'Dismiss' });
	for (let left = await close.count(); left > 0; left--) {
		await close.first().tap();
		await expect(close).toHaveCount(left - 1);
	}
}

const seatLabelled = (page: Page, start: string) =>
	page.locator(`[data-testid="seat"][aria-label^="${start}"]`);

/**
 * Runs what the board's ⋯ menu ran: Settings from the app's menu, the rest in the pane's views
 * (Trevor, 2026-11-18). History, the Beast bluffs and Seating open as views.
 */
async function menu(page: Page, action: string) {
	if (action === 'Settings') await openSettingsDialog(page);
	else if (action === 'History') await openPane(page, 'History');
	else if (action === 'Beast bluffs') await openPane(page, 'Bluffs');
	else if (action === 'Seating') await enterSeating(page);
	else await paneButton(page, 'Session', action);
}

/** Runs an action from Game over's menu, in the day timer's place once the game ends. */
async function gameOver(page: Page, action: string) {
	await page.getByTestId('game-over').tap();
	await page.getByRole('menuitem', { name: action, exact: true }).tap();
}

/** Settings from the app's menu, at its root, then the section asked for. */
async function boardSettings(page: Page, section: string) {
	await menu(page, 'Settings');
	const settings = page.getByRole('dialog', { name: 'Settings' });
	await settings
		.getByRole('navigation', { name: 'Settings sections' })
		.getByRole('button', { name: section, exact: true })
		.tap();
	await expect(settings.getByRole('heading', { name: section, level: 2 })).toBeVisible();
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

type Sheet = Awaited<ReturnType<typeof openSeat>>;

/** Names the open seat in place: pencil, type, then the keyboard's Done (Enter). */
async function nameSeat(sheet: Sheet, name: string) {
	await sheet.getByRole('button', { name: 'Edit player name' }).tap();
	await sheet.getByRole('textbox', { name: 'Player name' }).fill(name);
	await sheet.getByRole('textbox', { name: 'Player name' }).press('Enter');
}

/** Runs an action from the open seat's … menu. */
async function seatMenu(page: Page, sheet: Sheet, action: string) {
	await sheet.getByRole('button', { name: 'Seat actions' }).tap();
	await page.getByRole('dialog').getByRole('button', { name: action }).last().tap();
}

/**
 * The reminder bank's phase button, at its right end (Trevor, 2026-10-19): Set up while
 * tokens are still to be handed out, Start game, End night, End day, or Run night (Run Night
 * Order) for a walk-through stopped mid-night.
 */
const bankNight = (
	page: Page,
	name: 'Set up' | 'Start game' | 'Run Night Order' | 'End night' | 'Execution'
) =>
	// The bank's own box, which keeps its run button while Seating's bar takes its tokens' row.
	page.locator('[data-tray]').getByRole('button', { name, exact: true });

/**
 * The walk-through under the board, on this step: the night order left the board (Trevor,
 * 2026-10-18), so Run night starts it and Next (which ticks each step) or Previous finds it.
 */
/** Whether the walk-through is on its last step (the count leaves out Dusk and Dawn). */
async function lastStep(strip: Locator) {
	return (await strip.getAttribute('data-step')) === (await strip.getAttribute('data-steps'));
}

/**
 * For a test of the phone's night strip, which runs on the phone project only (Trevor,
 * 2026-11-17): an upright tablet or wider has no strip, as the pane shows the step itself.
 */
function phoneStrip() {
	test.skip(
		test.info().project.name !== 'phone',
		"the night strip is a phone's; the pane has the step"
	);
}

async function walkTo(page: Page, title: string) {
	const strip = walkThrough(page);
	// A step closing hides the board from the a11y tree for a moment; wait it out.
	await expect(page.getByRole('list', { name: 'Reminder bank' })).toBeVisible();
	if (!(await strip.isVisible())) {
		const start = page
			.getByRole('list', { name: 'Reminder bank' })
			.locator('..')
			.getByRole('button', { name: /^(Start game|Run Night Order|Execution)$/ });
		const day = (await start.getAttribute('aria-label')) === 'Execution';
		await start.tap();
		if (day) await chooseExecution(page);
		// Setup reminders still to place: Start game asks first (Trevor, 2026-10-20).
		const ask = page.getByRole('alertdialog', { name: 'Start the game?' });
		await expect(strip.or(ask)).toBeVisible();
		if (await ask.isVisible())
			await ask.getByRole('button', { name: 'Confirm', exact: true }).tap();
	}
	// Nobody wakes: the night has started, on an empty checklist.
	if (!(await leaveChecklist(page)) && title === 'Dusk') return strip;
	const name = strip.locator('[data-walk-name]');
	await expect(name).toBeVisible();
	for (const way of ['Next step', 'Previous step']) {
		const button = strip.getByRole('button', { name: way });
		for (let i = 0; i < 30 && (await name.textContent()) !== title; i++) {
			// The last step's Next is End night in the pane (Trevor, 2026-11-17), so stop there first.
			if (way === 'Next step' && (await lastStep(strip))) break;
			if (await button.isDisabled()) break;
			await button.tap();
		}
	}
	await expect(name).toHaveText(title);
	return strip;
}

/** Opens a night step to be filled in, from the walk-through. */
async function openStep(page: Page, title: string) {
	await walkTo(page, title);
	// The character's band opens the step (its ring opens the character instead).
	await openWalkStep(page);
	const dialog = nightStep(page, title);
	await expect(dialog).toBeVisible();
	return dialog;
}

/**
 * Watches animation frames, from now until the returned function is called, for any in which
 * neither the open night step `title` nor a player view is up: the board showing for a moment
 * between them. Returns what each such frame held (every dialog's title, state, opacity and
 * animation, the player view's state and the focused element), so a failure says why.
 */
async function watchStep(page: Page, title: string) {
	await page.evaluate((title) => {
		const w = window as unknown as { stepGaps: string[]; stepWatch: boolean };
		w.stepGaps = [];
		w.stepWatch = true;
		const start = performance.now();
		const frame = () => {
			if (!w.stepWatch) return;
			const dialogs = [...document.querySelectorAll('[data-scope="dialog"][data-part="content"]')];
			const step = dialogs.some(
				(e) =>
					e.getAttribute('data-state') === 'open' &&
					// Opaque enough to hide the board: the last frame of a fade (0.999 on a slow
					// runner) is not the board showing through; a fade from the start is.
					Number(getComputedStyle(e).opacity) >= 0.95 &&
					e.querySelector('[data-step-name]')?.getAttribute('data-step-name') === title
			);
			// The step is in the pane: beside the board, which never closes, or over it on a phone.
			const besideStep = [
				...document.querySelectorAll(
					'aside [data-step-name], [data-testid="pane-over"] [data-step-name]'
				)
			].some((e) => e.getAttribute('data-step-name') === title && e.checkVisibility());
			const shown = document.querySelector<HTMLDialogElement>('[data-testid="show-to-player"]');
			if (!step && !besideStep && !shown?.open) {
				const states = dialogs.map((e) => {
					const style = getComputedStyle(e);
					const name = e.querySelector('[data-part="title"]')?.textContent?.trim();
					return `${name}: ${e.getAttribute('data-state')}, opacity ${style.opacity}, ${style.animationName}`;
				});
				const focus = document.activeElement;
				w.stepGaps.push(
					`${Math.round(performance.now() - start)} ms: [${states.join('; ')}], player view ${shown ? (shown.open ? 'open' : 'closed') : 'gone'}, focus ${focus?.tagName.toLowerCase()} ${focus?.getAttribute('aria-label') ?? ''}`
				);
			}
			requestAnimationFrame(frame);
		};
		requestAnimationFrame(frame);
	}, title);
	return async () => {
		// Long enough for any closing or opening animation to have run.
		await page.waitForTimeout(600);
		return page.evaluate(() => {
			const w = window as unknown as { stepGaps: string[]; stepWatch: boolean };
			w.stepWatch = false;
			return w.stepGaps;
		});
	};
}

/** End night in the bank, confirmed. */
async function endNight(page: Page) {
	await bankNight(page, 'End night').tap();
	await page
		.getByRole('alertdialog', { name: 'End the night?' })
		.getByRole('button', { name: 'Confirm', exact: true })
		.tap();
}

/** The Beast died: the game end prompt asks first; Cancel keeps playing. */
/**
 * An aid prompt's switch is only in Settings (Trevor, 2026-10-30): its ⋯ › View in settings
 * opens Settings over the prompt at that switch, scrolled to and marked.
 */
async function aidInSettings(page: Page, prompt: Locator, label: string) {
	await expect(prompt.getByRole('checkbox', { name: label })).toHaveCount(0);
	await prompt.getByRole('button', { name: 'More', exact: true }).tap();
	await page.getByRole('menuitem', { name: 'View in settings' }).tap();
	const settings = page.getByRole('dialog', { name: 'Settings' });
	await expect(settings.getByRole('heading', { name: 'Last Orders', level: 2 })).toBeVisible();
	const row = settings.locator(`.content [data-search-label="${label}"]`);
	await expect(row).toBeInViewport();
	await expect(row).toHaveAttribute('data-search-hit', '');
	return settings;
}

/** Closes Settings, back to the prompt under it. */
async function closeSettings(settings: Locator) {
	await settings.locator('[data-part="close-trigger"]').first().tap();
	await expect(settings).toHaveCount(0);
}

async function keepPlaying(page: Page) {
	const prompt = page.getByRole('alertdialog', { name: 'End game?' });
	await prompt.getByRole('button', { name: 'Cancel' }).tap();
	await expect(prompt).toBeHidden();
}

test('New game and Join game are screens of their own', async ({ page }) => {
	// Home is blank for now (Trevor, 2026-10-16); the sidebar leads to each screen.
	await page.goto('/new-game');
	// The shared page frame: one title per page (Shared page structure).
	await expect(page.getByRole('heading', { name: 'New game', level: 1 })).toBeVisible();
	// The player count is Character selection's, not New game's too (Trevor, 2026-10-28).
	await expect(page.getByTestId('setup-table')).toHaveCount(0);
	// No Back button (Trevor, 2026-10-16): Home in the menu goes home.
	await expect(page.getByRole('link', { name: 'Back' })).toHaveCount(0);
	await goTo(page, 'Play', 'Home');
	await expect(page).toHaveURL(/\/$/);
	await startGame(page);

	// Join game lists every saved game with where it is up to, under As Storyteller,
	// below the rooms joined as a player (Trevor, 2026-10-28).
	await page.goto('/join-game');
	await expect(page.getByRole('heading', { name: 'Join game', level: 1 })).toBeVisible();
	// Players only (plan M55) sits between them.
	await expect(page.getByRole('heading', { level: 2 })).toHaveText([
		'Coming up',
		'As player',
		'Players only',
		'As Storyteller'
	]);
	const saved = page.getByRole('link', { name: /First Round.*Setting up · 8 seats/ });
	await expect(saved).toBeVisible();
	await saved.tap();
	await expect(page.getByTestId('seat')).toHaveCount(8);
});

test('Join game folds As player and As Storyteller, and boxes the room code', async ({ page }) => {
	// Trevor, 2026-10-28: the two lists are collapsible, and the join area has a border and its
	// own background.
	await startGame(page);
	await page.goto('/join-game');
	const saved = page.getByRole('link', { name: /First Round.*Setting up/ });
	await expect(saved).toBeVisible();
	const storyteller = page.getByRole('button', { name: /As Storyteller/ });
	await expect(storyteller).toHaveAttribute('aria-expanded', 'true');
	await storyteller.tap();
	await expect(saved).toBeHidden();
	// Closed, it still says how many games it holds; remembered on the device.
	await expect(storyteller).toContainText('1');
	await page.reload();
	await expect(page.getByRole('button', { name: /As Storyteller/ })).toHaveAttribute(
		'aria-expanded',
		'false'
	);
	const player = page.getByRole('button', { name: /As player/ });
	await player.tap();
	await expect(player).toHaveAttribute('aria-expanded', 'false');
	// Only Coming up's None (plan M117) and Players only's (plan M55) are left showing.
	await expect(page.getByText('No games', { exact: true }).filter({ visible: true })).toHaveCount(
		2
	);

	const form = page.locator('form.code-form');
	await expect(form).toHaveCSS('border-top-style', 'solid');
	const inside = await form.evaluate((el) => getComputedStyle(el).backgroundColor);
	const outside = await page.evaluate(() => getComputedStyle(document.body).backgroundColor);
	expect(inside).not.toBe(outside);
});

test('a new game offers no "Is The Impostor" before anyone has a token', async ({ page }) => {
	// Trevor (2026-10-18): the Impostor's reminder was offered before the bag was set up.
	// the Impostor is in play only if chosen.
	await startGame(page);
	await expect(page.getByText('Is The Impostor')).toHaveCount(0);
	// Not in the bank pulled up either, where every reminder is (Trevor, 2026-10-29).
	const bin = await openBin(page);
	await expect(bin.getByText('Is The Impostor')).toHaveCount(0);
});

test(
	'Join game deletes every saved game at once, and leaves History alone',
	{ tag: '@data-check' },
	async ({ page }) => {
		// One ended game, in History.
		await startGame(page);
		await menu(page, 'End game');
		const end = page.getByRole('alertdialog', { name: 'End game?' });
		await end.getByRole('button', { name: 'Confirm', exact: true }).tap();
		await expect(page.getByTestId('game-over')).toBeVisible();
		// Two still being played.
		await startGame(page);
		await startGame(page, 'Loose Talk');

		await page.goto('/join-game');
		const games = page.getByRole('region', { name: 'Saved games' }).getByRole('link');
		await expect(games).toHaveCount(2);
		// Trevor (2026-10-18): one button clears the whole list, after asking.
		const clear = page.getByRole('button', { name: 'Delete all saved games' });
		// On the As Storyteller heading's line, phones too (Trevor, 2026-10-19 and 2026-10-28).
		const title = (await page.getByRole('heading', { name: 'As Storyteller' }).boundingBox())!;
		const button = (await clear.boundingBox())!;
		expect(Math.abs(button.y + button.height / 2 - (title.y + title.height / 2))).toBeLessThan(
			title.height / 2
		);
		expect(button.x).toBeGreaterThan(title.x + title.width);
		await clear.tap();
		const confirm = page.getByRole('alertdialog', { name: 'Delete all 2 saved games?' });
		await confirm.getByRole('button', { name: 'Cancel' }).tap();
		await expect(games).toHaveCount(2);
		await clear.tap();
		await confirm.getByRole('button', { name: 'Confirm', exact: true }).tap();
		await expect(games).toHaveCount(0);
		await expect(
			page.getByRole('region', { name: 'Saved games' }).getByText('No games', { exact: true })
		).toBeVisible();
		await expect(clear).toBeDisabled();
		await page.reload();
		await expect(games).toHaveCount(0);

		await page.goto('/history');
		await expect(
			page.getByRole('region', { name: 'Games' }).getByRole('link', { name: /First Round/ })
		).toHaveCount(1);
	}
);

test('the seat sheet names, assigns, shrouds and survives a reload', async ({ page }) => {
	await startGame(page);
	let sheet = await openSeat(page, 1);
	await nameSeat(sheet, 'Ana');
	await expect(page.getByRole('heading', { name: 'Ana' })).toBeVisible();

	await sheet.getByRole('button', { name: 'Choose' }).tap();
	const picker = page.getByRole('dialog', { name: 'Character for Ana' });
	await picker.getByRole('button', { name: 'Outlaw', exact: true }).tap();
	await expect(picker).toBeHidden();
	await expect(sheet.getByText('Outlaw', { exact: true }).first()).toBeVisible();

	// Status is one drop-down: Alive, then the causes of death (Trevor, 2026-11-02).
	await sheet.getByRole('combobox', { name: 'Status: Alive' }).tap();
	const cause = page.getByRole('listbox');
	await expect(cause.getByRole('option', { name: 'Alive' })).toHaveAttribute(
		'aria-selected',
		'true'
	);
	await cause.getByRole('option', { name: 'Executed' }).tap();
	await keepPlaying(page);
	await expect(sheet.getByRole('combobox', { name: 'Status: Dead: Executed' })).toBeVisible();
	// Alive brings them back, after saying what changes.
	await sheet.getByRole('combobox', { name: 'Status: Dead: Executed' }).tap();
	await cause.getByRole('option', { name: 'Alive' }).tap();
	const revive = page.getByRole('alertdialog', { name: 'Bring Ana back to life?' });
	await expect(revive).toContainText(/Now\s*Dead: Executed\s*Becomes\s*Alive/);
	await revive.getByRole('button', { name: 'Cancel' }).tap();
	await expect(sheet.getByRole('combobox', { name: 'Status: Dead: Executed' })).toBeVisible();
	// The ghost vote can be marked used and given back (Trevor, 2026-10-17); it shows on the
	// skull badge (Trevor, 2026-10-19: one badge for both), hollow once used.
	const ghostMark = page.locator(
		'[data-testid="seat"][aria-label^="Seat 1:"] [data-testid="dead-mark"]'
	);
	await expect(ghostMark).toHaveAttribute('data-vote', 'unused');
	// One toggle, as wide as the Status drop-down above it (Trevor, 2026-10-18).
	const ghost = sheet.getByRole('button', { name: 'Ghost vote' });
	const width = async (l: Locator) => (await l.boundingBox())!.width;
	expect(
		Math.abs(
			(await width(ghost)) -
				(await width(sheet.getByRole('combobox', { name: 'Status: Dead: Executed' })))
		)
	).toBeLessThan(1);
	await expect(ghost).toHaveAttribute('aria-pressed', 'false');
	// The sheet shows the board's badge (Trevor, 2026-10-19: one ghost vote look).
	const sheetMark = ghost.getByTestId('sheet-ghost-vote');
	await expect(sheetMark).toHaveAttribute('data-vote', 'unused');
	// Badge and "Not used" sit in the middle of the button (Trevor, 2026-10-23).
	const box = (await ghost.boundingBox())!;
	const mark = (await sheetMark.boundingBox())!;
	const words = (await ghost.locator('.ghost-text').boundingBox())!;
	expect(Math.abs(mark.x - box.x - (box.x + box.width - (words.x + words.width)))).toBeLessThan(2);
	await expect(sheetMark.locator('[data-icon="ph:ghost-fill"]')).toBeAttached();
	const markBefore = (await sheetMark.boundingBox())!;
	await ghost.tap();
	await expect(ghost).toHaveAttribute('aria-pressed', 'true');
	await expect(ghost).toContainText('Used');
	// Grey like the spent ghost, not red, and only the words change (Trevor, 2026-10-19).
	await expect(ghost).toHaveCSS('border-top-color', 'rgb(90, 86, 96)');
	const markAfter = (await sheetMark.boundingBox())!;
	expect(Math.abs(markAfter.x - markBefore.x)).toBeLessThan(1);
	await expect(ghostMark).toHaveAttribute('data-vote', 'used');
	await expect(sheetMark).toHaveAttribute('data-vote', 'used');
	await expect(sheetMark).toHaveAttribute('data-used-look', 'hollow');
	await expect(sheetMark.locator('[data-icon="ph:ghost"]')).toBeAttached();
	await ghost.tap();
	await expect(ghost).toHaveAttribute('aria-pressed', 'false');
	await expect(ghostMark).toHaveAttribute('data-vote', 'unused');
	// A good Outlaw: the token stays upright (Trevor, 2026-10-18). Its emoji icon is the same for
	// either alignment (Trevor, 2026-12-17: no team colour around the character).
	const outlawIcon = page.locator('[data-testid="seat"][aria-label^="Seat 1:"] .token img');
	// The ⋯ menu heads with the standard badge with player, not a badge beside plain text
	// (Trevor, 2026-11-06).
	await sheet.getByRole('button', { name: 'Seat actions' }).tap();
	const menuTitle = page
		.getByRole('dialog')
		.last()
		.locator('[data-scope="dialog"][data-part="title"]');
	await expect(menuTitle.locator('[data-character-id="outlaw"]')).toContainText(/Outlaw\s*Ana/);
	await page.keyboard.press('Escape');
	const beforeAlignment = await storedGames(page);
	await seatMenu(page, sheet, 'Change alignment');
	await page
		.getByRole('dialog', { name: 'Alignment' })
		.getByRole('button', { name: 'Confirm' })
		.tap();
	await expect(sheet).toContainText(/Beast · Good · Seat 1[\s\S]*Outlaw/);
	await expect(page.locator('[data-testid="seat"][aria-label^="Seat 1:"]')).toHaveAttribute(
		'aria-label',
		/, good$/
	);
	await expect(outlawIcon).toHaveAttribute('src', /^data:image\/png|\/cowboy-hat-face\.svg$/);
	await expect(page.locator('[data-testid="seat"][aria-label^="Seat 1:"] .disc > .face')).toHaveCSS(
		'rotate',
		'none'
	);

	// The game saves to IndexedDB after each change: wait for that before reloading.
	await expect.poll(() => storedGames(page)).not.toBe(beforeAlignment);
	await page.reload();
	const seat = page.getByRole('button', { name: /^Seat 1:/ });
	await expect(seat).toHaveAccessibleName('Seat 1: Ana, Outlaw, dead, good');
	sheet = await openSeat(page, 1);
	await expect(sheet.getByRole('combobox', { name: 'Status: Dead: Executed' })).toBeVisible();
});

test('tapping the seat token shows the character; changing it goes through the … menu and asks', async ({
	page
}) => {
	await startGame(page);
	const sheet = await openSeat(page, 1);
	await sheet.getByRole('button', { name: 'Choose' }).tap();
	await page
		.getByRole('dialog', { name: 'Character for Seat 1' })
		.getByRole('button', { name: 'Outlaw', exact: true })
		.tap();
	// No "Ability works" line: only an impairment is stated.
	await expect(sheet).not.toContainText('Ability works');

	await sheet.getByRole('button', { name: 'About the Outlaw' }).tap();
	const details = page.getByRole('dialog', { name: 'Outlaw' });
	await expect(details).toContainText('Beast');
	// Opened from a seat, the details name the seat and its alignment too (plan L26).
	await expect(details.getByTestId('character-seat')).toHaveText('Seat 1 · Evil');
	await details.getByRole('button', { name: 'Close' }).tap();
	await expect(sheet).toContainText(/Beast · Evil · Seat 1[\s\S]*Outlaw/);

	// The … menu names the character first.
	await sheet.getByRole('button', { name: 'Seat actions' }).tap();
	const actions = page.getByRole('dialog', { name: 'Seat 1' }).last();
	await expect(actions.locator('[data-character-id="outlaw"]')).toBeVisible();
	await actions.getByRole('button', { name: 'Change character' }).tap();
	await page
		.getByRole('dialog', { name: 'Character for Seat 1' })
		.getByRole('button', { name: 'Railroad Tycoon', exact: true })
		.tap();
	const confirm = page.getByRole('alertdialog', { name: 'Change character?' });
	// The seat by number and name, both roles, and the reminders the change takes off.
	await expect(confirm).toContainText(/Player\s*Outlaw\s*Seat 1\s*Current role/);
	await expect(confirm).toContainText('New role');
	await expect(confirm.locator('[data-character-id="outlaw"]').first()).toBeVisible();
	await expect(confirm.locator('[data-character-id="railroadtycoon"]')).toBeVisible();
	await expect(confirm).toContainText('Reminders from the previous character will be removed.');
	await expect(confirm).toContainText(/Removed\s*No reminders/);
	await confirm.getByRole('button', { name: 'Confirm', exact: true }).tap();
	await expect(sheet).toContainText(/Henchman · Evil · Seat 1[\s\S]*Railroad Tycoon/);
	// The seat keeps its changes, in a window of their own from the ⋯ menu (Trevor, 2026-10-18).
	await seatMenu(page, sheet, 'Character history');
	const changes = page.getByRole('dialog', { name: /^Character history for .*Seat 1$/ });
	await expect(changes.getByTestId('seat-changes')).toContainText(/Outlaw\s*→\s*Railroad Tycoon/);
	await changes.getByRole('button', { name: 'Close' }).tap();

	// Alignment says what it is and what it becomes.
	await seatMenu(page, sheet, 'Change alignment');
	const alignment = page.getByRole('dialog', { name: 'Alignment' });
	await expect(alignment).toContainText('Now');
	await expect(alignment).toContainText('Evil');
	await expect(alignment).toContainText('Becomes');
	await alignment.getByRole('button', { name: 'Confirm' }).tap();
	await expect(sheet).toContainText(/Henchman · Good · Seat 1[\s\S]*Railroad Tycoon/);
});

test('history, add seat and remove', async ({ page }) => {
	await startGame(page);
	// Adding a seat asks where it goes: between two neighbours. The new seat then opens.
	await addSeat(page, 'Place between Seat 2 and Seat 3');
	await expect(page.getByTestId('seat')).toHaveCount(9);
	await expect(page.getByRole('button', { name: /^Place between/ })).toHaveCount(0);
	// The new seat just appears; nothing opens by itself (Trevor, 2026-10-16).
	await expect(page.locator('[data-scope="drawer"][data-part="content"]')).toHaveCount(0);

	// History lists the change; going back to before it asks first.
	await menu(page, 'History');
	const history = page.getByTestId('history');
	// By stage, each a gold band with its count (Trevor, 2026-11-19): all of this is Setup.
	await expect(history.getByRole('button', { name: /^Setup/ })).toHaveCount(1);
	await expect(history.getByRole('button', { name: /^(Night|Day) \d/ })).toHaveCount(0);
	// Each line has its number, the oldest 1 (Trevor, 2026-11-01).
	const numbers = history.getByTestId('history-number');
	await expect(numbers.last()).toHaveText('1');
	await expect(numbers.first()).toHaveText(String(await numbers.count()));
	const added = history.getByRole('listitem').filter({ hasText: 'Added Seat 3' });
	await added.getByRole('button', { name: 'Restore' }).tap();
	const back = page.getByRole('alertdialog', { name: 'Restore?' });
	await expect(back).toContainText('Undo 1 change, back to just before');
	await back.getByRole('button', { name: 'Confirm' }).tap();
	await expect(page.getByTestId('seat')).toHaveCount(8);
	// The undone change stays, greyed out, and can be restored.
	await added.getByRole('button', { name: 'Restore' }).tap();
	await page
		.getByRole('alertdialog', { name: 'Restore?' })
		.getByRole('button', { name: 'Confirm' })
		.tap();
	await expect(page.getByTestId('seat')).toHaveCount(9);
	await closePane(page);

	const sheet = await openSeat(page, 5);
	await nameSeat(sheet, 'Ben');
	// No Swap seats: players are moved on the board (Arrange seats).
	await sheet.getByRole('button', { name: 'Seat actions' }).tap();
	await expect(page.getByRole('dialog').getByRole('button', { name: 'Swap seats' })).toHaveCount(0);
	await page.keyboard.press('Escape');
	await sheet.getByRole('button', { name: 'Seat actions' }).tap();
	// The trash sits beside the close X (Trevor, 2026-10-17).
	await page.locator('.head-actions').getByRole('button', { name: 'Remove seat' }).tap();
	const remove = page.getByRole('alertdialog', { name: 'Remove Ben?' });
	// The player count change, and whether the characters still fit the setup sheet.
	await expect(remove.getByTestId('table-check')).toContainText('9 → 8');
	await expect(remove.getByTestId('table-check')).toContainText('the setup sheet');
	await remove.getByRole('button', { name: 'Confirm' }).tap();
	await expect(page.getByTestId('seat')).toHaveCount(8);
});

test('an orphan character is flagged, its mark says why, and old names are not suggested', async ({
	page
}) => {
	await startGame(page);
	let sheet = await openSeat(page, 1);
	await nameSeat(sheet, 'Zed');
	await sheet.getByRole('button', { name: 'Choose' }).tap();
	const picker = page.getByRole('dialog', { name: 'Character for Zed' });
	await picker.getByText('Include characters not on the script').tap();
	await picker.getByRole('button', { name: 'Revenant', exact: true }).tap();
	await expect(sheet.getByText('Not on the script')).toBeVisible();
	await expect(seatLabelled(page, 'Seat 1: Zed, Revenant, not on the script')).toBeAttached();
	// The top-middle mark is the seat's issue mark: a tap says what is wrong (Trevor,
	// 2026-11-15: "make it so you can tap to see what the issue is").
	await closeSheet(page);
	await page.getByTestId('seat').first().getByTestId('issue-mark').tap();
	const issues = page.getByRole('dialog', { name: 'Zed', exact: true });
	await expect(issues.getByTestId('seat-issues')).toContainText('Not on the script');
	await expect(issues.getByRole('listitem')).toHaveCount(1);
	await escapeFrom(issues);
	sheet = await openSeat(page, 1);

	// Names come only from the room's phones, never from earlier seats or games (Trevor,
	// 2026-10-26): with no room, a name used before is not offered.
	await nameSeat(sheet, 'Amy');
	await closeSheet(page);
	sheet = await openSeat(page, 2);
	await sheet.getByRole('button', { name: 'Edit player name' }).tap();
	await sheet.getByRole('textbox', { name: 'Player name' }).fill('Z');
	await expect(sheet.getByRole('group', { name: 'Name suggestions' })).toHaveCount(0);
});

test('Strangers join as a new seat, and Omens sit in the corner', async ({ page }) => {
	await startGame(page);
	// A Stranger joins as a new seat: Add seat, then choose them for it.
	await addSeat(page, 'Place between Seat 8 and Seat 1');
	await openSeat(page, 9);
	await page
		.locator('[data-scope="drawer"][data-part="content"]')
		.getByRole('button', { name: 'Choose' })
		.first()
		.tap();
	await page
		.getByRole('dialog', { name: 'Character for Seat 9' })
		.getByRole('button', { name: 'Vote Snatcher, Recommended', exact: true })
		.tap();
	await page.getByRole('dialog', { name: 'Alignment' }).getByRole('button', { name: 'Evil' }).tap();
	await expect(seatLabelled(page, 'Seat 9: no name, Vote Snatcher')).toBeAttached();
	await closeSheet(page);

	await menu(page, 'Add rule');
	await page
		.getByRole('dialog', { name: 'Add rule' })
		.getByRole('button', { name: 'Fair Fight', exact: true })
		.tap();
	const fabled = page
		.getByRole('list', { name: 'Omens and Edicts' })
		.getByRole('button', { name: 'Fair Fight' });
	await expect(fabled).toBeVisible();
	// Always small in the corner, never the middle (Trevor, 2026-10-30: "only corner").
	await expect(
		page.locator('.rules-edge').getByRole('button', { name: 'Fair Fight' })
	).toBeVisible();
	await fabled.tap();
	// Its token opens its entry, as a seat's token does (Trevor, 2026-10-18).
	await page.getByRole('button', { name: 'About the Fair Fight' }).tap();
	const entry = page.getByRole('dialog', { name: 'Fair Fight' }).last();
	await expect(entry.locator('header.character')).toBeVisible();
	await entry.getByRole('button', { name: 'Close' }).tap();
	await expect(page.getByRole('dialog', { name: 'Fair Fight' })).toHaveCount(1);
	// The trash sits beside the close X (Trevor, 2026-10-17).
	await page
		.getByRole('dialog', { name: 'Fair Fight' })
		.locator('.head-actions')
		.getByRole('button', { name: 'Remove from the game' })
		.tap();
	await page
		.getByRole('alertdialog', { name: 'Remove from the game?' })
		.getByRole('button', { name: 'Confirm', exact: true })
		.tap();
	await expect(fabled).toBeHidden();
});

test("Beast bluffs open in the pane's Game, and a seat shows its token to the player", async ({
	page
}) => {
	await startGame(page);
	await menu(page, 'Beast bluffs');
	const bluffs = page.getByTestId('pane-bluffs');
	await expect(bluffs).toBeVisible();
	// An edit left open is dropped on leaving the view: back on Bluffs, the sets show (Trevor,
	// 2026-11-19).
	await bluffs
		.getByRole('button', { name: /^Choose the/ })
		.first()
		.tap();
	await expect(bluffs.getByTestId('bluff-set')).toHaveCount(0);
	// Cancel and Confirm in the pane's footer, under the list that scrolls (Trevor, 2026-11-19).
	await expect(
		bluffs.getByTestId('pane-footer').getByRole('button', { name: 'Confirm' })
	).toBeVisible();
	const pane = page.getByTestId('storyteller-pane');
	await pane.getByRole('tab', { name: 'Day', exact: true }).tap();
	await pane.getByRole('tab', { name: 'Bluffs', exact: true }).tap();
	await expect(bluffs.getByTestId('bluff-set').first()).toBeVisible();
	await closePane(page);

	const sheet = await openSeat(page, 1);
	// The eye beside ⋯ shows the token (Trevor, 2026-10-16); it is no longer in the ⋯ menu.
	const show = sheet.getByRole('button', { name: 'Show to player' });
	await expect(show).toBeDisabled();
	await sheet.getByRole('button', { name: 'Seat actions' }).tap();
	await expect(
		page.getByRole('dialog', { name: 'Seat 1' }).getByRole('button', { name: 'Show to player' })
	).toHaveCount(0);
	await page.keyboard.press('Escape');
	await sheet.getByRole('button', { name: 'Choose' }).tap();
	await page
		.getByRole('dialog', { name: 'Character for Seat 1' })
		.getByRole('button', { name: 'Piano Player', exact: true })
		.tap();
	await show.tap();
	const shown = page.locator('[data-testid="show-to-player"][open]');
	await expect(shown).toBeVisible();
	// The name is always on the token (Trevor, 2026-12-17).
	await expect(shown.getByTestId('token-name')).toHaveText('Piano Player');
	// The seat's sheet stays open underneath the whole time (Trevor, 2026-10-17).
	await expect(sheet).toHaveAttribute('data-state', 'open');
	// A tap on the player view doesn't reach the sheet, and Esc closes only the view.
	await shown.tap({ position: { x: 20, y: 200 } });
	await expect(shown).toBeVisible();
	await page.keyboard.press('Escape');
	await expect(shown).toBeHidden();
	await expect(sheet).toHaveAttribute('data-state', 'open');
	await show.tap();
	await expect(shown).toBeVisible();
	await shown.getByRole('button', { name: 'Close' }).tap();
	await expect(shown).toBeHidden();
	await expect(sheet).toBeVisible();
	await expect(sheet).toHaveAttribute('data-state', 'open');
});

test('the board leads to setup and the day; setup ends on the setup reminders', async ({
	page
}) => {
	await startGame(page);
	const board = page.url();
	// Set up is the bank's end cell while tokens are still to be handed out (Trevor,
	// 2026-10-19: "a lot of the game flow comes from that button"), and nowhere else.
	await expect(page.getByRole('button', { name: 'Set up', exact: true })).toHaveCount(1);
	await expect(bankNight(page, 'Start game')).toHaveCount(0);
	// Arranging seats keeps Set up there, disabled until Done on a phone (Trevor, 2026-10-22);
	// beside the board seats drag without a mode, so it stays ready (2026-12-23).
	await menu(page, 'Seating');
	if (await paneIsSheet(page)) await expect(bankNight(page, 'Set up')).toBeDisabled();
	else await expect(bankNight(page, 'Set up')).toBeEnabled();
	await expect(bankNight(page, 'Start game')).toHaveCount(0);
	await leaveSeating(page);
	await bankNight(page, 'Set up').tap();
	await expect(page).toHaveURL(`${board}/setup`);
	// The last setup step opens the board, whose bank starts with the setup reminders.
	await page.goto(`${board}#setup-reminders`);
	await expect(page).toHaveURL(board);
	await paneDay(page);
	await expect(page.getByTestId('pane-day')).toBeVisible();
	await expect(page).toHaveURL(board);
});

test('a new game can use a custom script from the Library', async ({ page }) => {
	await page.goto('/library');
	await openImport(page);
	const dialog = page.getByRole('dialog', { name: 'Import', exact: true });
	await dialog
		.getByLabel('Link or JSON')
		.fill(
			JSON.stringify([{ id: '_meta', name: 'Pocket Storm' }, 'cardcounter', 'folkhero', 'outlaw'])
		);
	await dialog.getByRole('button', { name: 'Confirm' }).tap();
	await expect(libraryItem(page, 'Pocket Storm')).toBeVisible();

	await startGame(page, 'Pocket Storm');
	await expect(page.getByTestId('script-title')).toContainText('Pocket Storm');
});

test('reminders: put on from the bank, then moved and removed from the seat sheet', async ({
	page
}) => {
	await startGame(page);
	let sheet = await openSeat(page, 1);
	await sheet.getByRole('button', { name: 'Choose' }).tap();
	await page
		.getByRole('dialog', { name: 'Character for Seat 1' })
		.getByRole('button', { name: 'Apothecary', exact: true })
		.tap();
	// Added from the bank only, never from the seat's sheet (Trevor, 2026-10-29).
	await expect(sheet.getByRole('button', { name: 'Add reminder' })).toHaveCount(0);
	await closeSheet(page);

	const bin = await openBin(page);
	// Not in play, but never in the bag: only the Impostor's global reminder, which marks who is
	// secretly the Impostor; none of the Barkeep's.
	await expect(bin.getByRole('button', { name: 'Is The Impostor reminder' })).toBeVisible();
	await expect(bin.getByRole('button', { name: 'Citizen reminder' })).toHaveCount(0);
	await putReminder(page, 'Poisoned', 1);
	await putReminder(page, 'Is The Impostor', 1);
	// Each token is placed once: the Apothecary's one "Poisoned" has left the bank.
	await openBin(page);
	await expect(bin.getByRole('button', { name: 'Poisoned reminder' })).toHaveCount(0);
	await closeBin(page);

	// The big token shows who they really are, the Impostor, with the Apothecary they believe they are.
	await expect(
		seatLabelled(
			page,
			'Seat 1: no name, Impostor, evil, believes they are the Apothecary, 2 reminders'
		)
	).toBeAttached();
	// The Apothecary is evil, so its reminder's rim is red; the emoji icon is the same either way.
	const poisoned = page.locator('[data-testid="board-reminder"][aria-label="Poisoned reminder"]');
	await expect(poisoned).toHaveAttribute('data-alignment', 'evil');
	await expect(poisoned.locator('img')).toHaveAttribute(
		'src',
		/^data:image\/png|\/test-tube\.svg$/
	);
	// Moved on the board: tapped, then the seat it goes to (Trevor, 2026-10-30).
	await moveOnBoard(page, 'Poisoned', 1, 3);
	await expect(seatLabelled(page, 'Seat 3: no name, no character, 1 reminder')).toBeAttached();
	sheet = await openSeat(page, 1);
	await sheet.getByRole('button', { name: 'Actions for Is The Impostor' }).tap();
	await page
		.getByRole('dialog', { name: 'Is The Impostor' })
		.getByRole('button', { name: 'Remove reminder' })
		.tap();
	// It normally stays put, so taking it off asks first.
	const ask = page.getByRole('alertdialog', { name: 'Confirm change?' });
	// The token is the round one the board draws, not the in-text chip (Trevor, 2026-11-03).
	await expect(ask.getByTestId('board-reminder')).toHaveAttribute(
		'aria-label',
		'Is The Impostor reminder'
	);
	await ask.getByRole('button', { name: 'Confirm', exact: true }).tap();
	await expect(sheet.getByText('No reminders', { exact: true }).last()).toBeVisible();
});

test('seats can be arranged: dragged anywhere, kept through a rotation, distributed', async ({
	page
}) => {
	await startGame(page);
	const seat = (n: number) => page.getByRole('button', { name: new RegExp(`^Seat ${n}:`) });
	const centre = async (n: number) => {
		const box = (await seat(n).boundingBox())!;
		return { x: box.x + box.width / 2, y: box.y + box.height / 2 };
	};
	const board = (await page.locator('.board').boundingBox())!;
	const seat2 = await centre(2);

	const beside = !(await paneIsSheet(page));
	await menu(page, 'Seating');
	const toolbar = seatingTools(page);
	await expect(toolbar).toBeVisible();
	// Beside the board Seating is in the pane's Seats, always ready, with no Done (Trevor,
	// 2026-12-23), and the top bar keeps its own buttons (2026-11-19); a phone's bar swaps in
	// Seating's.
	const bar = page.getByRole('toolbar', { name: 'Binder' });
	await expect(bar.getByRole('button', { name: 'Script' })).toHaveCount(beside ? 1 : 0);
	await expect(toolbar.getByRole('button', { name: 'Done' })).toHaveCount(beside ? 0 : 1);

	// Drag seat 1 inside the circle (clear of the centre buttons); the others stay put.
	const from = await centre(1);
	const to = { x: board.x + board.width / 2, y: board.y + board.height * 0.3 };
	await page.mouse.move(from.x, from.y);
	await page.mouse.down();
	await page.mouse.move((from.x + to.x) / 2, (from.y + to.y) / 2, { steps: 4 });
	await page.mouse.move(to.x, to.y, { steps: 4 });
	await page.mouse.up();
	const moved = await centre(1);
	expect(Math.abs(moved.x - to.x)).toBeLessThan(4);
	expect(Math.abs(moved.y - to.y)).toBeLessThan(4);
	expect(await centre(2)).toEqual(seat2);

	// No gap buttons: spacing is set by dragging seats (Trevor, 2026-10-16).
	await expect(page.getByRole('button', { name: /^Space after seat/ })).toHaveCount(0);

	// Rotating moves the players, not the places: the hand-placed spot stays put.
	await toolbar.getByRole('button', { name: 'Rotate players clockwise' }).tap();
	// Seat 8's player is in seat 1 now, and keeps the name "Seat 8" (Trevor, 2026-10-22).
	await expect(seatLabelled(page, 'Seat 1: Seat 8')).toBeAttached();
	const turned = await centre(1);
	expect(Math.abs(turned.x - to.x)).toBeLessThan(4);
	expect(Math.abs(turned.y - to.y)).toBeLessThan(4);
	await leaveSeating(page);

	// The layout is kept on this device, and seats open their sheet again.
	await page.reload();
	await expect(page.getByTestId('seat')).toHaveCount(8);
	const after = await centre(1);
	expect(Math.abs(after.x - to.x)).toBeLessThan(4);
	await openSeat(page, 1);
	await closeSheet(page);

	// Distribute (Trevor, 2026-11-01: was Spread evenly) puts everyone back round the table.
	await menu(page, 'Seating');
	await (await distributeButton(page)).tap();
	await expect(await distributeButton(page)).toBeDisabled();
	if (await page.getByRole('dialog', { name: 'Space map' }).count())
		await page.keyboard.press('Escape');
	const spread = await centre(1);
	expect(Math.abs(spread.x - from.x)).toBeLessThan(4);
	expect(Math.abs(spread.y - from.y)).toBeLessThan(4);

	// A seat dragged past its neighbours stays there: seats renumber to match (Trevor,
	// 2026-10-16), then Distribute. Seat 2 goes just past seat 4, towards seat 5.
	const at = [1, 2, 3, 4, 5, 6, 7, 8].map((n) => centre(n));
	const [c2, c4, c5] = [await at[1], await at[3], await at[4]];
	// Inside the circle, clear of the seats, so it is a placement, not a drop on a seat.
	const mid = { x: board.x + board.width / 2, y: board.y + board.height / 2 };
	const edge = { x: c4.x * 0.7 + c5.x * 0.3, y: c4.y * 0.7 + c5.y * 0.3 };
	const past = { x: edge.x * 0.6 + mid.x * 0.4, y: edge.y * 0.6 + mid.y * 0.4 };
	await page.mouse.move(c2.x, c2.y);
	await page.mouse.down();
	await page.mouse.move((c2.x + past.x) / 2, (c2.y + past.y) / 2, { steps: 4 });
	await page.mouse.move(past.x, past.y, { steps: 4 });
	await page.mouse.up();
	await (await distributeButton(page)).tap();
	// Seats 3 and 4 move up one place; the dragged seat is now Seat 4, where seat 4 was.
	const four = await centre(4);
	expect(Math.abs(four.x - c4.x)).toBeLessThan(4);
	expect(Math.abs(four.y - c4.y)).toBeLessThan(4);
	expect(await centre(1)).toEqual(spread);
});

test('the name is edited in place; Done saves and closes the keyboard', async ({ page }) => {
	await startGame(page);
	const sheet = await openSeat(page, 1);
	await sheet.getByRole('button', { name: 'Edit player name' }).tap();
	const name = sheet.getByRole('textbox', { name: 'Player name' });
	await expect(name).toBeFocused();
	await name.fill('Ana');
	await expect(name).toHaveAttribute('enterkeyhint', 'done');
	await name.press('Enter');
	await expect(page.getByRole('heading', { name: 'Ana' })).toBeVisible();
	// Focus leaving the field is what closes a phone's on-screen keyboard.
	await expect(name).toBeHidden();
	await expect(seatLabelled(page, 'Seat 1: Ana')).toBeAttached();

	// Escape puts the name back as it was.
	await sheet.getByRole('button', { name: 'Edit player name' }).tap();
	await name.fill('Bob');
	await name.press('Escape');
	await expect(page.getByRole('heading', { name: 'Ana' })).toBeVisible();
	await expect(sheet).toBeVisible();
});

test('a reminder on the board drags to another seat (the Riverboat Captain picks again)', async ({
	page
}) => {
	await startGame(page, 'Bad Blood');
	const sheet = await openSeat(page, 1);
	await sheet.getByRole('button', { name: 'Choose character' }).first().tap();
	await page
		.getByRole('dialog', { name: 'Character for Seat 1' })
		.getByRole('button', { name: 'Riverboat Captain', exact: true })
		.tap();
	await closeSheet(page);
	await putReminder(page, 'Drunk', 1);

	// The token is drawn on the board, not as a number.
	const token = page.getByRole('button', { name: 'Drunk reminder' });
	await expect(token).toBeVisible();
	const centre = async (locator: ReturnType<Page['getByRole']>) => {
		const box = (await locator.boundingBox())!;
		return { x: box.x + box.width / 2, y: box.y + box.height / 2 };
	};
	const drag = async (to: { x: number; y: number }) => {
		const from = await centre(token);
		await page.mouse.move(from.x, from.y);
		await page.mouse.down();
		await page.mouse.move((from.x + to.x) / 2, (from.y + to.y) / 2, { steps: 4 });
		await page.mouse.move(to.x, to.y, { steps: 4 });
		await page.mouse.up();
	};

	// While dragged, the board says where the token came from.
	{
		const from = await centre(token);
		await page.mouse.move(from.x, from.y);
		await page.mouse.down();
		await page.mouse.move(from.x + 30, from.y + 30, { steps: 4 });
		// Nothing names where it came from: tapping the reminder says (Trevor, 2026-10-24).
		await expect(page.getByTestId('drag-source')).toHaveCount(0);
		// The seat it comes from is marked unlike the others (Trevor, 2026-10-20).
		await expect(page.locator('[data-testid="seat"][data-from]')).toHaveCount(1);
		await expect(seatLabelled(page, 'Seat 1:')).toHaveAttribute('data-from', 'true');
		await page.mouse.move(from.x, from.y, { steps: 2 });
		await page.mouse.up();
	}

	// Dropped away from any seat: nothing changes.
	const board = (await page.locator('.board').boundingBox())!;
	await drag({ x: board.x + board.width / 2, y: board.y + board.height / 2 });
	await expect(seatLabelled(page, 'Seat 1: no name, Riverboat Captain, 1 reminder')).toBeAttached();

	// Dropped on seat 3: moved there, and History has it.
	await drag(await centre(page.getByRole('button', { name: /^Seat 3:/ })));
	await expect(seatLabelled(page, 'Seat 3: no name, no character, 1 reminder')).toBeAttached();
	await expect(seatLabelled(page, 'Seat 1: no name, Riverboat Captain')).toHaveAttribute(
		'aria-label',
		'Seat 1: no name, Riverboat Captain'
	);
	await menu(page, 'History');
	// The entry says where the token came from as well as where it went.
	await expect(page.getByTestId('history')).toContainText(
		/Drunk moved from\s+Riverboat Captain.* to Seat 3/
	);
	// Filtered by player (Trevor, 2026-10-19): only entries naming Seat 1, the Riverboat Captain's seat;
	// the Impostor reminder's own character is no filter.
	const history = page.getByTestId('history');
	// One drop-down, each player shown as their character and name (Trevor, 2026-11-20: A).
	const filter = history.getByRole('combobox', { name: 'Show changes for' });
	await expect(filter).toContainText('All players');
	await filter.tap();
	const seatOne = page.getByRole('option', { name: /Seat 1\b/ });
	await expect(page.getByRole('option', { name: /Seat 3\b/ })).toBeVisible();
	await expect(page.getByRole('option', { name: /Drunk/ })).toHaveCount(0);
	await seatOne.tap();
	await expect(seatOne).toHaveAttribute('aria-selected', 'true');
	await expect(history.locator('.history li')).not.toHaveCount(0);
	for (const text of await history.locator('.history li .text').allTextContents())
		expect(text).toMatch(/Riverboat Captain/);
	await seatOne.tap();
	await expect(filter).toContainText('All players');
	await page.keyboard.press('Escape');
	await expect(seatOne).toBeHidden();
	await expect(history).toContainText('New game:');
	await page.keyboard.press('Escape');

	// A tap picks the token up as a bank token's does (Trevor, 2026-10-30), not the seat's sheet
	// under it (Trevor, 2026-10-18); tapping it in hand opens only the reminder, its
	// character's ability first (Trevor, 2026-10-17).
	// That tap's click, which the browser sends after the dialog has opened under the finger,
	// reaches nothing in the dialog (Trevor, 2026-10-18).
	await page.evaluate(() => {
		const w = window as unknown as { clicksInDialog: number };
		w.clicksInDialog = 0;
		document.addEventListener(
			'click',
			(event) => {
				if ((event.target as Element).closest('[role="dialog"]')) w.clicksInDialog += 1;
			},
			true
		);
	});
	await token.tap();
	await expect(inHand(page)).toBeVisible();
	await expect(page.locator('[data-scope="drawer"][data-part="content"]')).toBeHidden();
	await inHand(page).getByRole('button', { name: 'About this reminder' }).tap();
	const reminder = page.getByRole('dialog', { name: 'Drunk' });
	await expect(reminder).toBeVisible();
	await page.waitForTimeout(600);
	expect(
		await page.evaluate(() => (window as unknown as { clicksInDialog: number }).clicksInDialog)
	).toBe(0);
	// That character as the Script tab shows it (Trevor, 2026-10-30), with no "From" line
	// above it, as the row already names it (Trevor, 2026-11-01).
	await expect(reminder).not.toContainText(/From\s*Riverboat Captain/);
	await expect(reminder.locator('.ring-row')).toContainText('Riverboat Captain');
	await expect(reminder.locator('.ring-row')).toContainText(/pick 1 living player/i);
	await expect(page.locator('[data-scope="drawer"][data-part="content"]')).toBeHidden();
	await reminder.getByRole('button', { name: 'Close' }).tap();
	await expect(reminder).toBeHidden();
	await expect(page.locator('[data-scope="drawer"][data-part="content"]')).toBeHidden();
});

test('every reminder on a crowded seat is shown and can be dragged off', async ({ page }) => {
	await roomAboveBar(page);
	await startGame(page);
	// Three characters in play, each with two reminders, plus the Impostor's: seven on one seat.
	for (const [seat, name] of [
		[1, 'Barkeep'],
		[2, 'Bookkeeper'],
		[3, 'Private Eye']
	] as const) {
		const sheet = await openSeat(page, seat);
		await sheet.getByRole('button', { name: 'Choose' }).tap();
		await page
			.getByRole('dialog', { name: `Character for Seat ${seat}` })
			.getByRole('button', { name, exact: true })
			.tap();
		await closeSheet(page);
	}
	for (const label of [
		'Citizen',
		'Outcast',
		'Henchman',
		'Wrong',
		'Wrong',
		'Wrong',
		'Is The Impostor'
	]) {
		await putReminder(page, label, 4);
		// A token put where it doesn't usually go says so in a toast, which sits over the bank's
		// Every reminder button for its 3 s: dismissed, as a player in a hurry would, so seven
		// tokens don't spend the test's time waiting for toasts to leave.
		await dismissToasts(page);
	}
	await expect(seatLabelled(page, 'Seat 4: no name, Impostor, 7 reminders')).toBeAttached();

	// Each one is on the board and on top where it sits, so a finger can take any of them.
	// (The bank, under the board, keeps its generic ∞ reminder.)
	const tokens = page.locator('[data-testid="board-reminder"]:not([data-tray] *)');
	await expect(tokens).toHaveCount(7);
	for (let i = 0; i < 7; i++) {
		const box = (await tokens.nth(i).boundingBox())!;
		const hit = await tokens
			.nth(i)
			.evaluate(
				(el, [x, y]) => el.contains(document.elementFromPoint(x, y)),
				[box.x + box.width / 2, box.y + box.height / 2]
			);
		expect(hit).toBe(true);
	}

	// The last one drags onto Seat 6.
	const last = tokens.last();
	const from = (await last.boundingBox())!;
	const to = (await page.getByRole('button', { name: /^Seat 6:/ }).boundingBox())!;
	await page.mouse.move(from.x + from.width / 2, from.y + from.height / 2);
	await page.mouse.down();
	await page.mouse.move(to.x + to.width / 2, to.y + to.height / 2 - 20, { steps: 6 });
	await page.mouse.move(to.x + to.width / 2, to.y + to.height / 2, { steps: 4 });
	await page.mouse.up();
	// It is the Impostor's, which normally stays put, so the move asks first.
	await page
		.getByRole('alertdialog', { name: 'Confirm change?' })
		.getByRole('button', { name: 'Confirm', exact: true })
		.tap();
	await expect(seatLabelled(page, 'Seat 6: no name, Impostor, 1 reminder')).toBeAttached();
	await expect(seatLabelled(page, 'Seat 4: no name, no character, 6 reminders')).toBeAttached();
});

test('the night order is walked through from the bank, and End night starts the day', async ({
	page
}) => {
	await startGame(page);
	const sheet = await openSeat(page, 1);
	await nameSeat(sheet, 'Sam');
	await sheet.getByRole('button', { name: 'Choose' }).first().tap();
	await page
		.getByRole('dialog', { name: 'Character for Sam' })
		.getByRole('button', { name: 'Piano Player', exact: true })
		.tap();
	await closeSheet(page);

	// The night order is no menu item (Trevor, 2026-10-18): the bank runs it, and the Script
	// screen lists it.
	const strip = await walkTo(page, 'Piano Player');
	await expect(strip).toContainText('Sam');

	// End night at the end of the reminder bank ends the night and starts Day 1 (Trevor,
	// 2026-10-18), once Dusk has started it.
	// The day timer is on the board from the start (Trevor, 2026-10-17).
	const boardTimer = page.locator('.toolbar-timer').getByTestId('day-timer');
	await expect(boardTimer).toBeVisible();
	await endNight(page);
	await expect(page.getByTestId('pane-day')).toBeVisible();
	await closePane(page);
	await expect(boardTimer).toBeVisible();
	// Start is in the top bar, or a phone's timer sheet from its clock.
	await expect(
		(await timerControls(page)).getByRole('button', { name: 'Start timer' })
	).toBeVisible();
	await closeTimerSheet(page);
	// Day has come: the button can't start another day; Execution, in place of End day,
	// starts the next night (Trevor, 2026-10-19; 2026-10-22).
	await expect(bankNight(page, 'End night')).toHaveCount(0);
	await expect(bankNight(page, 'Execution')).toBeEnabled();
});

test('a night step offers the info tokens its text names', async ({ page }) => {
	// A Henchman who becomes the Outlaw is shown
	// "You are" and the Outlaw token (Trevor, 2026-10-19: such tokens are ready in the step).
	await startGame(page);
	const sheet = await openSeat(page, 1);
	await sheet.getByRole('button', { name: 'Choose' }).first().tap();
	await page
		.getByRole('dialog', { name: 'Character for Seat 1' })
		.getByRole('button', { name: 'Outlaw', exact: true })
		.tap();
	await closeSheet(page);
	await walkTo(page, 'Dusk');
	await endNight(page);
	const day = page.getByTestId('pane-day');
	await expect(day).toBeVisible();
	await closePane(page);
	if (await paneIsSheet(page)) await expect(day).toBeHidden();

	// Tapped at its count: the middle of the Outlaw's text is a glossary word with its own popover.
	await walkTo(page, 'Outlaw');
	await openWalkStep(page);
	const step = nightStep(page, 'Outlaw');
	// The card is on the line that names it (Trevor, 2026-11-06), with no list of cards below.
	const lines = step.getByTestId('night-lines');
	await expect(lines.getByRole('button', { name: /^Show to player/ })).toHaveCount(1);
	await expect(step.getByTestId('step-info-tokens')).toHaveCount(0);
	// The Outlaw's rules fill in its own token (Trevor, 2026-10-24), so the card shows at once.
	await lines.getByRole('button', { name: 'Show to player: You are (Outlaw)', exact: true }).tap();
	const shown = page.locator('[data-testid="show-to-player"][open]');
	await expect(shown.getByRole('img', { name: /Outlaw token/ })).toBeVisible();
	// The step stays open under the card, for the rest of the Outlaw's turn: closing the card goes
	// straight back to it, not to the info tokens list (Trevor, 2026-10-26).
	const gaps = await watchStep(page, 'Outlaw');
	await shown.getByRole('button', { name: 'Close' }).tap();
	await expect(step).toBeVisible();
	await expect(page.getByRole('dialog', { name: 'Info tokens' })).toHaveCount(0);
	expect(await gaps()).toEqual([]);
});

for (const mode of ['Off', 'Automatically remove', 'Ask at dawn to remove', 'Ask, kept'] as const) {
	test(`Remove reminders that run out, ${mode}: the Deputy's Safe at dawn`, async ({ page }) => {
		// The Safe reminder comes off at dawn. One
		// Storyteller setting, off by default, decides every timed reminder change; Ask at dawn
		// lists the tokens that ran out, each with a switch (Trevor, 2026-11-03).
		await startGame(page);
		const ask = mode === 'Ask at dawn to remove' || mode === 'Ask, kept';
		if (mode !== 'Off') await removeReminders(page, ask ? 'Ask at dawn to remove' : mode);
		const sheet = await openSeat(page, 1);
		await sheet.getByRole('button', { name: 'Choose' }).first().tap();
		await page
			.getByRole('dialog', { name: 'Character for Seat 1' })
			.getByRole('button', { name: 'Deputy', exact: true })
			.tap();
		await closeSheet(page);
		await putReminder(page, 'Safe', 2);
		const seat2 = seatLabelled(page, 'Seat 2:');
		await expect(seat2).toHaveAttribute('aria-label', /1 reminder/);
		await walkTo(page, 'Dusk');
		await endNight(page);
		if (ask) {
			const reset = page.getByRole('alertdialog', { name: 'Reset Reminders' });
			// One row: the Safe, by Seat 2, its switch on.
			await expect(reset.getByRole('listitem')).toHaveCount(1);
			await expect(reset.getByRole('listitem')).toContainText('Seat 2');
			await expect(reset.getByTestId('board-reminder')).toHaveAttribute(
				'aria-label',
				'Safe reminder'
			);
			const remove = reset.getByRole('checkbox', { includeHidden: true });
			await expect(remove).toBeChecked();
			// Still on the board while the Storyteller decides.
			await expect(seat2).toHaveAttribute('aria-label', /1 reminder/);
			if (mode === 'Ask, kept') {
				await reset.locator('[data-scope="switch"][data-part="control"]').tap();
				await expect(remove).not.toBeChecked();
			}
			await reset.getByRole('button', { name: 'Confirm' }).tap();
			await expect(reset).toBeHidden();
		}
		const day = page.getByTestId('pane-day');
		await expect(day).toBeVisible();
		await closePane(page);
		// Seat 2 holds the Safe until dawn takes it off, back to the bank.
		const removed = mode === 'Automatically remove' || mode === 'Ask at dawn to remove';
		await expect(seat2).toHaveAttribute('aria-label', removed ? /character$/ : /1 reminder/);
	});
}

test(
	'a # token set to count up goes up at the new day, after asking (plan M53)',
	{ tag: '@rule-check' },
	async ({ page }) => {
		// Trevor (2026-11-04): "certain tokens stack on each other, they are relational. We should
		// look into how we can make these automatically tick up, or offer that as an option."
		await startGame(page);
		const sheet = await openSeat(page, 1);
		await sheet.getByRole('button', { name: 'Choose' }).first().tap();
		await page
			.getByRole('dialog', { name: 'Character for Seat 1' })
			.getByRole('button', { name: 'Deputy', exact: true })
			.tap();
		await closeSheet(page);
		const bank = page.getByRole('list', { name: 'Reminder bank' });
		await tapToSeat(page, bank.getByRole('button', { name: 'Number token' }), 2);
		const onBoard = (name: string) =>
			page.locator(`.chip-slot > [data-testid="board-reminder"][aria-label="${name}"]`);
		await onBoard('Number 1').tap();
		await heldAction(page, 'Edit token');
		const countsUp = page.getByRole('combobox', { name: 'Counts up', exact: true });
		await countsUp.tap();
		await page.getByRole('option', { name: 'Each day', exact: true }).tap();
		await page.keyboard.press('Escape');
		await expect(countsUp).toBeHidden();
		// Settings › Move counting reminders, off by default like Remove reminders that run out.
		await boardSettings(page, 'Last Orders');
		const settings = page.getByRole('dialog', { name: 'Settings' });
		await settings.getByRole('combobox', { name: 'Move counting reminders' }).tap();
		await page.getByRole('option', { name: 'Ask', exact: true }).tap();
		await settings.getByRole('button', { name: 'Close' }).tap();
		await expect(settings).toBeHidden();
		await walkTo(page, 'Dusk');
		await endNight(page);
		// Ask: the token as it will be, by its seat.
		const ask = page.getByRole('alertdialog', { name: 'Move counting reminders' });
		await expect(ask.getByRole('listitem')).toHaveCount(1);
		await expect(ask.getByRole('listitem')).toContainText('Seat 2');
		await expect(ask.getByTestId('board-reminder')).toHaveAttribute('aria-label', 'Number 2');
		await ask.getByRole('button', { name: 'Confirm', exact: true }).tap();
		await expect(ask).toBeHidden();
		// Then the day opens, as after Reset Reminders.
		const day = page.getByTestId('pane-day');
		await expect(day).toBeVisible();
		await closePane(page);
		if (await paneIsSheet(page)) await expect(day).toBeHidden();
		await expect(onBoard('Number 2')).toHaveCount(1);
	}
);

test(
	"the Beast's step says when the Jailer's choice stops it waking",
	{ tag: '@rule-check' },
	async ({ page }) => {
		// A chosen Beast doesn't wake tonight
		// (Trevor's Rattlesnake flowchart, 2026-10-24).
		await startGame(page, 'Bad Blood');
		for (const [seat, name] of [
			[1, 'Rattlesnake'],
			[2, 'Jailer']
		] as const) {
			const sheet = await openSeat(page, seat);
			await sheet.getByRole('button', { name: 'Choose' }).first().tap();
			await page
				.getByRole('dialog', { name: `Character for Seat ${seat}` })
				.getByRole('button', { name, exact: true })
				.tap();
			await closeSheet(page);
		}
		await walkTo(page, 'Dusk');
		await endNight(page);
		const day = page.getByTestId('pane-day');
		await expect(day).toBeVisible();
		await closePane(page);
		if (await paneIsSheet(page)) await expect(day).toBeHidden();

		// Steps open at their count: their text has glossary words with their own popovers.
		await walkTo(page, 'Jailer');
		await openWalkStep(page);
		const exorcist = nightStep(page, 'Jailer');
		await placeFromStep(page, exorcist, 1);
		await expect(exorcist).toContainText(/\bSeat 1\b/);
		await closeStep(page, exorcist);

		await walkTo(page, 'Rattlesnake');
		await openWalkStep(page);
		const pukka = nightStep(page, 'Rattlesnake');
		await expect(pukka.getByTestId('night-alerts')).toContainText(
			/Seat 1: chosen by\s*Jailer\s*, doesn't\s+wake\s+tonight/
		);
	}
);

// The evil players sit in one line with
// the Wagon Master inside it; its step warns when they don't. Its Henchmen are all in play
// here (eight players: the usual one plus one), so the step has none left to make (M22).
test(
	"the Wagon Master's step warns when the evil players don't sit in one line",
	{ tag: '@rule-check' },
	async ({ page }) => {
		await startGame(page);
		for (const [seat, name] of [
			[1, 'Wagon Master'],
			[2, 'Apothecary'],
			[5, 'Peeping Tom']
		] as const) {
			const sheet = await openSeat(page, seat);
			await sheet.getByRole('button', { name: 'Choose' }).first().tap();
			const picker = page.getByRole('dialog', { name: `Character for Seat ${seat}` });
			if (seat === 1) await picker.getByText('Include characters not on the script').tap();
			await picker.getByRole('button', { name, exact: true }).tap();
			await closeSheet(page);
		}
		await walkTo(page, 'Wagon Master');
		await openWalkStep(page);
		const step = nightStep(page, 'Wagon Master');
		await expect(step.getByTestId('night-alerts')).toContainText(
			/Seat 1: the evil players don't sit in one line with\s*Wagon Master\s*inside it/
		);
	}
);

test(
	"the Beast's step says when the Mayor's Daughter stops its kill tonight",
	{ tag: '@rule-check' },
	async ({ page }) => {
		// After her day-one execution, the Beast
		// doesn't kill tonight, so the Sheriff's protection isn't listed either.
		await startGame(page);
		for (const [seat, name] of [
			[1, 'Outlaw'],
			[2, "Mayor's Daughter"],
			[3, 'Sheriff']
		] as const) {
			const sheet = await openSeat(page, seat);
			await sheet.getByRole('button', { name: 'Choose' }).first().tap();
			const picker = page.getByRole('dialog', { name: `Character for Seat ${seat}` });
			if (name === "Mayor's Daughter")
				await picker.getByText('Include characters not on the script').tap();
			await picker.getByRole('button', { name, exact: true }).tap();
			await closeSheet(page);
		}
		await walkTo(page, 'Dusk');
		await endNight(page);
		const day = page.getByTestId('pane-day');
		await expect(day).toBeVisible();
		await closePane(page);
		if (await paneIsSheet(page)) await expect(day).toBeHidden();

		await putReminder(page, "Doesn't Kill", 1);

		await walkTo(page, 'Outlaw');
		await openWalkStep(page);
		const alerts = nightStep(page, 'Outlaw').getByTestId('night-alerts');
		await expect(alerts).toContainText(/Seat 1:\s*Mayor's Daughter\s*, doesn't\s+kill\s+tonight/);
		await expect(alerts).not.toContainText(/Sheriff/);
	}
);

test(
	'the Stage Manager shows "This character selected you", then "You are bluffing as" the character',
	{ tag: '@rule-check' },
	async ({ page }) => {
		// The target learns the Stage Manager chose
		// them and which character to be mad about (Trevor, 2026-11-01: the two cards together).
		await startGame(page, 'Loose Talk');
		const sheet = await openSeat(page, 1);
		await sheet.getByRole('button', { name: 'Choose' }).first().tap();
		await page
			.getByRole('dialog', { name: 'Character for Seat 1' })
			.getByRole('button', { name: 'Stage Manager', exact: true })
			.tap();
		await closeSheet(page);

		await walkTo(page, 'Stage Manager');
		await openWalkStep(page);
		const step = nightStep(page, 'Stage Manager');
		// One eye on the line naming "This character selected you", showing it and then "You are
		// mad as" (Trevor, 2026-11-09: "The mad as is not showing up as an eyeball under
		// cerenovus"; 2026-12-17: of two eyes, "one of them is unnecessary").
		const lines = step.getByTestId('night-lines');
		await expect(lines.getByRole('button', { name: /^Show to player/ })).toHaveCount(1);
		await expect(step.getByTestId('step-info-tokens')).toHaveCount(0);
		await lines
			.getByRole('button', { name: 'Show to player: You are bluffing as', exact: true })
			.tap();
		// The Storyteller picks the madness character; both cards then show together.
		const confirm = page.getByRole('button', { name: 'Confirm' });
		await expect(confirm).toBeDisabled();
		await page.getByRole('searchbox', { name: 'Search characters' }).fill('Surveyor');
		await page.getByRole('button', { name: /^Surveyor/ }).tap();
		await confirm.tap();
		const shown = page.locator('[data-testid="show-to-player"][open]');
		await expect(shown).toHaveAccessibleName('This character selected you: Stage Manager');
		await expect(shown).toContainText('You are bluffing as');
		await expect(shown.getByRole('img', { name: /Surveyor token/ })).toBeVisible();
	}
);

// Trevor (2026-11-01): "You are" is filled with the character the player now is. The Snake
// Charmer who chose the Beast learns they are the Beast; the old Beast learns they are the
// Rattlesnake Handler.
test(
	'the Rattlesnake Handler step fills "You are" with the Beast, then with the Rattlesnake Handler',
	{ tag: '@rule-check' },
	async ({ page }) => {
		await startGame(page, 'Loose Talk');
		for (const [seat, name] of [
			[1, 'Rattlesnake Handler'],
			[2, 'Bone Rancher']
		] as const) {
			const sheet = await openSeat(page, seat);
			await sheet.getByRole('button', { name: 'Choose' }).first().tap();
			await page
				.getByRole('dialog', { name: `Character for Seat ${seat}` })
				.getByRole('button', { name, exact: true })
				.tap();
			await closeSheet(page);
		}
		await walkTo(page, 'Rattlesnake Handler');
		await openWalkStep(page);
		const step = nightStep(page, 'Rattlesnake Handler');
		// Each "You are" line has its own card, in the text's order (Trevor, 2026-11-06).
		const eyes = step.getByTestId('night-lines').getByRole('button', { name: /^Show to player/ });
		await expect(eyes).toHaveCount(2);
		await expect(eyes.nth(0)).toHaveAccessibleName('Show to player: You are (Bone Rancher)');
		await expect(eyes.nth(1)).toHaveAccessibleName('Show to player: You are (Rattlesnake Handler)');
		await expect(step.getByTestId('night-lines').locator('[data-marked-row]')).toHaveCount(0);
		await eyes.nth(1).tap();
		const shown = page.locator('[data-testid="show-to-player"][open]');
		await expect(shown).toHaveAccessibleName('You are: Rattlesnake Handler');
		await expect(shown.getByRole('img', { name: /Rattlesnake Handler token/ })).toBeVisible();
		// Back at the step, the line whose card was shown is marked done.
		await shown.getByRole('button', { name: 'Close' }).tap();
		const marked = step.getByTestId('night-lines').locator('[data-marked-row]');
		await expect(marked).toHaveCount(1);
		await expect(marked).toContainText('a thumbs-up');
	}
);

// Trevor (2026-11-01): "App does not show the token". The twins learn each other: the Evil
// Twin sees the good twin's character, and the good twin the Rival
//.
test('the Rival step shows each twin the other', { tag: '@rule-check' }, async ({ page }) => {
	await startGame(page, 'Loose Talk');
	for (const [seat, name] of [
		[1, 'Rival'],
		[2, 'Surveyor']
	] as const) {
		const sheet = await openSeat(page, seat);
		await sheet.getByRole('button', { name: 'Choose' }).first().tap();
		await page
			.getByRole('dialog', { name: `Character for Seat ${seat}` })
			.getByRole('button', { name, exact: true })
			.tap();
		await closeSheet(page);
	}
	await putReminder(page, 'Twin', 2);
	const step = await openStep(page, 'Rival');
	const rows = step.getByTestId('learned-roles').getByRole('listitem');
	await expect(rows.first()).toContainText('Surveyor');
	await expect(rows.first()).toContainText('Seat 2');
	const shownTo = step.getByTestId('night-shown-to');
	await expect(shownTo).toContainText(/Seat 2\s*is shown\s*This character is in play\s*Rival/);
	await shownTo.getByRole('button', { name: 'Show to player' }).tap();
	const shown = page.locator('[data-testid="show-to-player"][open]');
	await expect(shown.getByRole('img', { name: /Rival token/ })).toBeVisible();
});

test(
	"the Hypnotist's card shows the chosen player's character and one of the other alignment",
	{ tag: '@rule-check' },
	async ({ page }) => {
		// one good and one evil character, one of
		// which is the chosen player's (Trevor, 2026-10-24: filled in; 2026-10-27: the good one on
		// top, whichever is true).
		await startGame(page, 'Loose Talk');
		for (const [seat, name] of [
			[1, 'Hypnotist'],
			[2, 'Surveyor']
		] as const) {
			const sheet = await openSeat(page, seat);
			await sheet.getByRole('button', { name: 'Choose' }).first().tap();
			await page
				.getByRole('dialog', { name: `Character for Seat ${seat}` })
				.getByRole('button', { name, exact: true })
				.tap();
			await closeSheet(page);
		}

		await walkTo(page, 'Hypnotist');
		await openWalkStep(page);
		const step = nightStep(page, 'Hypnotist');
		// On the step's first line, as every card the step offers (Trevor, 2026-11-09).
		await step
			.getByTestId('night-lines')
			.getByRole('button', { name: 'Show to player: This player is', exact: true })
			.tap();
		// Which player the Hypnotist chose, then the picker with their character already picked.
		await page
			.getByRole('dialog', { name: 'Hypnotist chose' })
			.getByRole('button', { name: /Surveyor Seat 2/ })
			.tap();
		await expect(page.getByRole('checkbox', { name: 'Evil only' })).toBeChecked();
		await page.getByRole('searchbox', { name: 'Search characters' }).fill('Plague Rider');
		await page.getByRole('button', { name: /^Plague Rider/ }).tap();
		await page.getByRole('button', { name: 'Confirm' }).tap();
		await expect(
			page.getByRole('dialog', {
				name: 'This player is: Surveyor: Plague Rider',
				exact: true
			})
		).toBeVisible();
	}
);

test(
	"the Hypnotist's Valid Information shows a good and an evil token, never one alone",
	{ tag: '@rule-check' },
	async ({ page }) => {
		// "If the chosen player’s character is a Citizen or Outcast, show their character
		// token and any Henchman or Beast token to the Hypnotist."
		await startGame(page, 'Loose Talk');
		for (const [seat, name] of [
			[1, 'Hypnotist'],
			[2, 'Surveyor']
		] as const) {
			const sheet = await openSeat(page, seat);
			await sheet.getByRole('button', { name: 'Choose' }).first().tap();
			await page
				.getByRole('dialog', { name: `Character for Seat ${seat}` })
				.getByRole('button', { name, exact: true })
				.tap();
			await closeSheet(page);
		}
		await walkTo(page, 'Hypnotist');
		await openWalkStep(page);
		const step = nightStep(page, 'Hypnotist');
		// The Surveyor's row: the picker opens with the Surveyor in place and the evil token to
		// pick, instead of showing the Surveyor alone.
		await step
			.getByTestId('night-suggested')
			.getByRole('listitem')
			.filter({ hasText: /Seat 2/ })
			.last()
			.getByRole('button', { name: 'Show to player' })
			.tap();
		await expect(page.getByRole('checkbox', { name: 'Evil only' })).toBeChecked();
		await page.getByRole('searchbox', { name: 'Search characters' }).fill('Plague Rider');
		await page.getByRole('button', { name: /^Plague Rider/ }).tap();
		await page.getByRole('button', { name: 'Confirm' }).tap();
		await expect(
			page.getByRole('dialog', {
				name: 'This player is: Surveyor: Plague Rider',
				exact: true
			})
		).toBeVisible();
	}
);

test('Share in the toolbar shows the room code, QR and join link, never the game', async ({
	page
}) => {
	await startGame(page);
	const url = page.url();
	// Share sits in the toolbar, never hidden in the menu, and opens over the board.
	await page.getByRole('button', { name: 'Share', exact: true }).tap();
	const share = page.getByRole('dialog', { name: 'Share' });
	await expect(share.getByTestId('share-code')).toHaveText(/^\d{3} \d{3}$/);
	await expect(share.getByRole('img', { name: 'QR code to join the room' })).toBeVisible();
	const code = (await share.getByTestId('share-code').textContent())!.replace(/\D/g, '');
	// The link is the room's one (Trevor, 2026-10-26): Join game with its code. Grim view has
	// no link or tab of its own: it is given per person on Players (2026-11-16).
	await expect(share.getByTestId('share-url')).toHaveValue(new RegExp(`/join/${code}#pick$`));
	await expect(share.getByRole('tab', { name: 'Binder' })).toHaveCount(0);
	expect(page.url()).toBe(url);
	await share.getByRole('button', { name: 'Close', exact: true }).tap();
	await expect(share).toBeHidden();
	await expect(seatLabelled(page, 'Seat 1:')).toBeVisible();
});

// Trevor (2026-10-22): the join code on the board, to read without opening Share.
test('the join code shows with the script name, a Board setting, read only', async ({ page }) => {
	await startGame(page);
	const corner = page.getByTestId('board-room-code');
	await expect(corner).toContainText('Room code');
	// Script comes before Share in the toolbar (Trevor, 2026-10-23).
	const toolbar = page.getByRole('button', { name: /^(Script|Share)$/ });
	await expect(toolbar).toHaveCount(2);
	await expect(toolbar.first()).toHaveAccessibleName('Script');
	await page.getByRole('button', { name: 'Share', exact: true }).tap();
	const share = page.getByRole('dialog', { name: 'Share' });
	const code = share.getByTestId('share-code');
	await expect(code).toHaveText(/^\d{3} \d{3}$/);
	const shown = (await code.textContent())!;
	await share.getByRole('button', { name: 'Close', exact: true }).tap();
	const codeLine = `Room code ${shown}`;
	await expect(corner).toHaveText(codeLine);
	// Only read: Share is the toolbar's button, not the corner (Trevor, 2026-10-24).
	await expect(page.getByRole('button', { name: /Room code/ })).toHaveCount(0);

	// The board's corner lines are in the pane's Theme, beside the board (Trevor, 2026-11-18).
	let settings = await openBoardTheme(page, 'Board');
	await settings.getByText('Room code', { exact: true }).tap();
	await closePane(page);
	await expect(corner).toHaveCount(0);

	// Not Share's to choose (Trevor, 2026-10-27: "remove setting from share menu").
	await page.getByRole('button', { name: 'Share', exact: true }).tap();
	await expect(share.getByRole('checkbox', { name: 'Room code', exact: true })).toHaveCount(0);
	await share.getByRole('button', { name: 'Close', exact: true }).tap();
	settings = await openBoardTheme(page, 'Board');
	await settings.getByText('Room code', { exact: true }).tap();
	await closePane(page);
	await expect(corner).toHaveText(codeLine);
});

// Trevor (2026-10-23): the Storyteller's name with the author's, in the game's info.
test("the board's info names the Storyteller, when named", async ({ page }) => {
	await startGame(page);
	const corner = page.getByTestId('script-title');
	await expect(corner).toContainText('by Wildheart');
	await expect(page.getByTestId('board-storyteller')).toHaveCount(0);
	await nameStoryteller(page, 'Sam');
	await expect(page.getByTestId('board-storyteller')).toHaveText('Storyteller: Sam');
});

// Trevor, 2026-12-29: "we shouldn't blur the background, since we should allow storytellers to
// see the final setup before they do so, otherwise it is a blind confirmation".
test('End night asks over a clear board', async ({ page }) => {
	await startGame(page);
	const sheet = await openSeat(page, 1);
	await sheet.getByRole('button', { name: 'Choose' }).first().tap();
	await page
		.getByRole('dialog', { name: 'Character for Seat 1' })
		.getByRole('button', { name: 'Piano Player', exact: true })
		.tap();
	await closeSheet(page);
	await tapStartGame(page, bankNight(page, 'Start game'));
	await leaveChecklist(page);
	await bankNight(page, 'End night').tap();
	const ask = page.getByRole('alertdialog', { name: 'End the night?' });
	await expect(ask).toBeVisible();
	const behind = page.locator('[data-scope="dialog"][data-part="backdrop"][data-board-in-view]');
	const look = await behind.evaluate((el) => {
		const { backdropFilter, backgroundColor } = getComputedStyle(el);
		return [backdropFilter, backgroundColor];
	});
	expect(look).toEqual(['none', 'rgba(0, 0, 0, 0)']);
	// It asks from the foot of the screen, off the middle of the board.
	const board = (await page.locator('.board').first().boundingBox())!;
	expect((await ask.boundingBox())!.y).toBeGreaterThan(board.y + board.height / 2);
	await ask.getByRole('button', { name: 'Cancel' }).tap();
	await expect(ask).toBeHidden();
});

// Trevor (2026-10-23): "when grim is not main screen, we should blur out for game integrity".
test('the board is blurred behind every sheet and dialog over it', async ({ page }) => {
	await startGame(page);
	const blur = (scope: 'dialog' | 'drawer') =>
		page
			.locator(`[data-scope="${scope}"][data-part="backdrop"]`)
			.last()
			.evaluate((el) => getComputedStyle(el).backdropFilter);
	await openSeat(page, 1);
	expect(await blur('drawer')).toMatch(/^blur\(/);
	await closeSheet(page);
	await page.getByRole('button', { name: 'Share', exact: true }).tap();
	expect(await blur('dialog')).toMatch(/^blur\(/);
	await page
		.getByRole('dialog', { name: 'Share' })
		.getByRole('button', { name: 'Close', exact: true })
		.tap();
	// Away from the board, a dialog only dims what is behind it: the page is no longer marked.
	await page.goto('/library');
	await expect(page.locator('html[data-board-shown]')).toHaveCount(0);
});

// Trevor (2026-10-23): starting the night opens the walk-through strip under the board; the
// seats close up to make room, but the tokens keep their size.
test('tokens keep their size when the night walk-through opens', async ({ page }) => {
	await startGame(page);
	const sheet = await openSeat(page, 1);
	await sheet.getByRole('button', { name: 'Choose' }).first().tap();
	await page
		.getByRole('dialog', { name: 'Character for Seat 1' })
		.getByRole('button', { name: 'Apothecary', exact: true })
		.tap();
	await closeSheet(page);
	const token = page.getByTestId('seat').first();
	const before = (await token.boundingBox())!.width;
	// The script's logo behind the seats keeps its size too (Trevor, 2026-10-23).
	const logo = page.locator('.board-logo');
	await expect(logo).toBeVisible();
	const logoBefore = (await logo.boundingBox())!;
	await tapStartGame(page, bankNight(page, 'Start game'));
	await expect(walkThrough(page)).toBeVisible();
	await expect
		.poll(async () => Math.abs((await token.boundingBox())!.width - before))
		.toBeLessThan(1);
	// Polled like the token: the board's new height reaches the logo a frame after the strip.
	await expect
		.poll(async () => {
			const after = (await logo.boundingBox())!;
			return Math.max(
				Math.abs(after.width - logoBefore.width),
				Math.abs(after.height - logoBefore.height)
			);
		})
		.toBeLessThan(1);
});

// Trevor (2026-10-23): full screen on the board, for those who don't know how; in the app's
// menu since the board's ⋯ menu went into its pane (Trevor, 2026-11-18).
test('the board can go full screen from the app menu, and back', async ({ page }) => {
	await startGame(page);
	const toolbar = page.getByRole('toolbar', { name: 'Binder' });
	await expect(toolbar.getByRole('button', { name: 'Full screen' })).toHaveCount(0);
	// The drawer closes as an item runs, so each look opens the menu again.
	const drawer = page.getByRole('dialog', { name: APP_NAME });
	const item = async () =>
		((await drawer.isVisible()) ? drawer : await theMenu(page)).getByRole('button', {
			name: 'Full Screen',
			exact: true
		});
	const full = await item();
	await expect(full).toHaveAttribute('aria-pressed', 'false');
	await full.tap();
	await expect.poll(() => page.evaluate(() => !!document.fullscreenElement)).toBe(true);
	// The switch says it is on; leaving full screen is the browser's own as well. The screen
	// changing size may close the drawer, so each look opens it again until it shows.
	const pressed = (value: string) =>
		expect(async () => {
			await expect(await item()).toHaveAttribute('aria-pressed', value, { timeout: 1000 });
		}).toPass();
	await pressed('true');
	await page.evaluate(() => document.exitFullscreen());
	await expect.poll(() => page.evaluate(() => !!document.fullscreenElement)).toBe(false);
	await pressed('false');
});

test("a Stranger's alignment can wait for the night order", async ({ page }) => {
	await startGame(page);
	// A Stranger joins as a new seat: Add seat, then choose them for it.
	await addSeat(page, 'Place between Seat 8 and Seat 1');
	await openSeat(page, 9);
	await page
		.locator('[data-scope="drawer"][data-part="content"]')
		.getByRole('button', { name: 'Choose' })
		.first()
		.tap();
	await page
		.getByRole('dialog', { name: 'Character for Seat 9' })
		.getByRole('button', { name: 'Vote Snatcher, Recommended', exact: true })
		.tap();
	await page
		.getByRole('dialog', { name: 'Alignment' })
		.getByRole('button', { name: 'Decide later' })
		.tap();
	await expect(seatLabelled(page, 'Seat 9: no name, Vote Snatcher')).toHaveAttribute(
		'aria-label',
		/alignment not set/
	);
	await closeSheet(page);

	// The night starts by asking for it, after Dusk (core withTravellerAlignmentStep).
	await tapStartGame(page, bankNight(page, 'Start game'));
	const strip = walkThrough(page);
	await leaveChecklist(page);
	await expect(strip.locator('[data-walk-name]')).toHaveText('Dusk');
	await strip.getByRole('button', { name: 'Next step' }).tap();
	await expect(strip.locator('[data-walk-name]')).toHaveText('Stranger alignment');
	await openWalkStep(page);
	const step = nightStep(page, 'Stranger alignment');
	await step.getByRole('button', { name: 'Evil' }).tap();
	await page.keyboard.press('Escape');
	await expect(
		page.getByRole('button', { name: /^Seat 9: no name, Vote Snatcher/ })
	).toHaveAccessibleName(/evil/);
});

test(
	'the cause of death offers only characters that could have killed the player',
	{ tag: '@rule-check' },
	async ({ page }) => {
		// The Gunfighter only kills the Beast.
		await startGame(page);
		for (const [number, name] of [
			[1, 'Gunfighter'],
			[2, 'Piano Player'],
			[3, 'Outlaw']
		] as const) {
			const sheet = await openSeat(page, number);
			await sheet.getByRole('button', { name: 'Choose' }).first().tap();
			await page
				.getByRole('dialog', { name: `Character for Seat ${number}` })
				.getByRole('button', { name, exact: true })
				.tap();
			await closeSheet(page);
		}
		let sheet = await openSeat(page, 2);
		await sheet.getByRole('combobox', { name: 'Status: Alive' }).tap();
		let cause = page.getByRole('listbox');
		await expect(cause.getByRole('option', { name: 'Executed' })).toBeVisible();
		await expect(cause.getByRole('option', { name: 'Gunfighter' })).toBeHidden();
		// A death always has a cause: there is no "None", and closing the list leaves them alive.
		await expect(cause.getByRole('option', { name: 'None' })).toHaveCount(0);
		await page.keyboard.press('Escape');
		await expect(cause).toBeHidden();
		await expect(sheet.getByRole('combobox', { name: 'Status: Alive' })).toBeVisible();
		await closeSheet(page);

		sheet = await openSeat(page, 3);
		await sheet.getByRole('combobox', { name: 'Status: Alive' }).tap();
		cause = page.getByRole('listbox');
		await cause.getByRole('option', { name: 'Gunfighter' }).tap();
		await keepPlaying(page);
		await expect(sheet.getByRole('combobox', { name: 'Status: Dead: Gunfighter' })).toBeVisible();
		await closeSheet(page);

		// Dead (Trevor, 2026-10-16): the token dimmed with a badge, which carries the ghost vote.
		// Tapping the badge on the board spends it and gives it back, without opening the seat
		// (Trevor, 2026-10-19). A solid ghost while the vote is there; once used, a grey outline
		// ghost, or struck through when Settings says so (Trevor, 2026-10-19).
		const imp = seatLabelled(page, 'Seat 3:');
		const skull = imp.getByTestId('dead-mark');
		await expect(skull).toBeVisible();
		await expect(skull).toHaveAttribute('data-vote', 'unused');
		await expect(skull.locator('[data-icon="ph:ghost-fill"]')).toBeAttached();
		await skull.tap();
		await expect(skull).toHaveAttribute('data-vote', 'used');
		await expect(skull.locator('[data-icon="ph:ghost"]')).toBeAttached();
		await expect(skull).toHaveAttribute('data-used-look', 'hollow');
		await expect(imp).toHaveAttribute('aria-label', /dead, ghost vote used/);
		await expect(page.getByRole('dialog')).toHaveCount(0);
		const settings = await openBoardTheme(page, 'Board');
		await settings.getByText('Strike through used ghost votes', { exact: true }).tap();
		await expect(skull).toHaveAttribute('data-used-look', 'struck');
		await closePane(page);
		await expect(page.getByRole('dialog')).toHaveCount(0);
		await skull.tap();
		await expect(skull).toHaveAttribute('data-vote', 'unused');
		await expect(seatLabelled(page, 'Seat 2:').getByTestId('dead-mark')).toHaveCount(0);
	}
);

test('the bank fades at an end with more tokens past it, and its captions stay inside the row', async ({
	page
}) => {
	// Trevor (2026-10-19): a cue that more reminders lie to the left or right, and the
	// "Reminders" caption must not show until its line has scrolled clear of the Run night button.
	await startGame(page);
	for (const [number, name] of [
		[1, 'Barkeep'],
		[2, 'Bookkeeper'],
		[3, 'Private Eye'],
		[4, 'Card Reader']
	] as const) {
		const sheet = await openSeat(page, number);
		await sheet.getByRole('button', { name: 'Choose' }).first().tap();
		await page
			.getByRole('dialog', { name: `Character for Seat ${number}` })
			.getByRole('button', { name, exact: true })
			.tap();
		await closeSheet(page);
	}
	const tray = page.getByRole('list', { name: 'Reminder bank' });
	await expect(tray.getByRole('button', { name: 'Red Herring reminder' })).toBeAttached();
	// Seven setup reminders run past the end: that end fades, the start does not.
	await expect(tray).toHaveAttribute('data-more-end', 'true');
	await expect(tray).not.toHaveAttribute('data-more-start');
	const other = page.getByTestId('bank-reminders');
	const inside = async () => {
		const row = (await tray.boundingBox())!;
		if ((await other.count()) === 0) return true;
		const box = (await other.boundingBox())!;
		return box.x + box.width <= row.x + row.width + 1;
	};
	expect(await inside()).toBe(true);

	// Scrolled to the far end: the start fades instead, and the caption sits inside the row.
	await tray.evaluate((el) => el.scrollTo({ left: el.scrollWidth }));
	await expect(tray).toHaveAttribute('data-more-start', 'true');
	await expect(tray).not.toHaveAttribute('data-more-end');
	expect(await inside()).toBe(true);
	// Its stretch at the row's start: the caption shows, inside the row. (At the far end a
	// phone's row may give its place to the ∞'s caption, which it never overlaps.)
	await tray.evaluate((el) => {
		const line = el.querySelector<HTMLElement>('li.divider')!;
		el.scrollTo({ left: line.offsetLeft - (el as HTMLElement).offsetLeft });
	});
	await expect(other).toHaveText('Reminders');
	expect(await inside()).toBe(true);
});

// Trevor (2026-10-22, screenshot): with setup reminders and reminders in the bank, the ∞ sat
// over the Reminders stretch instead of over its own token.
test('the ∞ caption sits over the generic token, wherever the stretches before it end', async ({
	page
}) => {
	await startGame(page);
	for (const [number, name] of [
		[1, 'Barkeep'],
		[2, 'Bookkeeper'],
		[3, 'Deputy'],
		[4, 'Card Reader'],
		[5, 'Outlaw']
	] as const) {
		const sheet = await openSeat(page, number);
		await sheet.getByRole('button', { name: 'Choose' }).first().tap();
		await page
			.getByRole('dialog', { name: `Character for Seat ${number}` })
			.getByRole('button', { name, exact: true })
			.tap();
		await closeSheet(page);
	}
	const tray = page.getByRole('list', { name: 'Reminder bank' });
	const caption = page.getByTestId('bank-generic');
	const cell = tray.getByRole('button', { name: 'Generic reminder' });
	await expect
		.poll(async () => {
			const token = (await cell.boundingBox())!;
			// Off the row's end (a phone), the caption waits until it is scrolled into view.
			if ((await caption.count()) === 0) {
				const row = (await tray.boundingBox())!;
				return token.x > row.x + row.width / 2;
			}
			const mark = (await caption.boundingBox())!;
			// From the stretch's line, as the other captions are, so over the token's start.
			return mark.x < token.x + token.width / 2 && mark.x + mark.width > token.x - token.width / 2;
		})
		.toBe(true);
});

// Trevor (2026-10-27): the ∞ caption's pill was taller than Setup's and Reminders'; every
// caption pill is now the ∞ one's height.
test('every reminder bank caption pill is the same height', async ({ page }) => {
	await startGame(page);
	const sheet = await openSeat(page, 1);
	await sheet.getByRole('button', { name: 'Choose' }).first().tap();
	await page
		.getByRole('dialog', { name: 'Character for Seat 1' })
		.getByRole('button', { name: 'Barkeep', exact: true })
		.tap();
	await closeSheet(page);
	const tray = page.getByRole('list', { name: 'Reminder bank' });
	await tray.evaluate((el) => el.scrollTo({ left: el.scrollWidth }));
	const generic = page.getByTestId('bank-generic');
	await expect(generic).toBeVisible();
	const height = (await generic.boundingBox())!.height;
	for (const caption of await page.locator('.caption[data-group]').all()) {
		expect(Math.abs((await caption.boundingBox())!.height - height)).toBeLessThan(0.5);
	}
});

test('a dead player whose ability has ended moves their reminders to the end of the bank', async ({
	page
}) => {
	// Trevor (2026-10-19): after Reminders and the ∞ cell, a Dead players stretch. A dead
	// Hexer curses no one; the Heartbreaker's
	// drunkenness starts with their death,
	// so theirs stays with the living.
	await startGame(page, 'Loose Talk');
	for (const [number, name] of [
		[1, 'Hexer'],
		[2, 'Matchmaker'],
		[3, 'Heartbreaker']
	] as const) {
		const sheet = await openSeat(page, number);
		await sheet.getByRole('button', { name: 'Choose' }).first().tap();
		await page
			.getByRole('dialog', { name: `Character for Seat ${number}` })
			.getByRole('button', { name, exact: true })
			.tap();
		await closeSheet(page);
	}
	for (const number of [1, 3]) {
		const sheet = await openSeat(page, number);
		await sheet.getByRole('combobox', { name: 'Status: Alive' }).tap();
		await page.getByRole('listbox').getByRole('option', { name: 'Executed' }).tap();
		if (number === 3) {
			// The Heartbreaker's death asks whom to make drunk.
			const choose = page
				.getByRole('dialog')
				.filter({ has: page.getByRole('heading', { name: /^Put\b.*\bDrunk\b.*\bon$/ }) });
			await choose.getByRole('button', { name: /Seat 2$/ }).tap();
			await expect(choose).toBeHidden();
		}
		await closeSheet(page);
	}
	const bank = page.getByRole('list', { name: 'Reminder bank' });
	const last = bank.locator('li.divider').last();
	const after = (name: string) =>
		last.evaluate(
			(line, name) =>
				[...line.parentElement!.children]
					.slice([...line.parentElement!.children].indexOf(line) + 1)
					.some((li) => li.querySelector(`[aria-label="${name}"]`)),
			name
		);
	expect(await after('Cursed reminder')).toBe(true);
	expect(await after('No Ability reminder')).toBe(false);
	expect(await after('Drunk reminder')).toBe(false);
	await bank.evaluate((el) => el.scrollTo({ left: el.scrollWidth }));
	const deadCaption = page.getByTestId('bank-dead');
	await expect(deadCaption).toHaveText('Dead players');
	// Over its own one token: past its line, inside the row, clear of the ∞ caption (Trevor,
	// 2026-10-19: it ran into Start game and over the ∞).
	const caption = (await deadCaption.boundingBox())!;
	const line = (await last.boundingBox())!;
	const row = (await bank.boundingBox())!;
	expect(caption.x).toBeGreaterThanOrEqual(line.x);
	expect(caption.x + caption.width).toBeLessThanOrEqual(row.x + row.width + 1);
	const generic = page.getByTestId('bank-generic');
	if (await generic.count()) {
		const mark = (await generic.boundingBox())!;
		expect(mark.x + mark.width).toBeLessThanOrEqual(caption.x + 1);
	}
});

test('the reminder bank holds setup reminders, placed by hand, then every reminder left', async ({
	page
}) => {
	await startGame(page);
	for (const [number, name] of [
		[1, 'Barkeep'],
		[2, 'Piano Player']
	] as const) {
		const sheet = await openSeat(page, number);
		await sheet.getByRole('button', { name: 'Choose' }).first().tap();
		await page
			.getByRole('dialog', { name: `Character for Seat ${number}` })
			.getByRole('button', { name, exact: true })
			.tap();
		await closeSheet(page);
	}
	// While setup reminders are waiting, the bank under the board shows them.
	const tray = page.getByRole('list', { name: 'Reminder bank' });
	await expect(tray.getByRole('button', { name: 'Citizen reminder' })).toBeVisible();
	await expect(seatLabelled(page, 'Seat 2: no name, Piano Player')).toHaveAttribute(
		'aria-label',
		'Seat 2: no name, Piano Player'
	);

	// Tap: held, with the seats it fits marked; its ⋯ > About says why it is needed
	//. Then a tap on a seat places it.
	await tray.getByRole('button', { name: 'Citizen reminder' }).tap();
	await expect(boardSeat(page, 2)).not.toHaveAttribute('data-misfit');
	await inHand(page).getByRole('button', { name: 'About this reminder' }).tap();
	const details = page.getByRole('dialog', { name: 'Citizen' });
	await expect(details.getByTestId('setup-reason')).toBeVisible();
	await details.getByRole('button', { name: 'Close' }).tap();
	await boardSeat(page, 2).tap();
	await expect(seatLabelled(page, 'Seat 2: no name, Piano Player, 1 reminder')).toBeAttached();
	await expect(tray.getByRole('button', { name: 'Citizen reminder' })).toBeHidden();
	await expect(inHand(page)).toBeHidden();

	// Drag: any seat will do.
	const wrong = tray.getByRole('button', { name: 'Wrong reminder' });
	const from = (await wrong.boundingBox())!;
	const to = (await page.getByRole('button', { name: /^Seat 4:/ }).boundingBox())!;
	await page.mouse.move(from.x + from.width / 2, from.y + from.height / 2);
	await page.mouse.down();
	await page.mouse.move(to.x + to.width / 2, to.y + to.height / 2, { steps: 8 });
	await page.mouse.up();
	await expect(seatLabelled(page, 'Seat 4: no name, no character, 1 reminder')).toBeAttached();
	// Every setup reminder placed: the bank now holds every reminder left.
	await expect(page.getByRole('list', { name: 'Reminder bank' })).toBeVisible();

	// Dragged back onto the bank, it waits there again, once confirmed: it normally stays put.
	const placed = page.getByRole('button', { name: 'Wrong reminder' }).first();
	const back = (await placed.boundingBox())!;
	// Onto the bank's first token: its middle can be "+ New token", which makes an ∞ copy.
	const trayBox = (await tray.getByRole('listitem').first().boundingBox())!;
	await page.mouse.move(back.x + back.width / 2, back.y + back.height / 2);
	await page.mouse.down();
	await page.mouse.move(trayBox.x + trayBox.width / 2, trayBox.y + trayBox.height / 2, {
		steps: 8
	});
	await page.mouse.up();
	const back2 = page.getByRole('alertdialog', { name: 'Confirm change?' });
	await expect(back2).toContainText(/Now\s*On Seat 4\s*Becomes\s*Back in the reminder bank/);
	await back2.getByRole('button', { name: 'Confirm', exact: true }).tap();
	await expect(seatLabelled(page, 'Seat 4: no name, no character')).toHaveAttribute(
		'aria-label',
		'Seat 4: no name, no character'
	);
	await expect(tray.getByRole('button', { name: 'Wrong reminder' })).toBeVisible();

	// Every reminder still off the board after the setup ones (Trevor, 2026-10-18: no switch).
	const bank = page.getByRole('list', { name: 'Reminder bank' });
	await expect(bank.getByRole('button', { name: 'Wrong reminder' })).toHaveCount(1);
	await expect(bank.getByRole('button', { name: 'Citizen reminder' })).toHaveCount(0);
	// The setup reminder still to place comes first, left of a line, then the Reminders, then
	// the generic ∞ in its own cell (Trevor, 2026-10-19).
	await expect(bank.locator('li.divider')).toHaveCount(2);
	await expect(bank.locator('li:has(+ li.divider)').first()).toContainText('Wrong');
	await expect(
		bank.locator('li.divider + li').last().getByRole('button', { name: 'Generic reminder' })
	).toBeAttached();
	await expect(page.getByTestId('bank-setup')).toHaveText('Setup');
	await expect(page.getByTestId('bank-reminders')).toHaveText('Reminders');

	// From the seat sheet, its own dialog; back to the bank by a tap on the bank once held.
	const sheet = await openSeat(page, 2);
	await sheet.getByRole('button', { name: 'Actions for Citizen' }).tap();
	const actions = page.getByRole('dialog', { name: 'Citizen' });
	await expect(actions.locator('.ring-row')).toContainText('Barkeep');
	await expect(actions).not.toContainText(/From\s*Barkeep/);
	// In the seat sheet a reminder is just its token, tapped for these actions, delete among
	// them (Trevor, 2026-10-19): no tick box, no owner, no ⋯.
	await expect(actions.getByRole('button', { name: 'Remove reminder' })).toBeVisible();
	const row = sheet.locator('ul.token-row > li').first();
	await expect(row.locator('button')).toHaveCount(1);
	await expect(row.getByTestId('reminder-origin')).toHaveCount(0);
	await expect(actions.getByRole('button', { name: 'Return to reminder bank' })).toHaveCount(0);
	await actions.getByRole('button', { name: 'Close' }).tap();
	await closeSheet(page);
	await page
		.locator('.chip-slot[data-seat="2"]')
		.getByRole('button', { name: 'Citizen reminder' })
		.tap();
	await expect(inHand(page)).toBeVisible();
	// Clear of "+ New token", which takes a copy instead.
	await page.getByRole('list', { name: 'Reminder bank' }).tap({ position: { x: 8, y: 8 } });
	await page
		.getByRole('alertdialog', { name: 'Confirm change?' })
		.getByRole('button', { name: 'Confirm', exact: true })
		.tap();
	await expect(seatLabelled(page, 'Seat 2: no name, Piano Player')).toHaveAttribute(
		'aria-label',
		'Seat 2: no name, Piano Player'
	);
});

test("a seat's character can be searched by name or ability", async ({ page }) => {
	await startGame(page);
	const sheet = await openSeat(page, 1);
	await sheet.getByRole('button', { name: 'Choose' }).first().tap();
	const picker = page.getByRole('dialog', { name: 'Character for Seat 1' });
	await picker.getByRole('searchbox', { name: 'Search characters' }).fill('poison');
	// The Apothecary by its ability; the Barkeep is filtered out.
	await expect(picker.getByRole('button', { name: 'Apothecary', exact: true })).toBeVisible();
	await expect(picker.getByRole('button', { name: 'Barkeep', exact: true })).toBeHidden();
	await picker.getByRole('button', { name: 'Apothecary', exact: true }).tap();
	await expect(sheet).toContainText(/Henchman · Evil · Seat 1[\s\S]*Apothecary/);
});

test('players rotate one seat, or swap places when one is dropped on another', async ({ page }) => {
	await startGame(page);
	const sheet = await openSeat(page, 1);
	await nameSeat(sheet, 'Ana');
	await closeSheet(page);

	// Rotating is part of arranging: one tap, one place, no confirm.
	await menu(page, 'Seating');
	const toolbar = seatingTools(page);
	await toolbar.getByRole('button', { name: 'Rotate players clockwise' }).tap();
	await expect(seatLabelled(page, 'Seat 2: Ana')).toBeAttached();
	// Every name moves with its player, a seat number too (Trevor, 2026-10-22).
	await expect(seatLabelled(page, 'Seat 3: Seat 2')).toBeAttached();
	await toolbar.getByRole('button', { name: 'Rotate players anticlockwise' }).tap();
	await expect(seatLabelled(page, 'Seat 1: Ana')).toBeAttached();

	// Arranging: dropping a seat onto another seat swaps the two players (the Seating Hostess).
	const centre = async (n: number) => {
		const box = (await page
			.getByRole('button', { name: new RegExp(`^Seat ${n}:`) })
			.boundingBox())!;
		return { x: box.x + box.width / 2, y: box.y + box.height / 2 };
	};
	const from = await centre(1);
	const to = await centre(4);
	await page.mouse.move(from.x, from.y);
	await page.mouse.down();
	await page.mouse.move((from.x + to.x) / 2, (from.y + to.y) / 2, { steps: 4 });
	await page.mouse.move(to.x, to.y, { steps: 4 });
	await page.mouse.up();
	await expect(seatLabelled(page, 'Seat 4: Ana')).toBeAttached();
	// Only the two swap: seat 4's player takes seat 1, and seats 2 and 3 stay put.
	await expect(seatLabelled(page, 'Seat 1: Seat 4')).toBeAttached();
	await expect(seatLabelled(page, 'Seat 2: Seat 2')).toBeAttached();
	await leaveSeating(page);

	await menu(page, 'History');
	const history = page.getByTestId('history');
	await expect(history).toContainText('Swapped Ana and Seat 4');
	await expect(history).toContainText('Rotated the seats clockwise');
	await page.keyboard.press('Escape');
	await openSeat(page, 4);
	await expect(page.getByRole('heading', { name: 'Ana' })).toBeVisible();
});

test("every button in the pane's Session has an edge, and End game is red with the buttons' text", async ({
	page
}) => {
	// Trevor, 2026-10-22: End game's red text was hard to read, and buttons matched the
	// surface behind them. Edges reach 3:1 (WCAG 1.4.11); the label keeps the buttons' colour.
	await startGame(page);
	const grimoireMenu = await openPane(page, 'Session');
	const end = grimoireMenu.getByRole('button', { name: 'End game' });
	const other = grimoireMenu.getByRole('button', { name: 'Add rule', exact: true });
	await expect(end).toBeVisible();
	const look = (button: Locator) =>
		button.evaluate((el) => {
			const rgb = (css: string) => (css.match(/[\d.]+/g) ?? []).slice(0, 3).map(Number);
			const lum = (css: string) => {
				const [r, g, b] = rgb(css).map((v) => {
					const c = v / 255;
					return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
				});
				return 0.2126 * r + 0.7152 * g + 0.0722 * b;
			};
			const ratio = (a: string, b: string) => {
				const [hi, lo] = [lum(a), lum(b)].sort((x, y) => y - x);
				return (hi + 0.05) / (lo + 0.05);
			};
			const style = getComputedStyle(el);
			// The page behind the button, drawn behind the pane's views (ui/layout/book.css).
			const surface = getComputedStyle(el.closest('.subject-pane')!, '::after').backgroundColor;
			// The line round it, past the light along a raised button's top.
			const line = style.boxShadow.match(/rgba?\([^)]*\)(?= 0px 0px 0px 1px)/)?.[0];
			const edge = line ?? style.backgroundColor;
			return {
				fill: style.backgroundColor,
				text: style.color,
				edge: ratio(edge, surface),
				label: ratio(
					style.color,
					style.backgroundColor === 'rgba(0, 0, 0, 0)' ? surface : style.backgroundColor
				)
			};
		});
	const ended = await look(end);
	const board = await look(other);
	const [r, g, b] = (ended.fill.match(/\d+/g) ?? []).map(Number);
	expect(r).toBeGreaterThan(g * 2);
	expect(r).toBeGreaterThan(b * 2);
	expect(ended.text).toBe(board.text);
	expect(ended.label).toBeGreaterThanOrEqual(4.5);
	for (const button of [ended, board]) expect(button.edge).toBeGreaterThanOrEqual(3);
	await end.scrollIntoViewIfNeeded();
	await grimoireMenu.screenshot({ path: `test-results/more-menu-${test.info().project.name}.png` });
	await end.tap();
	await page
		.getByRole('alertdialog', { name: 'End game?' })
		.screenshot({ path: `test-results/end-game-${test.info().project.name}.png` });
});

test('the game toolbar opens the app menu; leaving the game asks first and keeps it', async ({
	page
}) => {
	await startGame(page);
	const board = page.url();
	// No Exit game beside End game: leaving is through the app's menu (Trevor, 2026-10-16).
	const session = await openPane(page, 'Session');
	await expect(session.getByRole('button', { name: 'Exit game' })).toHaveCount(0);
	await expect(session.getByRole('button', { name: 'End game' })).toBeVisible();
	await closePane(page);

	// Settings open over the board, so the game is never left.
	await page.getByRole('button', { name: /^(Open menu|Menu)$/ }).tap();
	const drawer = page.getByRole('dialog', { name: APP_NAME });
	await drawer.getByRole('button', { name: 'Settings' }).tap();
	const settings = page.getByRole('dialog', { name: 'Settings' });
	await expect(settings).toBeVisible();
	await settings.getByRole('button', { name: 'Close' }).first().tap();
	await expect(page).toHaveURL(board);

	await goTo(page, 'Workshop', 'Search');
	const leave = page.getByRole('alertdialog', { name: 'Leave the game?' });
	await expect(leave).toContainText('First Round');
	await leave.getByRole('button', { name: 'Cancel' }).tap();
	await expect(page).toHaveURL(board);

	await goTo(page, 'Play', 'Join Game');
	await leave.getByRole('button', { name: 'Confirm', exact: true }).tap();
	await expect(page).toHaveURL(/\/join-game$/);
	await expect(page.getByRole('link', { name: /First Round.*8 seats/ }).first()).toBeVisible();
});

test('copies of a reminder are in the bank one by one, or stacked with a count', async ({
	page
}) => {
	await startGame(page, 'Bad Blood');
	const sheet = await openSeat(page, 1);
	await sheet.getByRole('button', { name: 'Choose' }).tap();
	await page
		.getByRole('dialog', { name: 'Character for Seat 1' })
		.getByRole('button', { name: 'Two-Gun Devil', exact: true })
		.tap();
	await closeSheet(page);
	// TPI's data gives the Two-Gun Devil two "Dead" tokens: each is its own token in the bank.
	const bin = await openBin(page);
	const dead = bin.getByRole('button', { name: 'Dead reminder', exact: true });
	await expect(dead).toHaveCount(2);
	await closeBin(page);

	// With "Stack duplicate reminders" on, they show as one token with how many.
	const settings = await openBoardTheme(page, 'Board');
	await settings.getByText('Stack duplicate reminders', { exact: true }).tap();
	await expect(
		settings.getByRole('checkbox', { name: 'Stack duplicate reminders', includeHidden: true })
	).toBeChecked();
	await closePane(page);
	await openBin(page);
	await expect(dead).toHaveCount(1);
	await expect(bin.getByLabel('2 copies')).toBeVisible();
	await dragToSeat(page, dead, 2);
	// A Dead token on a living player marks them dead; not here.
	await undoDead(page, 2);
	await expect(seatLabelled(page, 'Seat 2: no name, no character, 1 reminder')).toBeAttached();
	// One left, so no count.
	await openBin(page);
	await expect(dead).toHaveCount(1);
	await expect(bin.getByLabel('2 copies')).toHaveCount(0);
});

test('dragging a token out of the pulled-up bank leaves the rest, back in its row', async ({
	page
}) => {
	// Trevor, 2026-11-02: dragging out of the open bin made every other token vanish; it goes
	// back to its closed state instead.
	await startGame(page);
	const sheet = await openSeat(page, 1);
	await sheet.getByRole('button', { name: 'Choose' }).tap();
	await page
		.getByRole('dialog', { name: 'Character for Seat 1' })
		.getByRole('button', { name: 'Apothecary', exact: true })
		.tap();
	await closeSheet(page);
	const row = page.getByRole('list', { name: 'Reminder bank' });
	const token = await binToken(page, 'Poisoned');
	const from = (await token.boundingBox())!;
	const to = (await boardSeat(page, 2).boundingBox())!;
	await page.mouse.move(from.x + from.width / 2, from.y + from.height / 2);
	await page.mouse.down();
	await page.mouse.move(to.x + to.width / 2, to.y + to.height / 2 + 20, { steps: 6 });
	// While dragged, the bank shows its row with the other tokens still in it.
	await expect(row).toBeVisible();
	await expect(row.getByRole('button', { name: 'Generic reminder', exact: true })).toBeVisible();
	await page.mouse.move(to.x + to.width / 2, to.y + to.height / 2, { steps: 4 });
	await page.mouse.up();
	await expect(boardSeat(page, 2)).toHaveAttribute('aria-label', /1 reminder/);
	// Let go, it stays closed: the row, every other token still there.
	await expect(page.getByTestId('reminder-bin')).toBeHidden();
	await expect(row).toBeVisible();
	await expect(row.getByRole('button', { name: 'Generic reminder', exact: true })).toBeVisible();
});

test('the board background can be an image from the device, kept after a reload', async ({
	page
}) => {
	await addBackgrounds(page);
	await startGame(page);
	// The official script's name and author, in one place only (Trevor, 2026-10-18).
	await expect(page.getByTestId('script-title')).toContainText('First Round');
	await expect(page.getByTestId('script-title')).toContainText('by Wildheart');
	await expect(page.locator('.watermark, .toolbar-title')).toHaveCount(0);

	// Background is set in the pane's Theme, the one way in (Trevor, 2026-10-18, 2026-11-18).
	await expect(page.getByRole('button', { name: 'Background', exact: true })).toHaveCount(0);
	let dialog = await openBoardTheme(page, 'Background');
	await expect(dialog.getByTestId('background-now')).toHaveText('Saloon wallpaper, from the game');
	await expect(dialog.getByRole('button', { name: 'No script background' })).toBeDisabled();
	// A 2×2 PNG, as if picked from the photo library.
	const png = Buffer.from(
		'iVBORw0KGgoAAAANSUhEUgAAAAIAAAACCAIAAAD91JpzAAAAEElEQVR4nGNoUFAAIgYIBQAWjgMBwmTFJwAAAABJRU5ErkJggg==',
		'base64'
	);
	await dialog
		.getByLabel('Background image file')
		.setInputFiles({ name: 'table.png', mimeType: 'image/png', buffer: png });
	// It stays open, so several can be tried (Trevor, 2026-10-17).
	await expect(dialog.getByTestId('background-now')).toHaveText('Your image, for this game');
	// Back to the Day, where the night's walk-through opens once the game starts.
	await openPane(page, 'Day');
	await closePane(page);
	const backdrop = page.getByTestId('board-background');
	await expect(backdrop).toHaveAttribute('style', /blob:/);
	await expect(page.getByTestId('vignette')).toBeAttached();
	// A change to the game keeps the same image: a new link for it flashed the board as it
	// loaded again, e.g. on a ghost vote (Trevor, 2026-10-23).
	const image = await backdrop.getAttribute('style');
	const node = await backdrop.elementHandle();
	const sheet = await openSeat(page, 1);
	await nameSeat(sheet, 'Ana');
	await sheet.getByRole('button', { name: 'Choose' }).first().tap();
	await page
		.getByRole('dialog', { name: 'Character for Ana' })
		.getByRole('button', { name: 'Apothecary', exact: true })
		.tap();
	await closeSheet(page);
	await expect(seatLabelled(page, 'Seat 1: Ana')).toBeAttached();
	// Starting the night too, as the seats close up for the walk-through (Trevor, 2026-10-23).
	const box = await backdrop.boundingBox();
	await tapStartGame(page, bankNight(page, 'Start game'));
	await expect(walkThrough(page)).toBeVisible();
	await expect(backdrop).toHaveAttribute('style', image!);
	expect(await backdrop.boundingBox()).toEqual(box);
	expect(await node!.evaluate((el) => el.isConnected)).toBe(true);

	await page.reload();
	await expect(page.getByTestId('board-background')).toHaveAttribute('style', /blob:/);
	dialog = await openBoardTheme(page, 'Background');
	await expect(dialog.getByTestId('background-now')).toHaveText('Your image, for this game');
	await expect(dialog).not.toContainText('never uploaded');
	// None is the first in the list (Trevor, 2026-10-18).
	const none = dialog
		.getByRole('group', { name: 'Background', exact: true })
		.getByRole('button')
		.first();
	await expect(none).toHaveAccessibleName('None');
	await none.tap();
	await expect(page.getByTestId('board-background')).toHaveCount(0);

	// One from the Library, over the whole screen.
	await dialog
		.getByRole('group', { name: 'Background', exact: true })
		.getByRole('button', { name: 'Green cloth', exact: true })
		.tap();
	await expect(page.getByTestId('board-background')).toHaveAttribute('data-layers', '1');
	// The whole screen, under the toolbar too (Trevor, 2026-10-18), but for the Game pane beside
	// or under the board, so it is centred on the board (Trevor, 2026-11-17), and a phone's bar
	// along the bottom (2026-12-17).
	const viewport = page.viewportSize()!;
	const pane = (await page.getByTestId('beside-pane').count())
		? await page.getByTestId('beside-pane').boundingBox()
		: null;
	const bar = (await paneBar(page).count()) ? await paneBar(page).boundingBox() : null;
	const under = !!pane && pane.y > 1;
	expect(await page.getByTestId('board-background').boundingBox()).toEqual({
		x: 0,
		y: 0,
		width: pane && !under ? pane.x : viewport.width,
		height: under ? pane.y : bar ? bar.y : viewport.height
	});
	// The board's looks, in Theme's Board band (Trevor, 2026-11-18).
	await expect(page.getByTestId('vignette')).toBeAttached();
	dialog = await openBoardTheme(page, 'Board');
	await dialog.getByText('Vignette', { exact: true }).tap();
	await expect(page.getByTestId('vignette')).toHaveCount(0);
	// Always shown, with no switch (Trevor, 2026-10-23).
	await expect(dialog.getByText('Script name', { exact: true })).toHaveCount(0);
	await expect(page.getByTestId('script-title')).toContainText('First Round');
	// One place only (Trevor, 2026-10-18): no choice of where.
	await expect(dialog.getByRole('combobox', { name: 'Script name', exact: true })).toHaveCount(0);
	// The player name badge size is an option (Trevor, 2026-10-17), live on the board. It is
	// set with the character token (Trevor, 2026-10-20).
	await expect(dialog.getByRole('slider', { name: 'Player name size' })).toHaveCount(0);
	dialog = await openBoardTheme(page, 'Character tokens');
	const nameSize = dialog.getByRole('slider', { name: 'Player name size' });
	await nameSize.fill('1.4');
	await expect(nameSize).toHaveAttribute('aria-valuetext', '140%');
	const nameWidth = () =>
		page
			.getByTestId('seat')
			.first()
			.evaluate(
				(el) =>
					el.querySelector('[data-testid="token-player-name"]')?.getBoundingClientRect().width ?? 0
			);
	const bigger = await nameWidth();
	await nameSize.fill('0.6');
	await expect.poll(nameWidth).toBeLessThan(bigger);
	await closePane(page);
	await page.reload();
	await expect(page.getByTestId('board-background')).toHaveAttribute('data-layers', '1');
	await expect(page.getByTestId('vignette')).toHaveCount(0);

	// ⋯ > Settings opens all of Settings over the board, at its root as from the navigation
	// (Trevor, 2026-10-27: "just open to all settings", "should just go to the root"): phones
	// see the section list, wide screens the list beside the first section.
	await menu(page, 'Settings');
	const settings = page.getByRole('dialog', { name: 'Settings' });
	await expect(settings.getByRole('navigation', { name: 'Settings sections' })).toBeVisible();
	// Board left Settings for the pane's Theme (Trevor, 2026-11-18).
	await expect(
		settings
			.getByRole('navigation', { name: 'Settings sections' })
			.getByRole('button', { name: 'Board', exact: true })
	).toHaveCount(0);
	await settings
		.getByRole('navigation', { name: 'Settings sections' })
		.getByRole('button', { name: 'Last Orders' })
		.tap();
	await expect(settings.getByRole('heading', { name: 'Last Orders', level: 2 })).toBeVisible();
	await page.keyboard.press('Escape');
	await expect(settings).toBeHidden();
	await expect(page.getByTestId('board-background')).toBeVisible();
});

test('info tokens open from the toolbar and show player cards at once', async ({ page }) => {
	await startGame(page);
	await openInfoTokens(page);
	// The Storyteller points at the players (Trevor, 2026-10-16), so nothing is asked first.
	await page.getByRole('button', { name: 'This is the Beast', exact: true }).tap();
	const shown = page.locator('[data-testid="show-to-player"][open]');
	await expect(shown.getByRole('heading')).toHaveText('This is the Beast');
	await shown.getByRole('button', { name: 'Close' }).tap();
	// No bluffs yet: "not in play" opens the bluffs sheet.
	await page.getByRole('button', { name: 'These characters are not in play', exact: true }).tap();
	await expect(page.getByTestId('bluff-set')).toHaveCount(1);
});

test("a night step's token goes on a seat tapped on the board, unusual seats faded", async ({
	page
}) => {
	// The Hired Hand chooses a player other than
	// themself as their Master (Trevor, 2026-10-27: only valid picks, greyed out, not removed;
	// 2026-11-06: picked on the board, not a list of players).
	await startGame(page);
	const sheet = await openSeat(page, 1);
	await sheet.getByRole('button', { name: 'Choose' }).first().tap();
	await page
		.getByRole('dialog', { name: 'Character for Seat 1' })
		.getByRole('button', { name: 'Hired Hand', exact: true })
		.tap();
	await closeSheet(page);

	const guide = await openStep(page, 'Hired Hand');
	await guide.getByRole('button', { name: 'Place' }).tap();
	if (await paneIsSheet(page)) await expect(guide).toBeHidden();
	await expect(page.getByRole('dialog', { name: 'Put Master on' })).toHaveCount(0);
	await expect(inHand(page)).toBeVisible();
	await expect(boardSeat(page, 1)).toHaveAttribute('data-misfit');
	await expect(boardSeat(page, 2)).not.toHaveAttribute('data-misfit');
	await page.screenshot({ path: `test-results/step-place-${test.info().project.name}.png` });
	// Still choosable: the Storyteller overrides. The step opens again with it placed.
	await boardSeat(page, 1).tap();
	await expect(guide).toBeVisible();
	await expect(guide).toContainText(/\bSeat 1\b/);
	// Moved the same way, from its seat to the one tapped.
	await placeFromStep(page, guide, 2, { button: 'Move' });
	await expect(guide).toContainText(/\bSeat 2\b/);
	// Put down without a seat (Escape), the step comes back as it was.
	await guide.getByRole('button', { name: 'Move' }).tap();
	await expect(inHand(page)).toBeVisible();
	await page.keyboard.press('Escape');
	await expect(guide).toBeVisible();
	await expect(guide).toContainText(/\bSeat 2\b/);
});

test("a step's reminder token sits beneath the line that names it", async ({ page }) => {
	// Trevor, 2026-11-08 (M75): "Why not place the reminder token we currently have beneath the
	// line it is about? Then text won't reflow and we still keep icon of reminder goken". The
	// line's words stay as they are; a token no line names stays under Reminders.
	await startGame(page);
	const sheet = await openSeat(page, 1);
	await sheet.getByRole('button', { name: 'Choose' }).first().tap();
	await page
		.getByRole('dialog', { name: 'Character for Seat 1' })
		.getByRole('button', { name: 'Apothecary', exact: true })
		.tap();
	await closeSheet(page);
	const guide = await openStep(page, 'Apothecary');
	const line = guide.locator('[data-testid="night-lines"] li', {
		has: page.getByTestId('line-reminders')
	});
	await expect(line).toHaveCount(1);
	await expect(line).toContainText('Poisoned');
	await expect(line.getByTestId('line-reminders')).toContainText('Not placed');
	await expect(line.getByRole('button', { name: 'Place' })).toBeVisible();
	await expect(guide.getByRole('heading', { name: 'Reminders', exact: true })).toHaveCount(0);
	await placeFromStep(page, guide, 2);
	await expect(line.getByTestId('line-reminders')).toContainText(/\bSeat 2\b/);
});

test("a step's Valid Information sits on its first line", async ({ page }) => {
	// Trevor, 2026-11-09: "Valid info for fortune teller for example.shoild be in step 1".
	await startGame(page);
	for (const [number, name] of [
		[1, 'Card Reader'],
		[2, 'Outlaw']
	] as const) {
		const sheet = await openSeat(page, number);
		await sheet.getByRole('button', { name: 'Choose' }).first().tap();
		await page
			.getByRole('dialog', { name: `Character for Seat ${number}` })
			.getByRole('button', { name, exact: true })
			.tap();
		await closeSheet(page);
	}
	const guide = await openStep(page, 'Card Reader');
	const first = guide.locator('[data-testid="night-lines"] li').first();
	await expect(first.getByTestId('night-yes-no')).toBeVisible();
	await expect(guide.getByTestId('night-yes-no')).toHaveCount(1);
});

// Trevor (2026-11-12, a phone screenshot): a placed reminder's delete button was cut off at the
// step's right edge, and the step's text listed its reminder tokens inline though the rows under
// it already show them ("No longer list reminder tokens in line in night order").
test("a placed reminder's row fits the step, and the text lists no reminder tokens", async ({
	page
}) => {
	await startGame(page);
	for (const [number, name] of [
		[1, 'Apothecary'],
		[2, 'Card Reader']
	] as const) {
		const sheet = await openSeat(page, number);
		await sheet.getByRole('button', { name: 'Choose' }).first().tap();
		await page
			.getByRole('dialog', { name: `Character for Seat ${number}` })
			.getByRole('button', { name, exact: true })
			.tap();
		await closeSheet(page);
	}
	const guide = await openStep(page, 'Apothecary');
	await expect(guide.getByTestId('night-lines')).toBeVisible();
	await expect(guide.getByTestId('night-lines').getByTestId('reminder-token')).toHaveCount(0);
	await placeFromStep(page, guide, 2);
	const remove = guide.getByRole('button', { name: 'Return Poisoned to the reminder bank' });
	await expect(remove).toBeEnabled();
	const box = (await remove.boundingBox())!;
	const lines = (await guide.getByTestId('night-lines').boundingBox())!;
	expect(box.x + box.width).toBeLessThanOrEqual(lines.x + lines.width + 1);
	expect(await guide.evaluate((el) => el.scrollWidth - el.clientWidth)).toBeLessThanOrEqual(1);
});

// Trevor (2026-11-17): the Card Reader step read "Nod if either is the Demon (or the )."
// A token the sentence names as a word is not a placed reminder: it stays in the text as its name.
test('a step keeps a reminder token its sentence names', async ({ page }) => {
	await startGame(page);
	const sheet = await openSeat(page, 1);
	await sheet.getByRole('button', { name: 'Choose' }).first().tap();
	await page
		.getByRole('dialog', { name: 'Character for Seat 1' })
		.getByRole('button', { name: 'Card Reader', exact: true })
		.tap();
	await closeSheet(page);
	const lines = (await openStep(page, 'Card Reader')).getByTestId('night-lines');
	await expect(lines).toContainText('or the Red Herring');
	await expect(lines.getByTestId('reminder-token')).toHaveCount(0);
});

// Trevor (2026-11-12): "Need to invoke separate wake ups ... if duplicate characters"; he
// picked one step per player, each showing that seat in its alignment (2026-11-13).
test(
	'a character in play twice wakes once for each player, each step showing its seat',
	{ tag: '@rule-check' },
	async ({ page }) => {
		await startGame(page);
		for (const [number, name] of [
			[1, 'Piano Player'],
			[2, 'Piano Player'],
			[3, 'Apothecary']
		] as const) {
			const sheet = await openSeat(page, number);
			await sheet.getByRole('button', { name: 'Choose' }).first().tap();
			await page
				.getByRole('dialog', { name: `Character for Seat ${number}` })
				.getByRole('button', { name, exact: true })
				.tap();
			if (number === 2) {
				await seatMenu(page, sheet, 'Change alignment');
				await page
					.getByRole('dialog', { name: 'Alignment' })
					.getByRole('button', { name: 'Confirm' })
					.tap();
			}
			await closeSheet(page);
		}
		const strip = await walkTo(page, 'Piano Player');
		// The step's band names who wakes (the pane's step text names neighbours too).
		const band = strip.locator('.band').first();
		await expect(band).toContainText('Seat 1');
		await expect(band).not.toContainText('Seat 2');
		await strip.getByRole('button', { name: 'Next step' }).tap();
		await expect(strip.locator('[data-walk-name]')).toHaveText('Piano Player');
		await expect(band).toContainText('Seat 2');
		await expect(band).not.toContainText('Seat 1');
		// Each step's band is its player's alignment: the evil Piano Player's is red.
		const guide = await openStep(page, 'Piano Player');
		await expect(guide.locator('.ring-row[data-team="evil"]').first()).toBeVisible();
	}
);

test('a night step is filled in with help, and the night can be walked through', async ({
	page
}) => {
	await startGame(page);
	for (const [number, name] of [
		[1, 'Apothecary'],
		[2, 'Piano Player']
	] as const) {
		const sheet = await openSeat(page, number);
		await sheet.getByRole('button', { name: 'Choose' }).first().tap();
		await page
			.getByRole('dialog', { name: `Character for Seat ${number}` })
			.getByRole('button', { name, exact: true })
			.tap();
		await closeSheet(page);
	}

	// Tap a step: the game's text, its reminder placed on a chosen seat, then its X closes it.
	const guide = await openStep(page, 'Apothecary');
	await expect(guide).toContainText('Seat 1');
	await expect(guide).toContainText('Not placed');
	await placeFromStep(page, guide, 2);
	await expect(guide).toContainText(/\bSeat 2\b/);
	// It can go back to the reminder bank from here (Trevor, 2026-10-17), then be placed again.
	await guide.getByRole('button', { name: 'Return Poisoned to the reminder bank' }).tap();
	await expect(guide).toContainText('Not placed');
	await expect(
		guide.getByRole('button', { name: 'Return Poisoned to the reminder bank' })
	).toBeDisabled();
	await placeFromStep(page, guide, 2);
	await expect(guide).toContainText(/\bSeat 2\b/);

	// Show to player (an eye) sits in the step's header, with no Done (Trevor, 2026-10-20), and
	// opens over the step, which stays open under it; Info tokens is the toolbar's (2026-11-16).
	await expect(guide.getByRole('button', { name: 'Done' })).toHaveCount(0);
	const head = guide.locator('header.head');
	await expect(head.getByRole('button', { name: 'Info tokens' })).toHaveCount(0);
	await expect(head.getByRole('button', { name: 'Show to player' })).toBeVisible();
	await head.getByRole('button', { name: 'Show to player' }).tap();
	const shown = page.locator('[data-testid="show-to-player"][open]');
	await shown.locator('.close button').tap();
	await expect(guide).toBeVisible();
	// On a phone the Game sheet covers the toolbar, so it closes first.
	const paneSheet = await paneIsSheet(page);
	if (paneSheet) await closePane(page);
	await openInfoTokens(page);
	const info = page.getByRole('dialog', { name: 'Info tokens' });
	await expect(info).toBeVisible();
	// Beside the board the step is still open under the sheet.
	if (!paneSheet)
		await expect(page.locator('[role="group"][aria-label="Night step"]')).toBeAttached();
	await page.getByRole('button', { name: 'This is the Beast', exact: true }).tap();
	await shown.locator('.close button').tap();
	await expect(info).toBeVisible();
	await page.keyboard.press('Escape');
	await expect(info).toBeHidden();
	if (!paneSheet) {
		await expect(guide).toBeVisible();
		await closeStep(page, guide);
	}
	await expect(seatLabelled(page, 'Seat 2: no name, Piano Player, 1 reminder')).toBeAttached();

	// Walk through: one step at a time under the board, with Previous and Next.
	const strip = walkThrough(page);
	await walkTo(page, 'Apothecary');
	const at = (await strip.getAttribute('data-step'))!;
	await strip.getByRole('button', { name: 'Next step' }).tap();
	await expect(strip).not.toHaveAttribute('data-step', at);
	const after = (await strip.getAttribute('data-step'))!;
	// A reload (or an app update) keeps the walk-through where it was (Trevor, 2026-10-16).
	await page.reload();
	await expect(strip).toHaveAttribute('data-step', after);
	await strip.getByRole('button', { name: 'Previous step' }).tap();
	await expect(strip).toHaveAttribute('data-step', at);
	// The step's reminder already on the board is ringed too (Trevor, 2026-10-18).
	for (let i = 0; i < 10 && !(await strip.textContent())?.includes('Apothecary'); i++)
		await strip.getByRole('button', { name: 'Next step' }).tap();
	await expect(
		page.locator('.chip-slot.now').getByRole('button', { name: 'Poisoned reminder' })
	).toBeVisible();
	// A phone's strip closes; beside the board the pane keeps the night (Trevor, 2026-12-22).
	if (await paneIsSheet(page)) {
		await strip.getByRole('button', { name: 'Stop the walk-through' }).tap();
		await expect(strip).toHaveCount(0);
		await expect(page.locator('.chip-slot.now')).toHaveCount(0);
	}

	// A step shows the game state that matters: the Piano Player is poisoned (core nightStepAlerts).
	// In its own Status section, above the Steps (Trevor, 2026-11-17).
	const empath = await openStep(page, 'Piano Player');
	// The board's Poisoned token, then the player (Trevor, 2026-11-17, "B Token only").
	await expect(empath.getByTestId('step-afflictions')).toContainText(
		/Poisoned\s*Piano Player\s*Seat 2/
	);
	await expect(empath.getByTestId('step-afflictions')).not.toContainText('by');
	await expect(empath.getByTestId('night-alerts')).toHaveCount(0);
	await closeStep(page, empath);

	// Next stops at the last step; End night goes on into the day, where its announcements are
	// (Trevor, 2026-10-18).
	const nextStep = strip.getByRole('button', { name: 'Next step' });
	for (let i = 0; i < 30 && !(await lastStep(strip)); i++) await nextStep.tap();
	expect(await lastStep(strip)).toBe(true);
	await endNight(page);
	await expect(page.getByTestId('pane-day')).toBeVisible();
	await expect(strip).toHaveCount(0);
});

test('moving a reminder that normally stays put asks first, saying why', async ({ page }) => {
	await startGame(page);
	// Tokens given out by hand, so any player may secretly be the Impostor.
	const other = await openSeat(page, 2);
	await other.getByRole('button', { name: 'Choose' }).tap();
	await page
		.getByRole('dialog', { name: 'Character for Seat 2' })
		.getByRole('button', { name: 'Card Counter', exact: true })
		.tap();
	await closeSheet(page);
	await putReminder(page, 'Is The Impostor', 1);
	await moveOnBoard(page, 'Is The Impostor', 1, 3);
	const confirm = page.getByRole('alertdialog', { name: 'Confirm change?' });
	// The round board token, then whose it is (Trevor, 2026-11-03).
	await expect(confirm.getByRole('img', { name: 'Is The Impostor reminder' })).toBeVisible();
	await expect(confirm).toContainText(/Impostor\s*'s reminder/);
	await expect(confirm).toContainText('Marks which player is the Impostor.');
	await expect(confirm).toContainText(
		/Now\s*On\s+(\S+\s+)?Seat 1\s*Becomes\s*On\s+(\S+\s+)?Seat 3/
	);
	await confirm.getByRole('button', { name: 'Cancel' }).tap();
	// With no token given, the big token is the Impostor and the reminder stays beside the seat.
	await expect(seatLabelled(page, 'Seat 1: no name, Impostor, 1 reminder')).toBeAttached();

	await moveOnBoard(page, 'Is The Impostor', 1, 3);
	await page
		.getByRole('alertdialog', { name: 'Confirm change?' })
		.getByRole('button', { name: 'Confirm', exact: true })
		.tap();
	await expect(seatLabelled(page, 'Seat 3: no name, Impostor, 1 reminder')).toBeAttached();
});

// A good Trainee gains a Citizen ability.
// One Gain ability for every player (Trevor, 2026-11-12): the Trainee keeps their own token.
test(
	'the Trainee gains a Citizen ability from Gain ability and keeps their token',
	{ tag: '@rule-check' },
	async ({ page }) => {
		await startGame(page);
		await addSeat(page, 'Place between Seat 8 and Seat 1');
		await openSeat(page, 9);
		const sheet = page.locator('[data-scope="drawer"][data-part="content"]');
		await sheet.getByRole('button', { name: 'Choose' }).first().tap();
		const picker = page.getByRole('dialog', { name: 'Character for Seat 9' });
		await picker.getByText('Include characters not on the script').tap();
		await picker.getByRole('button', { name: 'Trainee', exact: true }).tap();
		await page
			.getByRole('dialog', { name: 'Alignment' })
			.getByRole('button', { name: 'Good' })
			.tap();
		await seatMenu(page, sheet, 'Gain ability…');
		const dialog = page.getByRole('dialog', { name: 'Gain ability' });
		await dialog.getByRole('button', { name: 'Trainee ability' }).tap();
		const gains = page.getByRole('dialog', { name: 'Ability Seat 9 gains' });
		// Good, so only Citizens are offered.
		await expect(gains.getByRole('button', { name: 'Apothecary', exact: true })).toHaveCount(0);
		await gains.getByRole('button', { name: 'Deputy', exact: true }).tap();
		await expect(dialog.getByTestId('gained-abilities')).toContainText(/Deputy[\s\S]*From the/);
		await expect(dialog.getByTestId('gained-abilities')).toContainText('Trainee');
		await page.keyboard.press('Escape');
		await expect(sheet).toContainText(/Stranger · Good · Seat 9[\s\S]*Trainee/);
	}
);

// The Assayer has a Henchman ability and is still
// a good Citizen. One Gain ability (Trevor, 2026-11-12): their token, and Is The Assayer, stay.
test(
	'the Assayer gains a Henchman ability from Gain ability and stays the Assayer',
	{ tag: '@rule-check' },
	async ({ page }) => {
		await startGame(page);
		const sheet = await openSeat(page, 1);
		await sheet.getByRole('button', { name: 'Choose' }).first().tap();
		const picker = page.getByRole('dialog', { name: 'Character for Seat 1' });
		await picker.getByText('Include characters not on the script').tap();
		await picker.getByRole('button', { name: 'Assayer', exact: true }).tap();
		await seatMenu(page, sheet, 'Gain ability…');
		const dialog = page.getByRole('dialog', { name: 'Gain ability' });
		await dialog.getByRole('button', { name: 'Assayer ability' }).tap();
		const gains = page.getByRole('dialog', { name: 'Ability Seat 1 gains' });
		// Only Henchmen are offered.
		await expect(gains.getByRole('button', { name: 'Deputy', exact: true })).toHaveCount(0);
		await gains.getByRole('button', { name: 'Apothecary', exact: true }).tap();
		await expect(dialog.getByTestId('gained-abilities')).toContainText(/Apothecary[\s\S]*From the/);
		// Choosing again replaces it: the Assayer has one Henchman ability.
		await dialog.getByRole('button', { name: 'Assayer ability' }).tap();
		await gains.getByRole('button', { name: 'Peeping Tom', exact: true }).tap();
		await expect(dialog.getByTestId('gained-abilities')).toContainText('Peeping Tom');
		await expect(dialog.getByTestId('gained-abilities')).not.toContainText('Apothecary');
		await page.keyboard.press('Escape');
		// Still the good Citizen Assayer.
		await expect(sheet).toContainText(/Citizen · Good · Seat 1[\s\S]*Assayer/);
	}
);

// The Storyteller decides the ability, and
// may make it work like another character's for its night timing.
test('the Storyteller writes the Stranger to Myself’s ability and picks what it works like', async ({
	page
}) => {
	await startGame(page);
	const sheet = await openSeat(page, 1);
	await sheet.getByRole('button', { name: 'Choose' }).first().tap();
	const picker = page.getByRole('dialog', { name: 'Character for Seat 1' });
	await picker.getByText('Include characters not on the script').tap();
	await picker.getByRole('button', { name: 'Stranger to Myself', exact: true }).tap();
	await seatMenu(page, sheet, 'Held ability…');
	await page
		.getByRole('dialog', { name: 'Ability Seat 1 holds' })
		.getByRole('button', { name: 'Piano Player', exact: true })
		.tap();
	await closeSheet(page);
	await expect(page.getByTestId('seat').first().getByTestId('held-ability')).toHaveAttribute(
		'title',
		'Holds the Piano Player ability'
	);

	await paneDay(page);
	const day = page.getByTestId('pane-day');
	const value = day.getByTestId('prep-value');
	await expect(value).toHaveText('(ABILITY)');
	await value.tap();
	const words = page.getByRole('dialog', { name: 'Ability' });
	await words.getByRole('textbox', { name: 'Ability' }).fill('learns a number each night');
	await words.getByRole('button', { name: 'Save' }).tap();
	await expect(words).toBeHidden();
	await expect(value).toHaveText('(learns a number each night)');
});

// The Beast has a not-in-play good character's
// ability; its token goes by the Beast's.
test(
	"the Gunsmith gives the Beast a not-in-play good character's ability",
	{ tag: '@rule-check' },
	async ({ page }) => {
		test.slow();
		await startGame(page);
		const pickFor = async (number: number, name: string) => {
			const sheet = await openSeat(page, number);
			await sheet.getByRole('button', { name: 'Choose' }).first().tap();
			const picker = page.getByRole('dialog', { name: `Character for Seat ${number}` });
			if (name === 'Gunsmith') await picker.getByText('Include characters not on the script').tap();
			await picker.getByRole('button', { name, exact: true }).tap();
			return sheet;
		};
		await pickFor(1, 'Gunsmith');
		await closeSheet(page);
		await pickFor(3, 'Deputy');
		await closeSheet(page);
		const demon = await pickFor(2, 'Outlaw');
		await seatMenu(page, demon, 'Held ability…');
		const holds = page.getByRole('dialog', { name: 'Ability Seat 2 holds' });
		// Only good characters not in play: the Deputy is in play, and no Henchman is offered.
		await expect(holds.getByRole('button', { name: 'Deputy', exact: true })).toHaveCount(0);
		await expect(holds.getByRole('button', { name: 'Apothecary', exact: true })).toHaveCount(0);
		await holds.getByRole('button', { name: 'Card Counter', exact: true }).tap();
		await closeSheet(page);
		// The Card Counter's token sits by the Beast's on the board.
		const mark = page.getByTestId('seat').nth(1).getByTestId('held-ability');
		await expect(mark).toHaveAttribute('title', 'Holds the Card Counter ability');
		// It shares a pill with the notes mark, bottom right (Trevor, 2026-10-30); the pen still
		// opens the player's notes.
		const demonSeat = page.getByTestId('seat').nth(1);
		await expect(demonSeat.getByTestId('note-mark')).toHaveCount(0);
		const again = await openSeat(page, 2);
		await again.getByRole('button', { name: 'Seat actions' }).tap();
		await page.getByRole('dialog', { name: 'Seat 2' }).getByRole('button', { name: 'Notes' }).tap();
		// Notes opens, a new note there that player's (Trevor, 2026-11-19).
		const notes = storytellerPane(page).getByTestId('game-notes');
		await addNote(page, notes, { title: 'Claim' });
		await expect(noteRows(notes).first()).toContainText('Seat 2');
		await closePane(page);
		await closeSheet(page);
		const pill = demonSeat.getByTestId('held-pill');
		await expect(pill.getByTestId('held-ability')).toBeVisible();
		await expect(pill.getByTestId('note-mark')).toBeVisible();
		await pill.getByTestId('note-mark').tap();
		await expect(notes).toBeVisible();
		// Its mark opens Notes, as the lone pen mark does.
		await closePane(page);
		// A dead Gunsmith takes it away.
		const boffin = await openSeat(page, 1);
		await boffin.getByRole('combobox', { name: 'Status: Alive' }).tap();
		await page.getByRole('listbox').getByRole('option', { name: 'Executed' }).tap();
		await closeSheet(page);
		await expect(mark).toHaveAttribute('title', 'Holds the Card Counter ability (not now)');
		// Vanilla (Trevor, 2026-10-30): the Card Counter's token beside the Beast, as the wiki runs it; the
		// pen goes back to its own mark.
		const settings = await openBoardTheme(page, 'Board');
		await settings.getByText('Vanilla held abilities', { exact: true }).tap();
		await closePane(page);
		await expect(pill).toHaveCount(0);
		await expect(demonSeat.getByTestId('note-mark')).toBeVisible();
		const token = page.locator('[data-testid="held-token"][data-seat="2"]');
		await expect(token).toHaveAttribute('title', 'Holds the Card Counter ability (not now)');
		await token.tap();
		await expect(
			page
				.locator('[data-scope="drawer"][data-part="content"]')
				.getByRole('button', { name: 'Edit player name' })
		).toBeVisible();
	}
);

// Big token shows (Trevor, 2026-11-03: "allow storytellers to choose which way"): by default the
// big token is who a player really is, with what they believe as a small token marked ? in the
// seat's pill; "What they believe" swaps the two, marked = (small token Option A, 2026-10-31);
// "Reminders only" keeps the "Is The Impostor" reminder beside the seat, as the wiki runs it.
test('Big token shows who a player really is, or what they believe, or the reminder', async ({
	page
}) => {
	await startGame(page);
	const sheet = await openSeat(page, 1);
	await sheet.getByRole('button', { name: 'Choose' }).first().tap();
	await page
		.getByRole('dialog', { name: 'Character for Seat 1' })
		.getByRole('button', { name: 'Card Counter', exact: true })
		.tap();
	await closeSheet(page);
	await putReminder(page, 'Is The Impostor', 1);
	const reminder = page.locator('.chip-slot[data-seat="1"]').getByRole('button', {
		name: 'Is The Impostor reminder'
	});
	const seat = page.getByTestId('seat').first();
	// Who they really are, by default: the Impostor, believing they are the Card Counter.
	await expect(reminder).toHaveCount(0);
	const believes = seat.getByTestId('held-pill').getByTestId('believed-character');
	await expect(believes).toHaveAttribute('title', 'Believes they are the Card Counter');
	await expect(believes).toContainText('?');
	await expect(
		seatLabelled(page, 'Seat 1: no name, Impostor, believes they are the Card Counter, 1 reminder')
	).toBeAttached();

	const pick = async (look: string) => {
		const settings = await openBoardTheme(page, 'Board');
		await settings.getByRole('combobox', { name: 'Big token shows' }).tap();
		await page.getByRole('option', { name: look, exact: true }).tap();
		await closePane(page);
	};
	await pick('What they believe');
	await expect(believes).toHaveCount(0);
	const truly = seat.getByTestId('held-pill').getByTestId('true-character');
	await expect(truly).toHaveAttribute('title', 'Is really the Impostor');
	await expect(truly).toContainText('=');
	await expect(
		seatLabelled(page, 'Seat 1: no name, Card Counter, is really the Impostor, 1 reminder')
	).toBeAttached();
	// Tapping it says it in words (Trevor, 2026-11-03), and picks the reminder up from there, as
	// tapping the reminder beside the seat does.
	await truly.tap();
	const words = page.getByRole('dialog', { name: 'Seat 1' });
	await expect(words.getByTestId('seat-marks')).toContainText('Is really this character');
	await words.getByRole('button', { name: 'Hold reminder' }).tap();
	await expect(inHand(page)).toBeVisible();
	await boardSeat(page, 3).tap();
	await page
		.getByRole('alertdialog', { name: 'Confirm change?' })
		.getByRole('button', { name: 'Confirm', exact: true })
		.tap();
	await expect(seat.getByTestId('true-character')).toHaveCount(0);
	await expect(page.getByTestId('seat').nth(2).getByTestId('true-character')).toBeVisible();

	await pick('Reminders only');
	await expect(page.getByTestId('seat').nth(2).getByTestId('true-character')).toHaveCount(0);
	await expect(
		page
			.locator('.chip-slot[data-seat="3"]')
			.getByRole('button', { name: 'Is The Impostor reminder' })
	).toBeVisible();
});

// The Mountain Man has every other Outcast ability on
// the script, with nothing to pick; after death only one that works even if dead.
test(
	'the Mountain Man holds every other Outcast ability on the script',
	{ tag: '@rule-check' },
	async ({ page }) => {
		await startGame(page);
		const sheet = await openSeat(page, 1);
		await sheet.getByRole('button', { name: 'Choose' }).first().tap();
		const picker = page.getByRole('dialog', { name: 'Character for Seat 1' });
		await picker.getByText('Include characters not on the script').tap();
		await picker.getByRole('button', { name: 'Mountain Man', exact: true }).tap();
		await closeSheet(page);
		// First Round's Outcasts, in the seat's pill (Grimbinder).
		const held = page.getByTestId('seat').nth(0).getByTestId('held-ability');
		await expect(held).toHaveCount(4);
		for (const name of ['Hired Hand', 'Impostor', 'Loner', 'Folk Hero'])
			await expect(held.and(page.locator(`[title="Holds the ${name} ability"]`))).toHaveCount(1);
		// Dead, it keeps only the Loner's, which works even if dead.
		const again = await openSeat(page, 1);
		await again.getByRole('combobox', { name: 'Status: Alive' }).tap();
		await page.getByRole('listbox').getByRole('option', { name: 'Executed' }).tap();
		await closeSheet(page);
		const seat = page.getByTestId('seat').nth(0);
		await expect(seat.locator('[title="Holds the Loner ability"]')).toHaveCount(1);
		await expect(seat.locator('[title="Holds the Hired Hand ability (not now)"]')).toHaveCount(1);
	}
);

// The chosen player is drunk for 3 nights and 3
// days; its step moves the token on each other night, Drunk 1 to 2 to 3, then off (M12).
test(
	"the Distiller's step moves its Drunk token on each night",
	{ tag: '@rule-check' },
	async ({ page }) => {
		test.slow();
		await startGame(page);
		for (const [number, name] of [
			[1, 'Distiller'],
			[2, 'Outlaw']
		] as const) {
			const sheet = await openSeat(page, number);
			await sheet.getByRole('button', { name: 'Choose' }).first().tap();
			const picker = page.getByRole('dialog', { name: `Character for Seat ${number}` });
			if (number === 1) await picker.getByText('Include characters not on the script').tap();
			await picker.getByRole('button', { name, exact: true }).tap();
			await closeSheet(page);
		}
		// The first night, the Distiller names the Outlaw.
		const first = await walkTo(page, 'Dusk');
		await first.getByRole('button', { name: 'Next step' }).tap();
		await putReminder(page, 'Drunk 1', 2);
		await endNight(page);
		await closePane(page);
		const step = await openStep(page, 'Distiller');
		const rows = step.getByTestId('countdown');
		await expect(rows).toContainText(/Seat 2.*becomes/);
		await step.getByRole('button', { name: 'Count down', exact: true }).tap();
		// Done for tonight: the new Drunk 2 was placed tonight, so nothing is left to count.
		await expect(rows).toHaveText('No reminders');
		await expect(step.getByRole('button', { name: 'Count down', exact: true })).toBeDisabled();
		await page.keyboard.press('Escape');
		// Drunk 2 on the board in place of Drunk 1.
		await expect(page.getByRole('button', { name: 'Drunk 2 reminder' })).toHaveCount(1);
	}
);

// M15a, the Beast may choose not to attack and
// must once per game; Final Night: No Attack stays on the Beast until it has. The Beast's step
// reminds the Storyteller and offers No attack, which takes the token off.
test(
	"with the Holding Fire in play the Beast's step offers No attack",
	{ tag: '@rule-check' },
	async ({ page }) => {
		test.slow();
		await startGame(page);
		const sheet = await openSeat(page, 2);
		await sheet.getByRole('button', { name: 'Choose' }).first().tap();
		await page
			.getByRole('dialog', { name: 'Character for Seat 2' })
			.getByRole('button', { name: 'Outlaw', exact: true })
			.tap();
		await closeSheet(page);
		await menu(page, 'Add rule');
		await page
			.getByRole('dialog', { name: 'Add rule' })
			.getByRole('button', { name: 'Holding Fire', exact: true })
			.tap();
		const first = await walkTo(page, 'Dusk');
		await first.getByRole('button', { name: 'Next step' }).tap();
		await putReminder(page, 'Final Night: No Attack', 2);
		await endNight(page);
		await closePane(page);
		// Opened by its name: the reminder line makes the strip's step taller, and a tap at its middle
		// lands on the opened step's own icon, which opens the Outlaw's entry over it.
		await walkTo(page, 'Outlaw');
		// On the Beast's seat, so not in the bank.
		const banked = page
			.getByRole('list', { name: 'Reminder bank' })
			.getByRole('button', { name: 'Final Night: No Attack reminder' });
		await expect(banked).toHaveCount(0);
		await openWalkStep(page);
		const step = nightStep(page, 'Outlaw');
		await expect(step).toBeVisible();
		await expect(step.getByTestId('night-alerts')).toContainText(
			"hasn't chosen not to attack yet, must once this game"
		);
		const rows = step.getByTestId('no-attack');
		await expect(rows).toContainText(/Seat 2.*comes off/);
		await step.getByRole('button', { name: 'No attack', exact: true }).tap();
		// Recorded: the token is off, so nothing is left to skip, and it may still choose not to.
		await expect(rows).toHaveText('No players');
		await expect(step.getByRole('button', { name: 'No attack', exact: true })).toBeDisabled();
		await expect(step.getByTestId('night-alerts')).toContainText('may choose not to attack');
		await page.keyboard.press('Escape');
		// Off the Beast's seat, back in the bank.
		await expect(banked).toHaveCount(1);
	}
);

// When it dies, the Storyteller gains a
// Henchman ability, marked Storyteller Ability; shown with the Omen and Edicts (Trevor, 2026-10-30).
test(
	'a dead Quack gives the Storyteller a Henchman ability, shown on the board',
	{ tag: '@rule-check' },
	async ({ page }) => {
		test.slow();
		await startGame(page);
		for (const [number, name] of [
			[1, 'Quack'],
			[2, 'Outlaw'],
			[3, 'Piano Player']
		] as const) {
			const sheet = await openSeat(page, number);
			await sheet.getByRole('button', { name: 'Choose' }).first().tap();
			const picker = page.getByRole('dialog', { name: `Character for Seat ${number}` });
			if (number === 1) await picker.getByText('Include characters not on the script').tap();
			await picker.getByRole('button', { name, exact: true }).tap();
			await closeSheet(page);
		}
		const first = await walkTo(page, 'Dusk');
		await first.getByRole('button', { name: 'Next step' }).tap();
		await endNight(page);
		await closePane(page);
		const doctor = await openSeat(page, 1);
		await doctor.getByRole('combobox', { name: 'Status: Alive' }).tap();
		await page.getByRole('listbox').getByRole('option', { name: 'Executed' }).tap();
		await page
			.getByRole('alertdialog', { name: 'End the day?' })
			.getByRole('button', { name: 'Confirm', exact: true })
			.tap();

		// Its name: on a phone, a tap on the middle also reached the opened step's icon below it.
		await walkTo(page, 'Quack');
		await openWalkStep(page);
		const step = nightStep(page, 'Quack');
		const row = step.getByTestId('storyteller-ability');
		await expect(row).toContainText('None');
		await row.getByRole('button', { name: 'Choose' }).tap();
		await page
			.getByRole('dialog', { name: "Storyteller's ability" })
			.getByRole('button', { name: 'Apothecary', exact: true })
			.tap();
		await expect(row).toContainText('Apothecary');
		await page.keyboard.press('Escape');
		// On the board with the Omen and Edicts, marked Storyteller Ability.
		const token = page.getByTestId('storyteller-ability-token');
		await expect(
			token.getByRole('button', { name: "Storyteller's ability: Apothecary" })
		).toBeVisible();
		await expect(token.getByRole('button', { name: 'Storyteller Ability' })).toBeVisible();
		// Its own night step, where the Storyteller chooses.
		const poisoner = await openStep(page, 'Apothecary');
		await expect(poisoner.getByTestId('step-who')).toHaveText('Storyteller');
		await page.keyboard.press('Escape');
		// Tapping the token opens it, to change or remove.
		await token.getByRole('button', { name: "Storyteller's ability: Apothecary" }).tap();
		const dialog = page.getByRole('dialog', { name: "Storyteller's ability" });
		await dialog.getByRole('button', { name: "Remove the Storyteller's ability" }).tap();
		await page
			.getByRole('alertdialog', { name: "Remove the Storyteller's ability?" })
			.getByRole('button', { name: 'Confirm', exact: true })
			.tap();
		await expect(token).toHaveCount(0);
	}
);

test("a Stranger's alignment can be drawn from face-down tokens", async ({ page }) => {
	await startGame(page);
	await addSeat(page, 'Place between Seat 8 and Seat 1');
	const sheet = await openSeat(page, 9);
	await sheet.getByRole('button', { name: 'Choose' }).first().tap();
	await page
		.getByRole('dialog', { name: 'Character for Seat 9' })
		.getByRole('button', { name: 'Vote Snatcher, Recommended', exact: true })
		.tap();
	await page
		.getByRole('dialog', { name: 'Alignment' })
		.getByRole('button', { name: 'Decide later' })
		.tap();
	await closeSheet(page);

	const step = await openStep(page, 'Stranger alignment');
	await step.getByRole('button', { name: 'Draw' }).tap();
	// The Storyteller sets 4 tokens, none evil: the player still picks one.
	const draw = page.getByRole('dialog', { name: 'Alignment draw' });
	await expect(draw.getByRole('combobox', { name: 'Tokens', exact: true })).toHaveText('4');
	await pickNumber(draw, 'Evil tokens', 0);
	await expect(draw.getByRole('combobox', { name: 'Evil tokens' })).toHaveText('0');
	await draw.getByRole('button', { name: 'Confirm' }).tap();
	const pick = page.getByRole('dialog', { name: 'Choose a token' });
	// The counts are not shown to the player.
	await expect(pick).not.toContainText('Evil');
	await expect(pick).not.toContainText('%');
	await pick.getByRole('button', { name: 'Token 3' }).tap();
	const shown = page.getByRole('dialog', { name: 'Good' });
	await expect(shown.getByRole('button', { name: 'Token 3: Good' })).toBeVisible();
	await shown.getByRole('button', { name: 'Done' }).tap();
	await page.keyboard.press('Escape');
	await expect(
		page.getByRole('button', { name: /^Seat 9: no name, Vote Snatcher/ })
	).toHaveAccessibleName(/good/);
});

// Trevor, 2026-10-19: a Stranger joining can draw their alignment straight away, and the
// Storyteller sees each side's chance and their mix of tokens is remembered on the device.
test('a joining Stranger draws their alignment, with the last mix remembered', async ({ page }) => {
	await startGame(page);
	for (const [number, after, name] of [
		[9, 8, 'Vote Snatcher'],
		[10, 9, 'Panhandler']
	] as const) {
		await addSeat(page, `Place between Seat ${after} and Seat 1`);
		const sheet = await openSeat(page, number);
		await sheet.getByRole('button', { name: 'Choose' }).first().tap();
		await page
			.getByRole('dialog', { name: `Character for Seat ${number}` })
			.getByRole('button', { name: `${name}, Recommended`, exact: true })
			.tap();
		await page
			.getByRole('dialog', { name: 'Alignment' })
			.getByRole('button', { name: 'Draw' })
			.tap();
		const draw = page.getByRole('dialog', { name: 'Alignment draw' });
		if (number === 9) {
			// Each side's chance is shown to the Storyteller.
			await expect(draw.getByTestId('evil-chance')).toHaveText('Evil 1 · 25%');
			await expect(draw.getByTestId('good-chance')).toHaveText('Good 3 · 75%');
			// All evil: the player still feels they chose.
			await pickNumber(draw, 'Evil tokens', 4);
		}
		await expect(draw.getByTestId('evil-chance')).toHaveText('Evil 4 · 100%');
		await expect(draw.getByTestId('good-chance')).toHaveText('Good 0 · 0%');
		await expect(draw.getByRole('combobox', { name: 'Evil tokens' })).toHaveText('4');
		await draw.getByRole('button', { name: 'Confirm' }).tap();
		await page
			.getByRole('dialog', { name: 'Choose a token' })
			.getByRole('button', { name: 'Token 1' })
			.tap();
		const shown = page.getByRole('dialog', { name: 'Evil' });
		await shown.getByRole('button', { name: 'Done' }).tap();
		await expect(
			page.getByRole('button', { name: new RegExp(`^Seat ${number}: no name, ${name}`) })
		).toHaveAccessibleName(/evil/);
	}
});

test(
	"the Coroner's step suggests the executed player's character",
	{ tag: '@rule-check' },
	async ({ page }) => {
		await startGame(page);
		for (const [number, name] of [
			[1, 'Coroner'],
			[2, 'Outlaw']
		] as const) {
			const sheet = await openSeat(page, number);
			await sheet.getByRole('button', { name: 'Choose' }).first().tap();
			await page
				.getByRole('dialog', { name: `Character for Seat ${number}` })
				.getByRole('button', { name, exact: true })
				.tap();
			await closeSheet(page);
		}
		// The first night ends; Seat 2 is executed on Day 1
		//.
		const first = await walkTo(page, 'Dusk');
		await first.getByRole('button', { name: 'Next step' }).tap();
		await endNight(page);
		// The day opens after End night; the execution is marked on the board (Trevor, 2026-10-20).
		await closePane(page);
		const executed = await openSeat(page, 2);
		await executed.getByRole('combobox', { name: 'Status: Alive' }).tap();
		await page.getByRole('listbox').getByRole('option', { name: 'Executed' }).tap();
		// During the day, Executed asks as the day's Execution does (Trevor, 2026-10-23).
		await page
			.getByRole('alertdialog', { name: 'End the day?' })
			.getByRole('button', { name: 'Confirm', exact: true })
			.tap();
		await keepPlaying(page);

		const suggested = (await openStep(page, 'Coroner')).getByTestId('night-suggested');
		await expect(suggested.locator('[data-character-id="outlaw"]').first()).toBeVisible();
		await page.screenshot({ path: `test-results/coroner-${test.info().project.name}.png` });
		// A section under its own heading, not a box (Trevor, 2026-10-19).
		await expect(suggested).toHaveAccessibleName('Valid Information');
		await expect(suggested.getByRole('heading', { name: 'Valid Information' })).toBeVisible();
		await expect(suggested).toHaveCSS('border-top-style', 'none');
		// Whoever it names shows with their character (Trevor, 2026-10-17).
		await expect(suggested.locator('.because')).toContainText('Seat 2');
		await expect(suggested.locator('.because [data-character-id="outlaw"]').first()).toBeVisible();
		// The logic behind it, beside it with no Why button (Trevor, 2026-10-22): the executed
		// player and their true character.
		await expect(suggested.getByRole('button', { name: 'Why' })).toHaveCount(0);
		const why = suggested.getByTestId('why-facts');
		await expect(why).toContainText('Seat 2');
		await expect(why.locator('[data-character-id="outlaw"]').first()).toBeVisible();
		await suggested.getByRole('button', { name: 'Show to player' }).tap();
		await expect(page.locator('[data-testid="show-to-player"][open]')).toContainText('Outlaw');
	}
);

test('a character is taken away with None in Change character', async ({ page }) => {
	await startGame(page, 'Bad Blood');
	const sheet = await openSeat(page, 1);
	await sheet.getByRole('button', { name: 'Choose character' }).first().tap();
	await page
		.getByRole('dialog', { name: 'Character for Seat 1' })
		.getByRole('button', { name: 'Riverboat Captain', exact: true })
		.tap();
	// No separate Remove character (Trevor, 2026-10-17): None is the first choice.
	await seatMenu(page, sheet, 'Change character');
	await page.getByRole('dialog', { name: 'Character for Seat 1' }).getByTestId('picker-none').tap();
	await page
		.getByRole('alertdialog', { name: 'Remove character?' })
		.getByRole('button', { name: 'Confirm', exact: true })
		.tap();
	await closeSheet(page);
	await expect(seatLabelled(page, 'Seat 1: no name, no character')).toBeAttached();
});

test(
	'a met game end condition offers End game, listing every outcome',
	{ tag: '@rule-check' },
	async ({ page }) => {
		await startGame(page);
		for (const [number, name] of [
			[1, 'Folk Hero'],
			[2, 'Outlaw']
		] as const) {
			const sheet = await openSeat(page, number);
			await sheet.getByRole('button', { name: 'Choose' }).first().tap();
			await page
				.getByRole('dialog', { name: `Character for Seat ${number}` })
				.getByRole('button', { name, exact: true })
				.tap();
			await closeSheet(page);
		}
		// Executions are marked on the board (Trevor, 2026-10-20).
		const execute = async (seat: number) => {
			const sheet = await openSeat(page, seat);
			await sheet.getByRole('combobox', { name: 'Status: Alive' }).tap();
			await page.getByRole('listbox').getByRole('option', { name: 'Executed' }).tap();
		};
		// The Folk Hero executed: its team loses.
		await execute(1);
		const prompt = page.getByRole('alertdialog', { name: 'End game?' });
		await expect(prompt.getByTestId('game-end-prompt')).toContainText('Evil wins');
		await closeSettings(await aidInSettings(page, prompt, 'Game end prompts'));
		await expect(
			prompt.locator('[data-rule="executed-loses"] [data-character-id="folkhero"]')
		).toBeVisible();
		await expect(prompt.getByRole('combobox', { name: 'Winner' })).toContainText('Evil');
		// How it ended is preselected from the grimoire (Trevor, 2026-10-18), for History's stats.
		await expect(prompt.getByRole('combobox', { name: 'How it ended' })).toContainText('Folk Hero');
		await page.screenshot({ path: `test-results/game-end-${test.info().project.name}.png` });
		// A recommendation: Cancel keeps playing, and the same condition doesn't ask again.
		await prompt.getByRole('button', { name: 'Cancel' }).tap();
		await expect(prompt).toBeHidden();
		await closeSheet(page);
		// The Beast dies too: both outcomes are listed and the Storyteller picks the winner.
		await execute(2);
		await expect(prompt.locator('[data-rule]')).toHaveCount(2);
		await expect(prompt.locator('[data-rule="demon-dead"]')).toContainText('Good wins');
		await expect(prompt.getByRole('combobox', { name: 'Winner' })).toContainText('Not recorded');
		await expect(prompt.getByRole('combobox', { name: 'How it ended' })).toBeDisabled();
		await prompt.getByRole('combobox', { name: 'Winner' }).tap();
		await page.getByRole('option', { name: 'Good', exact: true }).tap();
		await expect(prompt.getByRole('combobox', { name: 'How it ended' })).toContainText(
			'Beast execution'
		);
		await prompt.getByRole('button', { name: 'Confirm' }).tap();
		await page.keyboard.press('Escape');
		await expect(page.getByTestId('game-over')).toHaveText('Game over: Good won');
	}
);

test(
	"the Beast executed with a living Silent Partner doesn't offer End game",
	{ tag: '@rule-check' },
	async ({ page }) => {
		await startGame(page, 'Bad Blood');
		for (const [number, name] of [
			[1, 'Rattlesnake'],
			[2, 'Silent Partner']
		] as const) {
			const sheet = await openSeat(page, number);
			await sheet.getByRole('button', { name: 'Choose' }).first().tap();
			await page
				.getByRole('dialog', { name: `Character for Seat ${number}` })
				.getByRole('button', { name, exact: true })
				.tap();
			await closeSheet(page);
		}
		// The execution is marked on the board (Trevor, 2026-10-20).
		const sheet = await openSeat(page, 1);
		await sheet.getByRole('combobox', { name: 'Status: Alive' }).tap();
		const status = page.getByRole('listbox');
		await status.getByRole('option', { name: 'Executed' }).tap();
		// The Silent Partner plays one more day.
		await expect(status).toBeHidden();
		await expect(sheet.getByRole('combobox', { name: 'Status: Dead: Executed' })).toBeVisible();
		await expect(page.getByRole('alertdialog', { name: 'End game?' })).toHaveCount(0);
	}
);

test('End game keeps the Storyteller on the board, says it is over, and can be reopened', async ({
	page
}) => {
	await startGame(page);
	const board = page.url();
	const sheet = await openSeat(page, 1);
	await nameSeat(sheet, 'Ana');
	await closeSheet(page);
	await menu(page, 'End game');
	const end = page.getByRole('alertdialog', { name: 'End game?' });
	// What the board shows, not where the save goes (Trevor, 2026-11-01).
	await expect(end).toContainText(
		/Now\s*(Setup|Night \d+|Day \d+)\s*Becomes\s*Game over: Winner not recorded/
	);
	await end.getByRole('combobox', { name: 'Winner' }).tap();
	await page.getByRole('option', { name: 'Evil', exact: true }).tap();
	await expect(end).toContainText(/Becomes\s*Game over: Evil won/);
	await end.getByRole('button', { name: 'Confirm', exact: true }).tap();
	// Still on the board (Trevor, 2026-10-17), which says the game is over.
	expect(page.url()).toBe(board);
	await expect(page.getByTestId('game-over')).toHaveText('Game over: Evil won');
	// Ended games are listed apart from Join game (Trevor, 2026-10-16), and open to look
	// around in without being reopened (Trevor, 2026-10-17).
	await page.goto('/history');
	const listed = page.getByTestId('board-game');
	await expect(listed).toContainText('Evil won');
	await listed.getByRole('link', { name: /First Round/ }).tap();
	await expect(page).toHaveURL(board);
	await expect(page.getByTestId('game-over')).toHaveText('Game over: Evil won');
	// History only shows the board at an earlier point; the saved game stays as it ended.
	await menu(page, 'History');
	const history = page.getByTestId('history');
	// Who won, and how, is its newest line (Trevor, 2026-12-23).
	await expect(history.getByTestId('history-ended')).toContainText('Evil won');
	await history.getByRole('button', { name: 'Show' }).last().tap();
	await expect(page.getByTestId('game-over')).toHaveText('Game over: Evil won');
	await expect(seatLabelled(page, 'Seat 1: Ana')).toHaveCount(0);
	await page.goto('/join-game');
	await expect(page.getByRole('link', { name: /First Round/ })).toHaveCount(0);
	await page.goto(board);
	await expect(seatLabelled(page, 'Seat 1: Ana')).toHaveCount(1);
	// Previous and Next step through History on the board itself, in the reminder bank's
	// place (Trevor, 2026-10-18).
	const steps = page.getByTestId('history-strip');
	await expect(page.getByRole('list', { name: 'Reminder bank' })).toHaveCount(0);
	await expect(steps.getByRole('button', { name: 'Next change' })).toBeDisabled();
	await expect(steps).toContainText(/(\d+) of \1.*Ana/);
	await steps.getByRole('button', { name: 'Previous change' }).tap();
	await expect(seatLabelled(page, 'Seat 1: Ana')).toHaveCount(0);
	await expect(page.getByTestId('game-over')).toHaveText('Game over: Evil won');
	// Read-only: nothing pops up (Trevor, 2026-10-18). The game over line is out of
	// History's strip, leaving it its room (2026-10-25), and sits in the day timer's place,
	// top right, clear of the script's logo (2026-11-15).
	await expect(page.locator('.toolbar-timer').getByTestId('game-over')).toBeVisible();
	await expect(page.getByRole('button', { name: 'Set up', exact: true })).toHaveCount(0);
	await expect(steps.getByTestId('game-over')).toHaveCount(0);
	await steps.getByRole('button', { name: 'Next change' }).tap();
	await expect(seatLabelled(page, 'Seat 1: Ana')).toHaveCount(1);
	await expect(steps.getByRole('button', { name: 'Next change' })).toBeDisabled();
	// Changes are refused until the game is reopened.
	await nameSeat(await openSeat(page, 1), 'Bo');
	await expect(page.getByText('The game is over. Reopen it to change it.')).toBeVisible();
	await closeSheet(page);
	await expect(seatLabelled(page, 'Seat 1: Ana')).toHaveCount(1);

	// Game over's menu is about this game; Reopen game and New game are in ⋯ only (Trevor,
	// 2026-11-15: "perhaps we don't include them here, and only in the ...?").
	await page.getByTestId('game-over').tap();
	await expect(page.getByRole('menuitem', { name: 'Export game' })).toBeVisible();
	await expect(page.getByRole('menuitem', { name: /Reopen game|New game/ })).toHaveCount(0);
	await page.keyboard.press('Escape');
	// Reopening from ⋯ puts it back in Join game.
	await paneButton(page, 'Session', 'Reopen game');
	const reopen = page.getByRole('alertdialog', { name: 'Reopen game?' });
	await expect(reopen).toContainText(
		/Now\s*Game over: Evil won\s*Becomes\s*(Setup|Night \d+|Day \d+)/
	);
	await reopen.getByRole('button', { name: 'Confirm', exact: true }).tap();
	await expect(page.getByTestId('game-over')).toHaveCount(0);
	await page.goto('/join-game');
	await expect(page.getByRole('link', { name: /First Round.*Setting up/ })).toBeVisible();
});

test('History shows stats from ended games', async ({ page }) => {
	await startGame(page);
	const sheet = await openSeat(page, 1);
	await sheet.getByRole('button', { name: 'Choose' }).first().tap();
	await page
		.getByRole('dialog', { name: 'Character for Seat 1' })
		.getByRole('button', { name: 'Right Hand', exact: true })
		.tap();
	await nameSeat(sheet, 'Ana');
	await closeSheet(page);
	await nameStoryteller(page, 'Sam');
	await menu(page, 'End game');
	const end = page.getByRole('alertdialog', { name: 'End game?' });
	await end.getByRole('combobox', { name: 'Winner' }).tap();
	await page.getByRole('option', { name: 'Good', exact: true }).tap();
	// Nothing in the grimoire gave good the win, so it's the Storyteller's call until they
	// say how; the Saloon Owner is on the script.
	const how = end.getByRole('combobox', { name: 'How it ended' });
	await expect(how).toContainText('Other');
	await how.tap();
	await page.getByRole('option', { name: 'Saloon Owner', exact: true }).tap();
	await end.getByRole('button', { name: 'Confirm', exact: true }).tap();
	// End game stays on the board (Trevor, 2026-10-17); History is in the sidebar.
	await expect(page.getByTestId('game-over')).toBeVisible();
	await page.goto('/history');
	// The games come first, the stats on a second tab (Trevor, 2026-12-28).
	await page.getByRole('tab', { name: 'Stats' }).tap();
	// One game's own stats from the Game drop-down (Trevor, 2026-12-18).
	await historyGame(page, 'Last Orders', 1);
	const summary = page.getByRole('region', { name: 'Summary' });
	await expect(summary).toContainText(
		/Games\s*1\s*Good won\s*1\s*\(100%\)\s*Evil won\s*0\s*\(0%\)/
	);
	// How games end (Trevor, 2026-10-18): alternate wins and the final 3, each with its share.
	await expect(summary).toContainText(/Alternate wins\s*1\s*\(100%\)/);
	await expect(summary).toContainText(/Final 3\s*\d+\s*\(\d+%\)/);
	await expect(summary).toContainText(/Final 3, Good won\s*\d+\s*\((\d+%|None)\)/);
	const scripts = page.getByTestId('history-scripts');
	await expect(scripts).toContainText(/First Round/);
	// Who ran each game (Trevor, 2026-10-19: the Storyteller's name).
	await expect(page.getByTestId('history-storytellers')).toContainText(/Sam\s*1\s*1\s*0/);
	// A long name stays inside its badge, even in a phone's narrow column (Trevor, 2026-10-18:
	// names ran out of their badges over the next column).
	const badge = page.getByTestId('history-characters').locator('[data-character-id="righthand"]');
	await expect(badge).toContainText('Right Hand');
	const name = badge.locator('.name');
	expect(await name.evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(true);
	// Filters narrow a table (Trevor, 2026-10-16: they live in the header row).
	const filter = await openFilter(scripts, 'Script');
	await filter.getByRole('searchbox', { name: 'Filter Script' }).fill('violets');
	await page.keyboard.press('Enter');
	await expect(scripts).toContainText('No matches.');
	// A player pressed in Players opens their own games by character, script and the others
	// (Trevor, 2026-12-28).
	await page.getByTestId('history-players').getByRole('button', { name: 'Ana' }).tap();
	const ana = page.getByRole('dialog', { name: 'Ana' });
	await expect(ana.getByTestId('played-summary')).toContainText(/Games\s*1\s*Won\s*[01]/);
	await expect(ana.getByTestId('play-characters')).toContainText('Right Hand');
	await expect(ana.getByTestId('play-scripts')).toContainText('First Round');
	await expect(ana.getByTestId('play-players')).toContainText('No players');
	await page.keyboard.press('Escape');
	await expect(ana).toHaveCount(0);
	// The Script drop-down narrows the whole page to one script's games.
	await page.getByRole('combobox', { name: 'Script', exact: true }).tap();
	await page.getByRole('option', { name: 'First Round', exact: true }).tap();
	await expect(summary).toContainText(/Games\s*1/);
	// The old address still works.
	await page.goto('/previous-games');
	await expect(page).toHaveURL(/\/history$/);
});

/** Picks a game, or All games, in History's Game drop-down; each has its count in a badge. */
async function historyGame(page: Page, game: string, count: number) {
	await page.getByRole('combobox', { name: 'Game', exact: true }).tap();
	await page.getByRole('option', { name: new RegExp(`^${game}\\s*${count}$`) }).tap();
}

/** Ends the game on the board with this team as the winner. */
async function endAs(page: Page, winner: string) {
	await menu(page, 'End game');
	const end = page.getByRole('alertdialog', { name: 'End game?' });
	await end.getByRole('combobox', { name: 'Winner' }).tap();
	await page.getByRole('option', { name: winner, exact: true }).tap();
	await end.getByRole('button', { name: 'Confirm', exact: true }).tap();
	await expect(page.getByTestId('game-over')).toBeVisible();
}

test('History tells each game apart, in its own teams and numbers', async ({ page }) => {
	await startGame(page);
	await endAs(page, 'Evil');
	await addGameFiles(page, 'werewolf');
	await page.goto('/new-game');
	await chooseGame(page, 'Werewolf');
	await chooseCollection(page, 'Werewolf');
	await chooseScript(page, 'Classic Werewolf');
	await page.getByRole('button', { name: 'Create game' }).tap();
	await toBoard(page);
	// End game's Winner lists the game's own teams.
	await endAs(page, 'Villagers');

	await page.goto('/history');
	// All games (Trevor, 2026-12-18, A): what every game shares, then each game played.
	await expect(page.getByRole('combobox', { name: 'Game', exact: true })).toHaveText(
		/All games\s*2/
	);
	// The ended games name their game when there is more than one, and its winners in its words.
	const list = page.getByTestId('board-game');
	await expect(list.filter({ hasText: /Classic Werewolf\s*Werewolf/ })).toContainText(
		'Villagers won'
	);
	await expect(list.filter({ hasText: /First Round\s*Last Orders/ })).toContainText('Evil won');
	await page.getByRole('tab', { name: 'Stats' }).tap();
	const summary = page.getByRole('region', { name: 'Summary' });
	await expect(summary).toContainText(/Games\s*2\s*Different games\s*2/);
	await expect(summary).not.toContainText('Good won');
	const games = page.getByTestId('history-games');
	await expect(games).toContainText('Werewolf');
	await expect(games.getByText('Villagers 100%')).toBeVisible();
	await expect(games.getByText('Evil 100%')).toBeVisible();
	await expect(page.getByTestId('history-scripts')).toHaveCount(0);
	// A game's own name in By game opens its stats: Werewolf's teams, no final 3.
	await games.getByRole('button', { name: 'Werewolf', exact: true }).tap();
	await expect(page.getByRole('combobox', { name: 'Game', exact: true })).toHaveText(
		/Werewolf\s*1/
	);
	await expect(summary).toContainText(/Villagers won\s*1\s*\(100%\)\s*Werewolves won\s*0/);
	await expect(summary).not.toContainText('Final');
	await expect(page.getByRole('heading', { name: 'Moderators' })).toBeVisible();
	await expect(page.getByRole('heading', { name: 'Cards' })).toBeVisible();
	await page.getByRole('tab', { name: 'Games' }).tap();
	await expect(list).toHaveCount(1);
	await expect(list).toContainText('Villagers won');
	// One game listed, so no row names it.
	await expect(list.getByRole('link')).not.toContainText(/Classic Werewolf\s*Werewolf/);

	await historyGame(page, 'All games', 2);
	await expect(list).toHaveCount(2);
	await page.getByRole('tab', { name: 'Stats' }).tap();
	await expect(summary).toContainText(/Different games\s*2/);
});

/** Ends a game as an Evil win, with the Outlaw in Seat 1 and a private note on that seat. */
async function endWithNote(page: Page) {
	await startGame(page);
	const sheet = await openSeat(page, 1);
	await sheet.getByRole('button', { name: 'Choose' }).first().tap();
	await page
		.getByRole('dialog', { name: 'Character for Seat 1' })
		.getByRole('button', { name: 'Outlaw', exact: true })
		.tap();
	await closeSheet(page);
	// A player's note: written in Notes, then given to them (Trevor, 2026-11-19).
	const notes = (await openPane(page, 'Notes')).getByTestId('game-notes');
	await addNote(page, notes, { text: 'Secret word: lantern' });
	await assignNote(page, noteRows(notes).first(), 'Seat 1');
	await closePane(page);
	await menu(page, 'End game');
	const end = page.getByRole('alertdialog', { name: 'End game?' });
	await end.getByRole('combobox', { name: 'Winner' }).tap();
	await page.getByRole('option', { name: 'Evil', exact: true }).tap();
	await end.getByRole('button', { name: 'Confirm', exact: true }).tap();
	await expect(page.getByTestId('game-over')).toBeVisible();
}

test('a finished game exports as a recap file and a grimoire image', async ({ page }) => {
	await endWithNote(page);

	// Trevor, 2026-10-19: the history log, the final grimoire and the Storyteller's notes.
	await gameOver(page, 'Export game');
	const dialog = page.getByRole('dialog', { name: 'Export game' });
	const read = async (button: string) => {
		const download = page.waitForEvent('download');
		await dialog.getByRole('button', { name: button, exact: true }).tap();
		const file = await download;
		const path = `test-results/export-${test.info().project.name}-${file.suggestedFilename()}`;
		await file.saveAs(path);
		return { name: file.suggestedFilename(), text: readFileSync(path, 'utf8'), path };
	};
	const recap = await read('Download');
	expect(recap.name).toMatch(/^first-round-.*\.html$/);
	expect(recap.text).toContain('Evil won');
	expect(recap.text).toContain('Outlaw');
	expect(recap.text).toContain('Secret word: lantern');
	expect(recap.text).toContain('Storyteller: None');
	expect(recap.text).toMatch(/<img src="data:image\/png;base64,/);
	// Each part can be left out: private notes stay off a copy for others.
	await dialog.getByText('Storyteller notes', { exact: true }).tap();
	expect((await read('Download')).text).not.toContain('Secret word: lantern');
	const image = await read('Image');
	expect(image.name).toBe('first-round.png');
	// Trevor, 2026-10-26: the image is the board on screen, not a drawn copy, so it has the
	// board's own shape (a PNG's width and height are at bytes 16 and 20).
	const png = readFileSync(image.path);
	const box = await page.locator('.grimoire').boundingBox();
	expect(box).not.toBeNull();
	// Only the board and its game info (Trevor, 2026-11-01): the board with its margin all round,
	// without the toolbar's row above or History's strip below, then the game info's line.
	const shown = await page.locator('.grimoire .board').evaluate((el) => ({
		height: el.getBoundingClientRect().height,
		margin: parseFloat(getComputedStyle(el).marginTop)
	}));
	expect(shown.height + 2 * shown.margin).toBeLessThan(box!.height - 50);
	const info = (await page.getByTestId('script-title').boundingBox())!.height;
	const ratio = png.readUInt32BE(16) / png.readUInt32BE(20);
	expect(ratio).toBeCloseTo(box!.width / (shown.height + 2 * shown.margin + info), 1);
	// Drawn on the page's own colour, never see-through (the browser decodes the PNG).
	const opaque = await page.evaluate(async (b64) => {
		const bytes = Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));
		const bitmap = await createImageBitmap(new Blob([bytes], { type: 'image/png' }));
		const canvas = new OffscreenCanvas(bitmap.width, bitmap.height);
		const ctx = canvas.getContext('2d')!;
		ctx.drawImage(bitmap, 0, 0);
		return ctx.getImageData(1, 1, 1, 1).data[3];
	}, png.toString('base64'));
	expect(opaque).toBe(255);
	// The controls are left out: History's strip and the timer, with Back to town on it (the
	// Soundboard is in ⋯ since 2026-11-01).
	await expect(page.getByTestId('history-strip')).toHaveAttribute('data-screenshot', 'skip');
	await expect(page.locator('.toolbar-timer .timer-slot')).toHaveAttribute(
		'data-screenshot',
		'skip'
	);
	// By its label: the open Export dialog hides the board from getByRole.
	await expect(
		page.locator('.toolbar-timer .timer-slot [aria-label="Back to town"]')
	).toBeAttached();
	await page.keyboard.press('Escape');

	// The same from History, which opens the board first so the picture is the board
	// (Trevor, 2026-10-26).
	await page.goto('/history');
	await page.getByRole('button', { name: /^Export First Round, which ended/ }).tap();
	await expect(page.getByRole('dialog', { name: 'Export game' })).toBeVisible();
	await expect(page).toHaveURL(/\/game\/[^/#]+$/);
	await expect(page.locator('.grimoire')).toBeAttached();
	expect((await read('Image')).name).toBe('first-round.png');
});

test("a finished game is shared to the players' phones, without the notes", async ({
	page,
	context
}) => {
	// A whole game, a recap shared to a phone and taken back: longer than the default.
	test.setTimeout(60_000);
	await endWithNote(page);
	await gameOver(page, 'Export game');
	await page
		.getByRole('dialog', { name: 'Export game' })
		.getByRole('button', { name: 'Share', exact: true })
		.tap();
	// Trevor, 2026-10-19: "if the storyteller allows (allow them to denote what information
	// to share)". The notes start off.
	const dialog = page.getByRole('dialog', { name: 'Share with players' });
	await expect(dialog.getByRole('checkbox', { name: 'Storyteller notes' })).not.toBeChecked();
	await dialog.getByRole('button', { name: 'Share', exact: true }).tap();
	const link = dialog.getByTestId('share-url');
	await expect(link).toHaveValue(/\/recap\/[\w-]{22}$/);
	const url = await link.inputValue();
	// The script's name sits in the middle of the QR code, as it has no logo (Trevor, 2026-10-19).
	const qr = dialog.getByRole('img', { name: 'QR code for the game recap' });
	await expect(qr.getByTestId('qr-name')).toHaveText('First Round');

	// A player's phone opens the link.
	const phone = await context.newPage();
	await phone.goto(url);
	const recap = phone.frameLocator('[data-testid="recap-frame"]');
	await expect(recap.getByText('Evil won')).toBeVisible();
	await expect(recap.getByText('Outlaw', { exact: true })).toBeVisible();
	await expect(recap.locator('img')).toHaveAttribute('src', /^data:image\/jpeg;base64,/);
	await expect(recap.locator('body')).not.toContainText('Secret word: lantern');
	const download = phone.waitForEvent('download');
	await phone.getByRole('button', { name: 'Save', exact: true }).tap();
	expect((await download).suggestedFilename()).toMatch(/^first-round-.*\.html$/);
	// Its Share is the one share screen, with the recap's QR code and link (Trevor, 2026-10-23).
	await phone.getByRole('button', { name: 'Share', exact: true }).tap();
	const passOn = phone.getByRole('dialog', { name: /^Share / });
	await expect(passOn.getByTestId('share-url')).toHaveValue(url);
	await expect(passOn.getByRole('img', { name: 'QR code for the game recap' })).toBeVisible();
	await phone.keyboard.press('Escape');

	// Reopening the dialog finds the same share; Stop sharing deletes it.
	await page.keyboard.press('Escape');
	await gameOver(page, 'Export game');
	await page
		.getByRole('dialog', { name: 'Export game' })
		.getByRole('button', { name: 'Share', exact: true })
		.tap();
	await expect(link).toHaveValue(url);
	await dialog.getByRole('button', { name: 'Stop sharing' }).tap();
	await page
		.getByRole('alertdialog', { name: 'Stop sharing this game?' })
		.getByRole('button', { name: 'Confirm', exact: true })
		.tap();
	await expect(link).toHaveValue('');
	await phone.reload();
	await expect(phone.getByRole('alert')).toHaveText('This recap is no longer shared.');
});

/** Whether an element is fully inside the window. */
const inView = (el: Element) => {
	const r = el.getBoundingClientRect();
	return r.top >= 0 && r.bottom <= window.innerHeight;
};

test("the Script button opens the players' copy of the script", async ({ page }) => {
	await startGame(page);
	await page.getByRole('button', { name: 'Script', exact: true }).tap();
	const sheet = page.getByRole('dialog', { name: 'First Round' });
	// The same component as /play's Script tab (Trevor, 2026-10-16): 22 characters. In a game
	// the Strangers are the ones in play, none yet (Trevor, 2026-11-02).
	await expect(sheet.locator('[data-character]')).toHaveCount(22);
	// Print and Share on the players' toolbar, as in their game screen (Trevor, 2026-12-17).
	const toolbar = sheet.getByRole('toolbar', { name: 'Your grim' });
	for (const name of ['Print script', 'Share script'])
		await expect(toolbar.getByRole('button', { name })).toBeEnabled();
	await expect(sheet.locator('[data-character="pianoplayer"]')).toContainText(
		'Learn how many of your two nearest living'
	);
	// In a game, Strangers start closed while none of theirs is in play (Trevor, 2026-10-18);
	// the header still opens them. A script without jinxes has no Clashes section (2026-11-03).
	const travellers = sheet.getByRole('button', { name: 'Strangers', exact: true });
	await expect(travellers).toHaveAttribute('aria-expanded', 'false');
	await expect(sheet.getByRole('button', { name: 'Clashes' })).toHaveCount(0);
	await travellers.tap();
	await expect(sheet.getByTestId('no-travellers')).toHaveText('No Strangers');
	// It scrolls to the end (Trevor, 2026-10-16: it couldn't be scrolled), in the pane's own
	// Script view.
	const scroller = sheet.getByTestId('player-pane-script');
	const box = (await scroller.boundingBox())!;
	await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
	const last = sheet.locator('[data-character]').last();
	for (let i = 0; i < 30 && !(await last.evaluate(inView)); i++) await page.mouse.wheel(0, 600);
	await expect(last).toBeInViewport();
	expect(await scroller.evaluate((el) => el.scrollTop)).toBeGreaterThan(0);
	// The players' game screen, Grim and Notes too (Trevor, 2026-10-23: "feature parity").
	await expect.poll(() => frameNames(sheet)).toEqual(['Grim', 'Game', 'Players', 'More']);
	await openTab(sheet, 'Night');
	await expect(
		sheet.locator('section[data-night="first"] li[data-step="pianoplayer"]')
	).toBeVisible();
	await page.keyboard.press('Escape');
	await expect(sheet).toBeHidden();
	// Seating (arranging seats) is in the pane's More, Seats.
	await expect((await openPane(page, 'Seats')).getByTestId('pane-seats')).toBeVisible();
});

// Trevor, 2026-10-19: a Stranger in play shows on the script with its player, as the town
// knows it (Strangers say who they are:).
test('a Stranger in play is marked on the script with its player', async ({ page }) => {
	await startGame(page);
	await addSeat(page, 'Place between Seat 8 and Seat 1');
	const sheet = await openSeat(page, 9);
	await sheet.getByRole('button', { name: 'Choose' }).first().tap();
	await page
		.getByRole('dialog', { name: 'Character for Seat 9' })
		.getByRole('button', { name: 'Vote Snatcher, Recommended', exact: true })
		.tap();
	await page
		.getByRole('dialog', { name: 'Alignment' })
		.getByRole('button', { name: 'Decide later' })
		.tap();
	await closeSheet(page);
	await page.getByRole('button', { name: 'Script', exact: true }).tap();
	const script = page.getByRole('dialog', { name: 'First Round' });
	const travellers = script.getByRole('button', { name: 'Strangers', exact: true });
	await expect(travellers).toHaveAttribute('aria-expanded', 'true');
	await expect(
		script.locator('[data-character="votesnatcher"]').getByTestId('traveller-in-play')
	).toHaveText('In play: Seat 9');
	// Only the Strangers in play, each marked recommended or not (Trevor, 2026-11-02).
	await expect(script.locator('[data-character="votesnatcher"]')).toContainText('Recommended');
	await expect(script.locator('[data-character="quickdraw"]')).toHaveCount(0);
	// The Players section counts the Stranger apart, and the Loose Headcount the Storyteller
	// announces makes the Outcasts 0 to 2 (Trevor, 2026-10-27;
	const counts = script.getByTestId('game-counts');
	await expect(counts.getByTestId('count-players')).toHaveText('9');
	await expect(counts.getByTestId('count-traveller')).toHaveText('1');
	await expect(counts.getByTestId('count-outsider')).toHaveText('1');
	// Tapping everyone's count pops up the whole setup sheet, this table's column marked
	// (Trevor, 2026-10-28).
	await counts.getByTestId('count-info-players').tap();
	const setupSheet = page.getByTestId('count-sheet');
	await expect(setupSheet.getByTestId('setup-table')).toBeVisible();
	await expect(setupSheet.locator('th[data-current]')).toHaveText('8');
	// As the type counts' popups do, a second tap closes it.
	await counts.getByTestId('count-info-players').tap();
	await expect(setupSheet).toBeHidden();
	await page.keyboard.press('Escape');
	await expect(script).toBeHidden();
	await menu(page, 'Add rule');
	await page
		.getByRole('dialog', { name: 'Add rule' })
		.getByRole('button', { name: 'Loose Headcount', exact: true })
		.tap();
	await page.getByRole('button', { name: 'Script', exact: true }).tap();
	await expect(counts.getByTestId('count-outsider')).toHaveText('0–2');
	await expect(counts.getByTestId('count-townsfolk')).toHaveText('4–6');
	await counts.getByTestId('count-info-outsider').tap();
	await expect(page.getByTestId('count-info')).toContainText(/Loose Headcount\s*: ±1 Outcast/);
	// Tapping the open count again closes it (Trevor, 2026-10-28).
	await counts.getByTestId('count-info-outsider').tap();
	await expect(page.getByTestId('count-info')).toBeHidden();
	await expect(script.getByTestId('traveller-in-play')).toHaveCount(1);
});

test('game notes and Players are a tab of the bar along the bottom of a phone, in every game', async ({
	page
}) => {
	// Trevor (2026-11-01) put the pane's button by the grim cover, in every game; on a phone the
	// bar along the bottom took its place (2026-12-17, "B Bottom tabs"), Grim, Game, Players and
	// More, as on a player's phone. With ⋯ gone into the pane (Trevor, 2026-11-18), Info tokens
	// and Share stay on the toolbar on every phone.
	test.setTimeout(60_000);
	await startGame(page);
	const sheet = await paneIsSheet(page);
	const bar = paneBar(page);
	// Nothing on the toolbar runs off the screen.
	const last = (await page
		.getByRole('toolbar', { name: 'Binder' })
		.getByRole('button')
		.last()
		.boundingBox())!;
	expect(last.x + last.width).toBeLessThanOrEqual(page.viewportSize()!.width);
	const viewport = page.viewportSize()!;
	if (sheet) {
		// Along the bottom, edge to edge, under the board rather than over it.
		const b = (await bar.boundingBox())!;
		expect(b.y + b.height).toBeGreaterThanOrEqual(viewport.height - 1);
		expect(b.width).toBeGreaterThanOrEqual(viewport.width - 1);
		const board = (await page.locator('.grimoire').boundingBox())!;
		expect(board.y + board.height).toBeLessThanOrEqual(b.y + 1);
		for (const name of ['Grim', 'Game', 'Players', 'More'])
			await expect(bar.getByRole('tab', { name: new RegExp(`^${name}`) })).toBeVisible();
	} else await expect(bar).toHaveCount(0);
	await expect(page.getByRole('button', { name: 'Share', exact: true })).toBeVisible();
	await expect(page.getByRole('button', { name: 'Info tokens', exact: true })).toBeVisible();
	await expect(page.getByRole('button', { name: 'More', exact: true })).toHaveCount(0);
	// No token in the corner any more.
	await expect(page.getByTestId('game-notes-token')).toHaveCount(0);

	const pane = await openPane(page, 'Notes');
	await expect(page.getByTestId('storyteller-pane')).toBeVisible();
	const gameNotes = pane.getByTestId('game-notes');
	await addNote(page, gameNotes, { title: 'Bluffs' });
	await expectNotes(gameNotes, ['Bluffs']);
	await page.screenshot({ path: `test-results/game-notes-button-${test.info().project.name}.png` });
	// Beside the board (under it on an upright tablet) the pane leaves the board whole; a phone
	// has it over the board, above the bar, Players chosen there.
	if (!sheet) {
		const board = (await page.locator('.grimoire').boundingBox())!;
		const side = (await pane.boundingBox())!;
		expect(board.y + board.height <= side.y + 1 || board.x + board.width <= side.x + 1).toBe(true);
	} else {
		await expect(bar.getByRole('tab', { name: /^Players/ })).toHaveAttribute(
			'aria-selected',
			'true'
		);
		const over = (await pane.boundingBox())!;
		expect(over.y + over.height).toBeLessThanOrEqual((await bar.boundingBox())!.y + 1);
	}
	// Players is the pane's other tab, apart from the game's notes.
	const players = await openPlayers(page);
	await expect(players.getByTestId('room-player').first()).toBeVisible();
	await expect(gameNotes).toBeHidden();
	await closePane(page);
	if (sheet)
		await expect(bar.getByRole('tab', { name: 'Grim', exact: true })).toHaveAttribute(
			'aria-selected',
			'true'
		);
});

test("the Storyteller keeps every note on Notes, each the game's or a player's", async ({
	page
}) => {
	// Game notes, then notes given to a player, from three places: longer than the default.
	test.setTimeout(60_000);
	await startGame(page);
	const seat = await openSeat(page, 1);
	await nameSeat(seat, 'Ana');
	// Player notes are not a row of the seat sheet (Trevor, 2026-10-19).
	await expect(seat.getByRole('button', { name: /^Notes/ })).toHaveCount(0);
	await closeSheet(page);

	// Notes as the player's notebook keeps them (Trevor, 2026-10-23): several, each with a
	// title, starting as a "+ New note" with a dashed edge; each written where it sits (Trevor,
	// 2026-11-02).
	const notesPane = await openPane(page, 'Notes');
	const notes = notesPane.getByTestId('game-notes');
	const add = notes.getByTestId('new-note');
	const cards = noteRows(notes);
	await expect(cards).toHaveCount(0);
	await expect(add).toHaveText('New note');
	await expect(add).toHaveCSS('border-top-style', 'dashed');
	// Tapping "+ New note" focuses nothing, so a phone's keyboard stays closed (Trevor).
	await add.tap();
	const fresh = newNoteRow(notes);
	await expect(noteTitle(fresh)).toBeVisible();
	await expect(noteTitle(fresh)).not.toBeFocused();
	// A new note is the game's.
	await expect(fresh).toContainText('Game');
	await noteTitle(fresh).fill('Body Hopper');
	await noteText(fresh).fill('Ana asked about the Body Hopper');
	// Nothing is kept until the note is left.
	await expect(cards).toHaveCount(0);
	await leaveNote(page);
	await expectNotes(notes, ['Body Hopper: Ana asked about the Body Hopper']);
	// A new note left blank is not kept.
	await add.tap();
	await noteTitle(newNoteRow(notes)).tap();
	await leaveNote(page);
	await expect(newNoteRow(notes)).toHaveCount(0);
	await expect(cards).toHaveCount(1);
	// The title and the text are written in one box (Trevor, 2026-12-23), neither its own.
	const clear = 'rgba(0, 0, 0, 0)';
	await expect(cards.first()).not.toHaveCSS('background-color', clear);
	await expect(noteText(cards.first())).toHaveCSS('background-color', clear);
	await expect(noteTitle(cards.first())).toHaveCSS('background-color', clear);

	// Each note is the game's or a player's, from its ⋯, where each player is their character
	// and name (Trevor, 2026-11-19: "assign a note to a player or generally to the game"; "E").
	// No player has a note until one is given them.
	await addNote(page, notes, { title: 'Word', text: 'Secret word: lantern' });
	await assignNote(page, cards.first(), 'Ana');
	await expect(cards.first()).toContainText('Ana');
	await expectNotes(notes, [
		'Word: Secret word: lantern',
		'Body Hopper: Ana asked about the Body Hopper'
	]);
	// The newest is first, whoever's it is (Trevor, 2026-12-23), and stays where it was written.
	await add.tap();
	await noteTitle(newNoteRow(notes)).fill('Bluffs');
	const at = (await newNoteRow(notes).boundingBox())!.y;
	await leaveNote(page);
	await expectNotes(notes, [
		'Bluffs',
		'Word: Secret word: lantern',
		'Body Hopper: Ana asked about the Body Hopper'
	]);
	expect((await cards.first().boundingBox())!.y).toBeCloseTo(at, 0);
	// The ⋯ deletes a note after asking.
	await deleteNoteFromMenu(page, cards.first());
	await expectNotes(notes, [
		'Word: Secret word: lantern',
		'Body Hopper: Ana asked about the Body Hopper'
	]);
	// No eye on the Storyteller's own notes (Trevor, 2026-11-17: "i dont see a world where a
	// storyteller would hide notes"); a player's notes keep theirs (play.e2e.ts).
	await expect(cards.first().getByRole('button', { name: 'Hide contents' })).toHaveCount(0);
	await page.screenshot({ path: `test-results/game-notes-${test.info().project.name}.png` });

	// A player's row on Players has no notes (Trevor, 2026-11-19).
	const players = await openPlayers(page);
	await expect(players.getByTestId('room-player')).toHaveCount(8);
	// Closed, Players counts its players (Trevor, 2026-11-01).
	const list = players.getByRole('button', { name: /^Players/ }).first();
	await list.tap();
	await expect(list.getByTestId('section-count')).toHaveText('8');
	await list.tap();
	const ana = players.getByTestId('room-player').filter({ hasText: 'Ana' });
	await expect(ana).toHaveAttribute('data-seat', /.+/);
	await expect(ana.getByRole('button', { name: /^Notes/ })).toHaveCount(0);
	await closePane(page);

	await expect(seatLabelled(page, 'Seat 1: Ana, no character, has a note')).toBeAttached();
	const mark = page.getByTestId('note-mark');
	await expect(mark).toHaveCount(1);
	// Tapping the pen mark opens Notes on that player's alone, where a new note is theirs.
	await mark.tap();
	await expect(notes).toBeVisible();
	await expectNotes(notes, ['Word: Secret word: lantern']);
	await expect(notes.getByTestId('new-note')).toContainText('Ana');
	await notes.getByTestId('new-note').tap();
	await expect(newNoteRow(notes)).toContainText('Ana');
	await noteTitle(newNoteRow(notes)).fill('Claim');
	await leaveNote(page);
	await expectNotes(notes, ['Claim', 'Word: Secret word: lantern']);
	// Whose it is reads whole where the row has room for it.
	const badge = cards.first().locator('.owner').getByText('Ana', { exact: true });
	expect(await badge.evaluate((el) => el.scrollWidth <= el.clientWidth + 1)).toBe(true);
	// Notes left and opened again from the pane, every note is back and a new one is the game's.
	await closePane(page);
	await mark.tap();
	await openPane(page, 'Players');
	await openPane(page, 'Notes');
	await expectNotes(notes, [
		'Claim',
		'Word: Secret word: lantern',
		'Body Hopper: Ana asked about the Body Hopper'
	]);
	await notes.getByTestId('new-note').tap();
	await expect(newNoteRow(notes)).toContainText('Game');
	await noteTitle(newNoteRow(notes)).tap();
	await leaveNote(page);
	// Back to the game's, and the next new note is the game's again.
	await assignNote(page, cards.first(), 'Game');
	await expectNotes(notes, [
		'Claim',
		'Word: Secret word: lantern',
		'Body Hopper: Ana asked about the Body Hopper'
	]);
	await add.tap();
	await expect(newNoteRow(notes)).toContainText('Game');
	await leaveNote(page);
	await closePane(page);
	// The seat's own ⋯ menu opens Notes the same way (Trevor, 2026-10-19).
	const again = await openSeat(page, 1);
	await again.getByRole('button', { name: 'Choose' }).tap();
	await page
		.getByRole('dialog', { name: 'Character for Ana' })
		.getByRole('button', { name: 'Apothecary', exact: true })
		.tap();
	await again.getByRole('button', { name: 'Seat actions' }).tap();
	await page.getByRole('dialog', { name: 'Ana' }).getByRole('button', { name: 'Notes' }).tap();
	await expect(notes).toBeVisible();
	// A player's note shows their character with their name.
	await expect(cards.first().locator('[data-character-id="apothecary"]')).toBeVisible();
	await page.screenshot({ path: `test-results/seat-note-${test.info().project.name}.png` });
	await closePane(page);
	await closeSheet(page);
	// Saved with the game, and listed in History.
	await page.reload();
	await expect(page.getByTestId('note-mark')).toHaveCount(1);
	await menu(page, 'History');
	const history = page.getByTestId('history');
	await expect(history).toContainText('Note given to Ana: Word');
	await expect(history).toContainText('Note given to the game: Claim');
	await expect(history).toContainText('Note on Ana: Claim');
	await expect(history).toContainText('Game note: Body Hopper');
	await expect(history).toContainText('Deleted a game note');
});

test("on a crowded table one seat's reminders never cover another's", async ({ page }) => {
	// Fifteen players (Trevor, 2026-10-16): neighbours sit close together.
	await roomAboveBar(page);
	await page.goto('/new-game');
	await chooseScript(page, 'First Round');
	await page.getByRole('button', { name: 'Create game' }).tap();
	await expect(page).toHaveURL(/\/game\/[\w-]+\/setup$/);
	await setPlayers(page, 15);
	await toBoard(page);
	await expect(page.getByTestId('seat')).toHaveCount(15);
	for (const [seat, name] of [
		[1, 'Barkeep'],
		[2, 'Bookkeeper'],
		[3, 'Private Eye']
	] as const) {
		const sheet = await openSeat(page, seat);
		await sheet.getByRole('button', { name: 'Choose' }).tap();
		await page
			.getByRole('dialog', { name: `Character for Seat ${seat}` })
			.getByRole('button', { name, exact: true })
			.tap();
		await closeSheet(page);
	}
	// Neighbours 4 and 5 hold four and three reminders: the Barkeep's and the Bookkeeper's,
	// then the Private Eye's and the Impostor's.
	for (const [seat, labels] of [
		[4, ['Citizen', 'Wrong', 'Outcast', 'Wrong']],
		[5, ['Henchman', 'Wrong', 'Is The Impostor']]
	] as const)
		for (const label of labels) await putReminder(page, label, seat);
	const boxes = (seat: number) =>
		page
			.locator(`.chip-slot[data-seat="${seat}"] [data-testid="board-reminder"]`)
			.evaluateAll((els) =>
				els.map((el) => {
					const r = el.getBoundingClientRect();
					return { x: r.x, y: r.y, w: r.width, h: r.height };
				})
			);
	const four = await boxes(4);
	const five = await boxes(5);
	// Each sits nearer its own seat than the neighbour's (Trevor, 2026-10-17).
	const centre = async (n: number) => {
		const b = (await page.getByRole('button', { name: new RegExp(`^Seat ${n}:`) }).boundingBox())!;
		return { x: b.x + b.width / 2, y: b.y + b.height / 2 };
	};
	const [s4, s5] = [await centre(4), await centre(5)];
	const d = (b: { x: number; y: number; w: number; h: number }, s: { x: number; y: number }) =>
		Math.hypot(b.x + b.w / 2 - s.x, b.y + b.h / 2 - s.y);
	for (const b of four) expect(d(b, s4)).toBeLessThan(d(b, s5));
	for (const b of five) expect(d(b, s5)).toBeLessThan(d(b, s4));
	await expect(page.getByRole('button', { name: 'Dismiss' })).toHaveCount(0, { timeout: 15000 });
	await page.screenshot({ path: `test-results/crowded-${test.info().project.name}.png` });
	expect(four).toHaveLength(4);
	expect(five).toHaveLength(3);
	for (const a of four)
		for (const b of five)
			expect(
				a.x < b.x + b.w - 1 && b.x < a.x + a.w - 1 && a.y < b.y + b.h - 1 && b.y < a.y + a.h - 1
			).toBe(false);
});

test("a night step lists every copy of a character's reminder (the Auditor's five)", async ({
	page
}) => {
	await startGame(page, 'Loose Talk');
	const sheet = await openSeat(page, 1);
	await sheet.getByRole('button', { name: 'Choose' }).first().tap();
	await page
		.getByRole('dialog', { name: 'Character for Seat 1' })
		.getByRole('button', { name: 'Auditor', exact: true })
		.tap();
	await closeSheet(page);

	const guide = await openStep(page, 'Auditor');
	// The whole ability sits at the top, beside the icon and name.
	await expect(guide.getByTestId('step-ability')).toContainText('went wrong since dawn');
	await expect(guide.getByTestId('step-ability')).toBeInViewport();
	// The standard character row (Trevor, 2026-11-02): its ring opens the character page.
	await expect(guide.getByRole('button', { name: 'About the Auditor' })).toBeVisible();
	// Nobody is drunk or poisoned, so no Status section (Trevor, 2026-11-02).
	await expect(guide.getByRole('heading', { name: 'Status', exact: true })).toHaveCount(0);
	await page.screenshot({ path: `test-results/step-ability-${test.info().project.name}.png` });
	// five "Abnormal" tokens in TPI's data.
	const place = guide.getByRole('button', { name: 'Place' });
	await expect(place).toHaveCount(5);
	for (const seat of [2, 3]) await placeFromStep(page, guide, seat);
	await expect(place).toHaveCount(3);
	await expect(guide).toContainText(/\bSeat 2\b/);
	await expect(guide).toContainText(/\bSeat 3\b/);
	// The X stays in reach however long the step is.
	await closeStep(page, guide);
});

for (const desktop of [false, true]) {
	test(`the eye shows a sensibly sized token, its name and its ability on one screen${desktop ? ' (computer window)' : ''}`, async ({
		page
	}, info) => {
		if (desktop) {
			test.skip(info.project.name !== 'tablet', 'one computer-sized run is enough');
			await page.setViewportSize({ width: 1440, height: 900 });
		}
		await startGame(page);
		const sheet = await openSeat(page, 1);
		await sheet.getByRole('button', { name: 'Choose' }).tap();
		await page
			.getByRole('dialog', { name: 'Character for Seat 1' })
			.getByRole('button', { name: 'Card Reader', exact: true })
			.tap();
		await sheet.getByRole('button', { name: 'Show to player' }).tap();

		const shown = page.locator('[data-testid="show-to-player"][open]');
		const view = page.viewportSize()!;
		const token = (await shown.getByRole('img', { name: /Card Reader token/ }).boundingBox())!;
		// Never the whole screen (Trevor, 2026-10-17).
		expect(token.width).toBeLessThanOrEqual(view.width * 0.75 + 1);
		expect(token.height).toBeLessThanOrEqual(view.height * 0.55 + 1);
		// The name (as a badge) and the ability are there and on screen, without scrolling.
		const name = shown.locator('[data-character-id="cardreader"]');
		await expect(name).toBeInViewport({ ratio: 1 });
		const ability = shown.getByText(/^Every night: Select 2 players/);
		await expect(ability).toBeInViewport({ ratio: 1 });
	});
}

test(
	'marking a player as the Patsy asks to make them evil',
	{ tag: '@rule-check' },
	async ({ page }) => {
		// The Patsy is a Henchman, so evil.
		await page.goto('/library');
		await openImport(page);
		const paste = page.getByRole('dialog', { name: 'Import', exact: true });
		await paste
			.getByLabel('Link or JSON')
			.fill(
				JSON.stringify([
					{ id: '_meta', name: 'Strings' },
					'surveyor',
					'cardcounter',
					'patsy',
					'outlaw'
				])
			);
		await paste.getByRole('button', { name: 'Confirm' }).tap();
		await expect(libraryItem(page, 'Strings')).toBeVisible();
		await startGame(page, 'Strings');
		const sheet = await openSeat(page, 2);
		await sheet.getByRole('button', { name: 'Choose' }).first().tap();
		await page
			.getByRole('dialog', { name: 'Character for Seat 2' })
			.getByRole('button', { name: 'Surveyor', exact: true })
			.tap();
		await expect(sheet.getByText('Good · Seat 2')).toBeVisible();
		await closeSheet(page);
		await putReminder(page, 'Is The Patsy', 2);
		const ask = page.getByRole('alertdialog', { name: 'Make this player evil?' });
		await expect(ask).toContainText('Current alignment');
		await expect(ask).toContainText('New alignment');
		await ask.getByRole('button', { name: 'Confirm' }).tap();
		await expect(ask).toBeHidden();
		await closeBin(page);
		await openSeat(page, 2);
		await expect(sheet.getByText('Evil · Seat 2')).toBeVisible();
	}
);

test('an extra Beast bluff set can be renamed, and the name is kept with the game', async ({
	page
}) => {
	await startGame(page);
	await menu(page, 'Beast bluffs');
	await page.getByRole('button', { name: 'Add a set' }).tap();
	await page
		.getByRole('group', { name: 'Bluff characters' })
		.getByRole('button', { name: /^Deputy(, .*)?$/ })
		.tap();
	await page.getByRole('button', { name: 'Confirm' }).tap();
	const set = page.getByTestId('bluff-set').nth(1);
	await expect(set).toHaveAttribute('data-set', 'Set 2');

	// Renamed where its characters are chosen: the pencil on the set's name line (Trevor,
	// 2026-10-19). The Beast's set keeps its name (Trevor, 2026-10-17).
	const field = page.getByRole('textbox', { name: 'Set name' });
	await page
		.getByTestId('bluff-set')
		.first()
		.getByRole('button', { name: /^Choose the/ })
		.tap();
	await expect(field).toHaveCount(0);
	await page.getByRole('button', { name: 'Cancel' }).tap();
	const edit = () => set.getByRole('button', { name: /^Choose the .* bluffs$/ }).tap();
	await edit();
	await field.fill('The Posse');
	await field.press('Enter');
	await expect(set).toHaveAttribute('data-set', 'The Posse');

	// Cancel leaves the name as it was.
	await edit();
	await field.fill('Something else');
	await page.getByRole('button', { name: 'Cancel' }).tap();
	await expect(set).toHaveAttribute('data-set', 'The Posse');

	// Saved with the game.
	await page.reload();
	await menu(page, 'Beast bluffs');
	await expect(page.getByTestId('bluff-set').nth(1)).toHaveAttribute('data-set', 'The Posse');

	// Clearing the name brings back the default.
	await edit();
	await page.locator('form.picked-name').getByRole('button', { name: 'Clear' }).tap();
	await field.press('Enter');
	await expect(set).toHaveAttribute('data-set', 'Set 2');
});

/** A real finger swipe (touch events through the browser's input pipeline). */
async function swipe(page: Page, ...points: { x: number; y: number }[]) {
	const [from] = points;
	const cdp = await page.context().newCDPSession(page);
	const point = (p: { x: number; y: number }) => [{ x: p.x, y: p.y, id: 1 }];
	await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: point(from) });
	for (let leg = 1; leg < points.length; leg++) {
		const [a, b] = [points[leg - 1], points[leg]];
		for (let i = 1; i <= 10; i++) {
			const at = { x: a.x + ((b.x - a.x) * i) / 10, y: a.y + ((b.y - a.y) * i) / 10 };
			await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: point(at) });
		}
	}
	await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
	await cdp.detach();
}

test('in the reminder bank a sideways swipe scrolls; an upward one picks the token up', async ({
	page
}) => {
	// Trevor, 2026-10-17: swiping to scroll sometimes dragged a reminder instead.
	await startGame(page);
	for (const [number, name] of [
		[1, 'Barkeep'],
		[2, 'Bookkeeper'],
		[3, 'Private Eye'],
		[5, 'Card Reader'],
		[6, 'Apothecary'],
		[7, 'Outlaw']
	] as const) {
		const sheet = await openSeat(page, number);
		await sheet.getByRole('button', { name: 'Choose' }).first().tap();
		await page
			.getByRole('dialog', { name: `Character for Seat ${number}` })
			.getByRole('button', { name, exact: true })
			.tap();
		await closeSheet(page);
	}
	const bank = page.getByRole('list', { name: 'Reminder bank' });
	const tokens = bank.getByTestId('board-reminder');
	const first = (await tokens.nth(1).boundingBox())!;
	const start = { x: first.x + first.width / 2, y: first.y + first.height / 2 };
	const scrolled = () => bank.evaluate((el) => el.scrollLeft);
	expect(await bank.evaluate((el) => el.scrollWidth > el.clientWidth)).toBe(true);

	// Sideways, starting on a token: the row scrolls and nothing is placed.
	await swipe(page, start, { x: start.x - 150, y: start.y + 4 });
	await expect.poll(scrolled).toBeGreaterThan(20);
	await expect(seatLabelled(page, 'Seat 4: no name, no character')).toHaveAttribute(
		'aria-label',
		'Seat 4: no name, no character'
	);

	// Up towards the board: the token is picked up and lands on the seat. Waits for the
	// row to stop scrolling, then takes a token wholly in view (slow runners scroll on), but
	// not an "Is The Impostor", which gives the seat its character as it lands.
	await expect
		.poll(async () => {
			const before = await scrolled();
			await page.waitForTimeout(200);
			return before === (await scrolled());
		})
		.toBe(true);
	const lift = await bank.evaluate((el) => {
		const row = el.getBoundingClientRect();
		const inView = [...el.querySelectorAll('[data-testid="board-reminder"]')]
			.filter((t) => !t.getAttribute('aria-label')?.startsWith('Is The'))
			.map((t) => t.getBoundingClientRect())
			.find((r) => r.left >= row.left && r.right <= row.right);
		if (!inView) throw new Error('no reminder wholly in view');
		return { x: inView.left + inView.width / 2, y: inView.top + inView.height / 2 };
	});
	const seat = (await page.getByRole('button', { name: /^Seat 4:/ }).boundingBox())!;
	await swipe(
		page,
		lift,
		{ x: lift.x, y: lift.y - 80 },
		{ x: seat.x + seat.width / 2, y: seat.y + seat.height / 2 }
	);
	await expect(seatLabelled(page, 'Seat 4: no name, no character, 1 reminder')).toBeAttached();
});

test('a reminder dragged out of the bank at a shallow angle, or after a hold, is picked up', async ({
	page
}) => {
	// Trevor, 2026-10-19: drags out of the bank at under 45 degrees scrolled it instead.
	await startGame(page);
	for (const [number, name] of [
		[1, 'Barkeep'],
		[2, 'Bookkeeper'],
		[3, 'Private Eye'],
		[5, 'Card Reader'],
		[6, 'Apothecary'],
		[7, 'Outlaw']
	] as const) {
		const sheet = await openSeat(page, number);
		await sheet.getByRole('button', { name: 'Choose' }).first().tap();
		await page
			.getByRole('dialog', { name: `Character for Seat ${number}` })
			.getByRole('button', { name, exact: true })
			.tap();
		await closeSheet(page);
	}
	const bank = page.getByRole('list', { name: 'Reminder bank' });
	expect(await bank.evaluate((el) => el.scrollWidth > el.clientWidth)).toBe(true);
	const scrolled = () => bank.evaluate((el) => el.scrollLeft);
	const tokenAt = async (n: number) => {
		const box = (await bank.getByTestId('board-reminder').nth(n).boundingBox())!;
		return { x: box.x + box.width / 2, y: box.y + box.height / 2 };
	};
	const centre = async (name: RegExp) => {
		const box = (await page.getByRole('button', { name }).boundingBox())!;
		return { x: box.x + box.width / 2, y: box.y + box.height / 2 };
	};

	// About 30 degrees up and to the right, then on to seat 4.
	const lift = await tokenAt(0);
	await swipe(page, lift, { x: lift.x + 52, y: lift.y - 30 }, await centre(/^Seat 4:/));
	await expect(seatLabelled(page, 'Seat 4: no name, no character, 1 reminder')).toBeAttached();
	expect(await scrolled()).toBe(0);

	// Held still for a moment, then level along the bank, then up to seat 8.
	const held = await tokenAt(1);
	const cdp = await page.context().newCDPSession(page);
	const touch = (type: 'touchStart' | 'touchMove' | 'touchEnd', p?: { x: number; y: number }) =>
		cdp.send('Input.dispatchTouchEvent', {
			type,
			touchPoints: p ? [{ x: p.x, y: p.y, id: 1 }] : []
		});
	await touch('touchStart', held);
	await page.waitForTimeout(400);
	for (let i = 1; i <= 6; i++) await touch('touchMove', { x: held.x + i * 10, y: held.y });
	const seat8 = await centre(/^Seat 8:/);
	for (let i = 1; i <= 10; i++)
		await touch('touchMove', {
			x: held.x + 60 + ((seat8.x - held.x - 60) * i) / 10,
			y: held.y + ((seat8.y - held.y) * i) / 10
		});
	await touch('touchEnd');
	await cdp.detach();
	await expect(seatLabelled(page, 'Seat 8: no name, no character, 1 reminder')).toBeAttached();
});

test('Back closes an open sheet first, then asks before leaving the game', async ({ page }) => {
	// Trevor, 2026-10-17: the browser's Back, a back swipe or Android's Back button.
	await startGame(page, 'First Round', true);
	const board = page.url();
	const leave = page.getByRole('alertdialog', { name: 'Leave the game?' });

	await openSeat(page, 1);
	await page.goBack();
	await expect(page.locator('[data-scope="drawer"][data-part="content"]')).toBeHidden();
	await expect(leave).toBeHidden();
	expect(page.url()).toBe(board);
	// The board puts its own history entry back a few frames after the sheet has gone
	// (LeaveGuard), about 35 ms; a Back sooner than a person could press it lands before that.
	await expect
		.poll(() => page.evaluate(() => JSON.stringify(history.state ?? null).includes('inGame')))
		.toBe(true);

	await page.goBack();
	await expect(leave).toBeVisible();
	await leave.getByRole('button', { name: 'Cancel' }).tap();
	expect(page.url()).toBe(board);

	// Asks again on the next Back, and Confirm leaves for where the game was opened from:
	// Character selection, the step before the board (G7).
	await page.goBack();
	await leave.getByRole('button', { name: 'Confirm' }).tap();
	await expect(page).toHaveURL(/\/setup$/);
});

test("Back puts the board's entry back only once the open dialog has gone", async ({ page }) => {
	// Android's back swipe previews the entry under as the page looked when the next entry went
	// on: put back with the Glossary still open, the next swipe showed a second Glossary
	// (Trevor, 2026-10-27).
	await page.addInitScript(() => {
		const push = history.pushState.bind(history);
		(window as unknown as { pushedOver: boolean[] }).pushedOver = [];
		history.pushState = (...args: Parameters<History['pushState']>) => {
			(window as unknown as { pushedOver: boolean[] }).pushedOver.push(
				!!document.querySelector('[data-scope="dialog"][data-part="content"]')
			);
			push(...args);
		};
	});
	await startGame(page);
	for (const [number, name] of [
		[1, 'Barkeep'],
		[2, 'Outlaw']
	] as const) {
		const sheet = await openSeat(page, number);
		await sheet.getByRole('button', { name: 'Choose' }).first().tap();
		await page
			.getByRole('dialog', { name: `Character for Seat ${number}` })
			.getByRole('button', { name, exact: true })
			.tap();
		await closeSheet(page);
	}
	await walkTo(page, 'Dusk');
	const board = page.url();
	const pushedOver = () =>
		page.evaluate(() => (window as unknown as { pushedOver: boolean[] }).pushedOver);
	// The board's entry is on before the test goes on.
	await expect.poll(async () => (await pushedOver()).length).toBeGreaterThan(0);
	await page.evaluate(() => ((window as unknown as { pushedOver: boolean[] }).pushedOver = []));

	await walkThrough(page).getByRole('button', { name: 'About Dusk' }).tap();
	const glossary = page.getByRole('dialog', { name: 'Glossary' });
	await expect(glossary).toBeVisible();
	await page.goBack();
	await expect(glossary).toBeHidden();
	await expect.poll(pushedOver).toEqual([false]);
	expect(page.url()).toBe(board);
	await page.goBack();
	await expect(page.getByRole('alertdialog', { name: 'Leave the game?' })).toBeVisible();
});

test('once every token is placed, the board does not prompt for the Beast bluffs', async ({
	page
}) => {
	// They are chosen in setup, after the draw, instead (Trevor, 2026-10-18).
	await startGame(page);
	const names = [
		'Card Counter',
		'Piano Player',
		'Deputy',
		'Sheriff',
		'Saloon Owner',
		'Telegraph Operator',
		'Coroner',
		'Outlaw'
	];
	for (const [i, name] of names.entries()) {
		const sheet = await openSeat(page, i + 1);
		await sheet.getByRole('button', { name: 'Choose' }).first().tap();
		await page
			.getByRole('dialog', { name: `Character for Seat ${i + 1}` })
			.getByRole('button', { name, exact: true })
			.tap();
		await closeSheet(page);
	}
	await expect(page.locator('.board').getByRole('button', { name: 'Beast bluffs' })).toHaveCount(0);
});

test('a new Beast bluff set is named on the screen where its characters are chosen', async ({
	page
}) => {
	await startGame(page);
	await menu(page, 'Beast bluffs');
	// The Beast's set keeps its name, so its picker has no name field.
	await page.getByRole('button', { name: 'Choose' }).first().tap();
	// The heading is the set's name and the count, never "Set 2 bluffs" (read as "choose 2").
	await expect(page.getByRole('heading', { name: 'Beast bluffs · 0/3' })).toBeVisible();
	await expect(page.getByRole('textbox', { name: 'Set name' })).toHaveCount(0);
	await page.getByRole('button', { name: 'Cancel' }).tap();

	await page.getByRole('button', { name: 'Add a set' }).tap();
	const name = page.getByRole('textbox', { name: 'Set name' });
	await expect(name).toHaveAttribute('placeholder', 'Set 2');
	await expect(page.getByRole('heading', { name: 'Set 2 · 0/3' })).toBeVisible();
	await name.fill('Spares');
	await page
		.getByRole('group', { name: 'Bluff characters' })
		.getByRole('button', { name: /^Deputy(, .*)?$/ })
		.tap();
	await expect(page.getByRole('heading', { name: 'Spares · 1/3' })).toBeVisible();
	await page.getByRole('button', { name: 'Confirm' }).tap();
	const set = page.getByTestId('bluff-set').nth(1);
	await expect(set).toHaveAttribute('data-set', 'Spares');

	// Choosing again shows the name, and Cancel keeps it.
	await set.getByRole('button', { name: 'Choose' }).tap();
	await expect(name).toHaveValue('Spares');
	await name.fill('Other');
	await page.getByRole('button', { name: 'Cancel' }).tap();
	await expect(set).toHaveAttribute('data-set', 'Spares');
});

/** Drags a token by mouse from its centre to a point, lifting it straight up first. */
async function dragTo(page: Page, token: Locator, to: { x: number; y: number } | Locator) {
	await token.scrollIntoViewIfNeeded();
	// A target is measured once the token is in view: scrolling to it can move the board.
	if ('boundingBox' in to) to = await centreOf(to);
	const box = (await token.boundingBox())!;
	const x = box.x + box.width / 2;
	const y = box.y + box.height / 2;
	await page.mouse.move(x, y);
	await page.mouse.down();
	await page.mouse.move(x, y - box.height, { steps: 4 });
	await page.mouse.move(to.x, to.y, { steps: 8 });
	await page.mouse.up();
}
const centreOf = async (locator: Locator) => {
	const b = (await locator.boundingBox())!;
	return { x: b.x + b.width / 2, y: b.y + b.height / 2 };
};

test('an Omen or Edicts holds reminders, asking first for one not its own', async ({ page }) => {
	await startGame(page);
	const sheet = await openSeat(page, 1);
	await sheet.getByRole('button', { name: 'Choose' }).first().tap();
	await page
		.getByRole('dialog', { name: 'Character for Seat 1' })
		.getByRole('button', { name: 'Apothecary', exact: true })
		.tap();
	await closeSheet(page);
	await menu(page, 'Add rule');
	const adding = page.getByRole('dialog', { name: 'Add rule' });
	await adding.getByRole('button', { name: 'Lucky Horseshoe', exact: true }).tap();
	// A drag that starts while the dialog is still closing lands on its backdrop (CI, PR #638).
	await expect(adding).toBeHidden();
	const all = page.getByRole('list', { name: 'Reminder bank' });
	const angel = page.getByRole('list', { name: 'Omens and Edicts' }).getByRole('button', {
		name: 'Lucky Horseshoe'
	});
	const held = page.getByRole('group', { name: "Lucky Horseshoe's reminders" });

	// The Lucky Horseshoe's own reminder goes straight on.
	await dragTo(page, all.getByRole('button', { name: 'Something Bad reminder' }), angel);
	await expect(held.getByRole('button', { name: 'Something Bad reminder' })).toBeVisible();

	// Another character's asks first, saying why (Trevor, 2026-10-17).
	await dragTo(page, all.getByRole('button', { name: 'Poisoned reminder' }), angel);
	const confirm = page.getByRole('alertdialog', { name: 'Confirm change?' });
	await expect(confirm).toContainText('Not an Omen or Edict reminder.');
	await expect(confirm).toContainText(/Now\s*In the reminder bank/);
	await confirm.getByRole('button', { name: 'Confirm', exact: true }).tap();
	// Packed on the token: the latest, and how many more (Trevor, 2026-10-18).
	await expect(held.getByRole('button')).toHaveCount(2);
	await expect(held.getByRole('button', { name: '1 more reminders' })).toBeVisible();
	// Its uncovered side, beside the latest reminder.
	const more = held.getByRole('button', { name: '1 more reminders' });
	const moreBox = (await more.boundingBox())!;
	await more.tap({ position: { x: moreBox.width * 0.85, y: moreBox.height / 2 } });
	const angelSheet = page.getByRole('dialog', { name: 'Lucky Horseshoe' });
	await expect(
		angelSheet.getByRole('group', { name: 'Reminders' }).getByRole('button')
	).toHaveCount(2);
	await angelSheet.getByRole('button', { name: 'Close' }).tap();

	// Tapped, one is in hand; its own dialog says where it lies, and it can be removed.
	await held.getByRole('button', { name: 'Poisoned reminder' }).tap();
	await inHand(page).getByRole('button', { name: 'About this reminder' }).tap();
	const reminder = page.getByRole('dialog', { name: 'Poisoned' });
	await expect(reminder).toContainText(/on\s*Lucky Horseshoe/);
	await expect(reminder).not.toContainText(/From\s*Apothecary/);
	await reminder.getByRole('button', { name: 'Remove reminder' }).tap();
	await expect(held.getByRole('button')).toHaveCount(1);
	await expect(all.getByRole('button', { name: 'Poisoned reminder' })).toBeVisible();
});

/** Picks how the walked-through step's reminders are shown. */
async function focusMode(page: Page, mode: string) {
	await walkThrough(page).getByRole('button', { name: 'Character reminders' }).tap();
	await page
		.getByRole('dialog', { name: 'Character reminders' })
		.getByRole('combobox', { name: "Show this character's reminders" })
		.tap();
	await page.getByRole('option', { name: mode }).tap();
	await page.keyboard.press('Escape');
}

test("the walk-through points out the step's reminders: ringed, alone or first", async ({
	page
}) => {
	await startGame(page);
	// One of the game's own ∞ tokens (plan B9).
	await page
		.getByRole('list', { name: 'Reminder bank' })
		.getByRole('button', { name: 'New token' })
		.tap();
	await page.getByTestId('reminder-note').fill('Red herring');
	await confirmToken(page);
	await expect(page.getByTestId('reminder-note')).toBeHidden();
	await inHand(page).getByRole('button', { name: 'Put down' }).tap();
	for (const [number, name] of [
		[1, 'Apothecary'],
		[2, 'Deputy']
	] as const) {
		const sheet = await openSeat(page, number);
		await sheet.getByRole('button', { name: 'Choose' }).first().tap();
		await page
			.getByRole('dialog', { name: `Character for Seat ${number}` })
			.getByRole('button', { name, exact: true })
			.tap();
		await closeSheet(page);
	}
	await tapStartGame(page, bankNight(page, 'Start game'));
	const strip = walkThrough(page);
	await leaveChecklist(page);
	for (let i = 0; i < 6 && !(await strip.textContent())?.includes('Apothecary'); i++)
		await strip.getByRole('button', { name: 'Next step' }).tap();
	await expect(strip).toContainText('Apothecary');

	// Only this character covers the setup reminders too (Trevor, 2026-10-17), and still lists
	// the ∞ tokens after them: the plain ∞, the # token (plan M35), the game's own and
	// "+ New token" (Trevor, 2026-10-23).
	const bank = page.getByRole('list', { name: 'Reminder bank' });
	const listed = bank.locator('> li:not(.divider)');
	await focusMode(page, 'Only this character');
	const now = await bank.locator('> li.now').count();
	await expect(listed).toHaveCount(now + 4);
	await expect(listed.nth(-4).getByRole('button')).toHaveAccessibleName('Generic reminder');
	await expect(listed.nth(-3).getByRole('button')).toHaveAccessibleName('Number token');
	await expect(listed.nth(-2).getByRole('button')).toHaveAccessibleName(
		'Generic reminder: Red herring'
	);
	await expect(listed.last().getByRole('button')).toHaveAccessibleName('New token');
	await focusMode(page, 'Bring to front');
	const tokens = page.getByRole('list', { name: 'Reminder bank' }).locator('> li');
	// Bring to front, as before: the Apothecary's token first, ringed.
	await expect(tokens.first()).toHaveClass(/\bnow\b/);
	await expect(tokens.first()).toContainText('Poisoned');

	// One choice, as a drop-down (Trevor, 2026-10-17): always on, only how.
	await focusMode(page, 'Only this character');
	await expect(listed).toHaveCount(5);
	await expect(tokens.first()).toContainText('Poisoned');
	await focusMode(page, 'Highlight');
	await expect(page.locator('li.dim').first()).toBeAttached();
	await expect(tokens.first()).not.toHaveClass(/\bnow\b/);
	await expect(page.locator('li.now')).toHaveCount(1);
});

test("a script's own character can have another copy of a reminder (Cleopatra)", async ({
	page
}) => {
	await page.goto('/library');
	await openImport(page);
	const paste = page.getByRole('dialog', { name: 'Import', exact: true });
	await paste.getByLabel('Link or JSON').fill(
		JSON.stringify([
			{ id: '_meta', name: 'Little Rome' },
			{
				id: 'cleo',
				name: 'Cleo',
				team: 'townsfolk',
				ability: 'Each night, choose two players.',
				reminders: ['Chosen']
			},
			'cardcounter',
			'outlaw'
		])
	);
	await paste.getByRole('button', { name: 'Confirm' }).tap();
	await expect(libraryItem(page, 'Little Rome')).toBeVisible();
	await startGame(page, 'Little Rome');

	const sheet = await openSeat(page, 1);
	await sheet.getByRole('button', { name: 'Choose character' }).first().tap();
	await page
		.getByRole('dialog', { name: 'Character for Seat 1' })
		.getByRole('button', { name: 'Cleo', exact: true })
		.tap();
	await closeSheet(page);
	// Its one listed copy, then another from the placed one's ⋯ > Duplicate reminder, which
	// puts the copy in the bank.
	await putReminder(page, 'Chosen', 1);
	await page
		.locator('.chip-slot[data-seat="1"]')
		.getByRole('button', { name: 'Chosen reminder' })
		.tap();
	await page.getByRole('button', { name: 'More reminder actions' }).tap();
	await page.getByRole('menuitem', { name: 'Duplicate reminder' }).tap();
	// The copy is in the bank before the next one is taken from it.
	await expect(page.getByRole('menuitem', { name: 'Duplicate reminder' })).toBeHidden();
	await expect(
		page
			.getByRole('list', { name: 'Reminder bank' })
			.getByRole('button', { name: 'Chosen reminder' })
	).toHaveCount(1);
	await page.keyboard.press('Escape');
	await putReminder(page, 'Chosen', 1);
	await expect(seatLabelled(page, 'Seat 1: no name, Cleo, 2 reminders')).toBeAttached();
});

test("the step focus works for a script's own character too (Fall of Rome's Merchant)", async ({
	page
}) => {
	await page.goto('/library');
	await openImport(page);
	const paste = page.getByRole('dialog', { name: 'Import', exact: true });
	await paste.getByLabel('Link or JSON').fill(
		JSON.stringify([
			{ id: '_meta', name: 'Little Market' },
			{
				id: 'merch',
				name: 'Merch',
				team: 'townsfolk',
				ability: 'Each night, choose a player.',
				reminders: ['Paid'],
				firstNight: 30,
				firstNightReminder: 'The Merch chooses a player.',
				otherNight: 30,
				otherNightReminder: 'The Merch chooses a player.'
			},
			'cardcounter',
			'apothecary',
			'outlaw'
		])
	);
	await paste.getByRole('button', { name: 'Confirm' }).tap();
	await expect(libraryItem(page, 'Little Market')).toBeVisible();
	await startGame(page, 'Little Market');
	for (const [number, name] of [
		[1, 'Merch'],
		[2, 'Apothecary']
	] as const) {
		const sheet = await openSeat(page, number);
		await sheet.getByRole('button', { name: 'Choose' }).first().tap();
		await page
			.getByRole('dialog', { name: `Character for Seat ${number}` })
			.getByRole('button', { name, exact: true })
			.tap();
		await closeSheet(page);
	}
	await tapStartGame(page, bankNight(page, 'Start game'));
	const strip = walkThrough(page);
	await leaveChecklist(page);
	for (let i = 0; i < 8 && !(await strip.textContent())?.includes('Merch'); i++)
		await strip.getByRole('button', { name: 'Next step' }).tap();
	await expect(strip).toContainText('Merch');

	const tokens = page.getByRole('list', { name: 'Reminder bank' }).locator('> li');
	await expect(tokens.first()).toHaveClass(/\bnow\b/);
	await expect(tokens.first()).toContainText('Paid');
	await focusMode(page, 'Only this character');
	// Paid, then the ∞ stretch: the House Brew's ? (its tokens never run out, and a script
	// with homebrew characters puts it in play), the plain ∞, the # token (plan M35) and
	// "+ New token".
	await expect(tokens.and(page.locator(':not(.divider)'))).toHaveCount(5);
	await expect(tokens.first()).toContainText('Paid');
});

test('the Omen stack and the Edict stack sit side by side in the corner', async ({ page }) => {
	await startGame(page);
	for (const name of ['Fair Fight', 'Lucky Horseshoe', 'House Exceptions', 'House Brew']) {
		await menu(page, 'Add rule');
		await page
			.getByRole('dialog', { name: 'Add rule' })
			.getByRole('button', { name, exact: true })
			.tap();
	}
	// Always two stacks, with no Location or Grouping choice (Trevor, 2026-10-31: "stack lorics
	// and fabled separately next to each other").
	const corner = page.locator('.rules-edge').getByRole('list', { name: 'Omens and Edicts' });
	const fabled = corner.getByRole('button', { name: 'Omens: 3' });
	const loric = corner.getByRole('button', { name: 'House Brew' });
	await expect(fabled).toBeVisible();
	await expect(loric).toBeVisible();
	const f = (await fabled.boundingBox())!;
	const l = (await loric.boundingBox())!;
	expect(l.x).toBeGreaterThanOrEqual(f.x + f.width - 1);
	expect(Math.abs(l.y - f.y)).toBeLessThan(2);
	await page.screenshot({ path: test.info().outputPath('rule-stacks.png') });
	// Every token in the stack stays on the board, none off its left side (Trevor, 2026-10-30).
	for (const token of await fabled.locator(':scope > :not(.stack-count)').all()) {
		expect((await token.boundingBox())!.x).toBeGreaterThanOrEqual(0);
	}

	// A stack of one opens its own sheet, with no setting on it.
	await loric.tap();
	const bootlegger = page.getByRole('dialog', { name: 'House Brew' });
	await expect(bootlegger.getByRole('combobox')).toHaveCount(0);
	await bootlegger.getByRole('button', { name: 'Close' }).tap();

	// The Omen stack lists only the Omen.
	await fabled.tap();
	const group = page.getByRole('dialog', { name: 'Omens', exact: true });
	await expect(group.locator('.rules-group > li')).toHaveCount(3);
	await expect(group.getByRole('combobox')).toHaveCount(0);
	// Each row as tall as its contents, with no blank space between them (Trevor, 2026-10-31).
	const rows = await group.locator('.rules-group > li').all();
	const first = (await rows[0].boundingBox())!;
	const second = (await rows[1].boundingBox())!;
	expect(second.y - (first.y + first.height)).toBeLessThan(40);
	await group.getByRole('button', { name: 'Remove Lucky Horseshoe from the game' }).tap();
	await page
		.getByRole('alertdialog', { name: 'Remove from the game?' })
		.getByRole('button', { name: 'Confirm', exact: true })
		.tap();
	await expect(group.locator('.rules-group > li')).toHaveCount(2);
	await group.getByRole('button', { name: 'Close' }).tap();
	await expect(corner.getByRole('button', { name: 'Omens: 2' })).toBeVisible();
});

test("an open night step's Next ticks it and moves on, and Previous goes back", async ({
	page
}) => {
	await startGame(page);
	for (const [number, name] of [
		[1, 'Apothecary'],
		[2, 'Piano Player']
	] as const) {
		const sheet = await openSeat(page, number);
		await sheet.getByRole('button', { name: 'Choose' }).first().tap();
		await page
			.getByRole('dialog', { name: `Character for Seat ${number}` })
			.getByRole('button', { name, exact: true })
			.tap();
		await closeSheet(page);
	}
	const poisoner = await openStep(page, 'Apothecary');
	// Trevor, 2026-10-17: Previous and Next inside the step; Next ticks it, as the strip's
	// (2026-11-16).
	await poisoner.getByRole('button', { name: 'Next step' }).tap();
	const next = page.getByRole('region', { name: /^(First night|Other nights)$/ }).last();
	await expect(next.locator('[data-step-name]')).not.toHaveAttribute(
		'data-step-name',
		'Apothecary'
	);
	await next.getByRole('button', { name: 'Previous step' }).tap();
	await expect(nightStep(page, 'Apothecary')).toBeVisible();
	await closePane(page);
	const strip = await walkTo(page, 'Apothecary');
	if (await paneIsSheet(page)) await expect(strip.locator('button.step')).toHaveClass(/ticked/);
});

// The Black Lace's step (M10c, M10d) says
// who is woken and shown the Black Lace token (the Know player), and Henchman info has the Runaway Heiress's
// token for the Henchmen, each shown with one tap.
test(
	'the Black Lace and Runaway Heiress steps say who is shown their token',
	{ tag: '@rule-check' },
	async ({ page }) => {
		test.slow();
		await startGame(page);
		for (const [number, name, offScript] of [
			[1, 'Outlaw', false],
			[2, 'Black Lace', true],
			// The list stays widened after the Black Lace.
			[3, 'Runaway Heiress', false],
			[4, 'Card Counter', false],
			[5, 'Piano Player', false],
			[6, 'Deputy', false],
			[7, 'Sheriff', false]
		] as const) {
			const sheet = await openSeat(page, number);
			await sheet.getByRole('button', { name: 'Choose' }).first().tap();
			const picker = page.getByRole('dialog', { name: `Character for Seat ${number}` });
			if (offScript) await picker.getByText('Include characters not on the script').tap();
			await picker.getByRole('button', { name, exact: true }).tap();
			await closeSheet(page);
		}
		await putReminder(page, 'Know', 4);

		const minionInfo = await openStep(page, 'Henchman info');
		const heiress = minionInfo.locator(
			'[data-testid="evil-info-card"][data-row="shown-runawayheiress"]'
		);
		// On the "This character is in play" card (Trevor, 2026-11-19).
		await expect(heiress).toContainText(/This character is in play\s*Runaway Heiress/);
		await minionInfo
			.getByRole('button', { name: 'Show to player: This character is in play · Runaway Heiress' })
			.tap();
		const shown = page.locator('[data-testid="show-to-player"][open]');
		await expect(shown).toContainText(/This character is in play[\s\S]*Runaway Heiress/);
		await shown.getByRole('button', { name: 'Close' }).tap();
		// On through the night, step by step, to the Black Lace's.
		const widow = nightStep(page, 'Black Lace');
		for (let i = 0; i < 20 && !(await widow.isVisible()); i++) {
			await walkThrough(page).getByRole('button', { name: 'Next step' }).tap();
			await page.waitForTimeout(300);
		}
		const shownTo = widow.getByTestId('night-shown-to');
		await expect(shownTo).toContainText(
			/Seat 4\s*is shown\s*This character is in play\s*Black Lace/
		);
		await shownTo.getByRole('button', { name: 'Show to player' }).tap();
		await expect(shown).toContainText(/This character is in play[\s\S]*Black Lace/);
	}
);

// The Storm Catcher: each evil player learns who is
// stormcaught, or, with no one marked, the named good character as not in play.
async function stormCatcherGame(page: Page) {
	await startGame(page);
	await menu(page, 'Add rule');
	await page
		.getByRole('dialog', { name: 'Add rule' })
		.getByRole('button', { name: 'Marked for Mercy', exact: true })
		.tap();
	for (const [number, name] of [
		[1, 'Outlaw'],
		[2, 'Apothecary'],
		[3, 'Card Counter'],
		[4, 'Piano Player'],
		[5, 'Deputy'],
		[6, 'Sheriff'],
		[7, 'Saloon Owner']
	] as const) {
		const sheet = await openSeat(page, number);
		await sheet.getByRole('button', { name: 'Choose' }).first().tap();
		await page
			.getByRole('dialog', { name: `Character for Seat ${number}` })
			.getByRole('button', { name, exact: true })
			.tap();
		await closeSheet(page);
	}
}

test(
	'the Marked for Mercy step shows the evil players who is stormcaught',
	{ tag: '@rule-check' },
	async ({ page }) => {
		test.slow();
		await stormCatcherGame(page);
		await putReminder(page, 'Stormcaught', 3);
		const step = await openStep(page, 'Marked for Mercy');
		const learns = step.getByTestId('night-evil-learns');
		await expect(learns).toContainText(
			/Outlaw\s+Seat 1,\s*Apothecary\s+Seat 2\s*is shown\s*This player is\s*Card Counter\s*Card Counter\s+Seat 3/
		);
		await learns.getByRole('button', { name: 'Show to player' }).tap();
		const shown = page.locator('[data-testid="show-to-player"][open]');
		await expect(shown.getByRole('heading')).toHaveText('This player is');
		await expect(shown).toContainText('Card Counter');
	}
);

test(
	'with no one stormcaught, the evil players are shown the named character as not in play',
	{ tag: '@rule-check' },
	async ({ page }) => {
		test.slow();
		await stormCatcherGame(page);
		const step = await openStep(page, 'Marked for Mercy');
		const learns = step.getByTestId('night-evil-learns');
		await expect(learns).toContainText('These characters are not in play');
		const show = learns.getByRole('button', { name: 'Show to player' });
		await expect(show).toBeDisabled();
		await learns.getByRole('combobox', { name: 'Character named' }).tap();
		// Only good characters on the script that aren't in play: no Card Counter.
		await expect(page.getByRole('option', { name: 'Card Counter', exact: true })).toHaveCount(0);
		await page.getByRole('option', { name: 'Barkeep', exact: true }).tap();
		await show.tap();
		const shown = page.locator('[data-testid="show-to-player"][open]');
		await expect(shown.getByRole('heading')).toHaveText('These characters are not in play');
		await expect(shown).toContainText('Barkeep');
	}
);

// Trevor (2026-11-01, M10g): the named character is saved with the game, in play or not.
test(
	'the Marked for Mercy named character is picked before the day and kept at its step',
	{ tag: '@rule-check' },
	async ({ page }) => {
		test.slow();
		await stormCatcherGame(page);
		await paneDay(page);
		const day = page.getByTestId('pane-day');
		const value = day.getByTestId('prep-value').first();
		await expect(value).toHaveText('(CHARACTER)');
		await value.tap();
		const pick = page.getByRole('dialog', { name: 'Stormcaught character' });
		await pick.getByRole('combobox', { name: 'Stormcaught character' }).tap();
		await page.getByRole('option', { name: 'Barkeep', exact: true }).tap();
		await pick.getByRole('button', { name: 'Save' }).tap();
		await expect(pick).toBeHidden();
		await expect(value).toContainText('Barkeep');
		await closePane(page);
		if (await paneIsSheet(page)) await expect(day).toBeHidden();
		// Kept through a reload, and already chosen at the first night step.
		await page.reload();
		const step = await openStep(page, 'Marked for Mercy');
		const learns = step.getByTestId('night-evil-learns');
		await expect(learns).toContainText('Barkeep');
		await expect(learns.getByRole('button', { name: 'Show to player' })).toBeEnabled();
		// The step's own "not in play" card shows that character, never the Beast's bluffs
		// (Trevor, 2026-11-01).
		await step
			.getByTestId('night-lines')
			.getByRole('button', {
				name: 'Show to player: These characters are not in play (Barkeep)',
				exact: true
			})
			.tap();
		const shown = page.locator('[data-testid="show-to-player"][open]');
		await expect(shown.getByRole('img', { name: /Barkeep token/ })).toBeVisible();
		await expect(shown.getByRole('img', { name: /token/ })).toHaveCount(1);
	}
);

test("Dusk, Henchman info, Beast info and Dawn are drawn as a character's step is", async ({
	page
}) => {
	// It checks the Dusk art moves, then holds still with Reduce motion.
	await withMotion(page);
	// Trevor, 2026-11-06: "Henchman and demon info need to be treated like character with the
	// night order steps and eyes and the rest ... Similar to dawn and dusk". Every step opens with
	// the same parts: its row, then its text as numbered Steps (`step-parts.test.ts` guards the
	// code).
	test.slow();
	await startGame(page);
	// Seven players, so the Henchmen and the Beast learn each other.
	for (const [number, name] of [
		[1, 'Outlaw'],
		[2, 'Apothecary'],
		[3, 'Piano Player'],
		[4, 'Card Counter'],
		[5, 'Deputy'],
		[6, 'Sheriff'],
		[7, 'Saloon Owner']
	] as const) {
		const sheet = await openSeat(page, number);
		await sheet.getByRole('button', { name: 'Choose' }).first().tap();
		await page
			.getByRole('dialog', { name: `Character for Seat ${number}` })
			.getByRole('button', { name, exact: true })
			.tap();
		await closeSheet(page);
	}
	await openStep(page, 'Dusk');
	const step = page.getByRole('region', { name: 'First night' }).last();
	// Trevor, 2026-11-08: "Dawn and dusk icon should fully fill character image space, not be
	// within a token": the art fills the ring, as a character's icon does, with no face of its own.
	const art = step.locator('.row-head .ring [data-marker]');
	expect(
		await art.evaluate((el) => ({
			fills: el.getBoundingClientRect().width / el.closest('.ring')!.clientWidth > 0.95,
			face: !!el.querySelector('.face')
		}))
	).toEqual({ fills: true, face: false });
	// Trevor, 2026-11-13 (style B): the Dusk sun swells and its stars twinkle, and both hold
	// still while animations are off (here by the device's Reduce motion).
	const moving = () => art.evaluate((el) => el.getAnimations({ subtree: true }).length);
	expect(await moving()).toBeGreaterThan(0);
	await page.emulateMedia({ reducedMotion: 'reduce' });
	await expect.poll(moving).toBe(0);
	await page.emulateMedia({ reducedMotion: 'no-preference' });
	const parts = () =>
		step.evaluate((dialog) => ({
			row: !!dialog.querySelector('.row-head .ring-row'),
			steps: [...dialog.querySelectorAll('h3')].some((h) => h.textContent === 'Steps'),
			lines: dialog.querySelectorAll('[data-testid="night-lines"] li').length > 0,
			// Every Show to player in the step's lines is the same eye.
			otherShow: [...dialog.querySelectorAll('[data-testid="night-lines"] button')].filter(
				(b) =>
					/^Show/.test(b.getAttribute('aria-label') ?? b.textContent ?? '') &&
					!(b.getAttribute('aria-label') ?? '').startsWith('Show to player')
			).length
		}));
	const same = { row: true, steps: true, lines: true, otherShow: 0 };
	const seen: string[] = [];
	for (let i = 0; i < 12; i++) {
		const name =
			(await step.getByRole('group', { name: 'Night step' }).getAttribute('data-step-name')) ?? '';
		seen.push(name);
		expect(await parts(), name).toEqual(same);
		if (name === 'Dawn') break;
		await step.getByRole('button', { name: 'Next step' }).tap();
		await page.waitForTimeout(200);
	}
	for (const name of ['Dusk', 'Henchman info', 'Beast info', 'Apothecary', 'Piano Player', 'Dawn'])
		expect(seen).toContain(name);
});

// Three Henchmen on a phone: their badges wrap under the band and none runs off the step's
// right edge (Trevor, 2026-11-08: "The players running to the right doesn't look good").
test('Henchman info wraps its players under the band, none cut off', async ({ page }) => {
	test.slow();
	await startGame(page);
	for (const [number, name] of [
		[1, 'Outlaw'],
		[3, 'Railroad Tycoon'],
		[5, 'Apothecary'],
		[7, 'Peeping Tom'],
		[2, 'Card Counter'],
		[4, 'Piano Player'],
		[6, 'Deputy'],
		[8, 'Sheriff']
	] as const) {
		const sheet = await openSeat(page, number);
		await sheet.getByRole('button', { name: 'Choose' }).first().tap();
		await page
			.getByRole('dialog', { name: `Character for Seat ${number}` })
			.getByRole('button', { name, exact: true })
			.tap();
		await closeSheet(page);
	}
	const minionInfo = await openStep(page, 'Henchman info');
	const who = minionInfo.locator('.row-head').getByTestId('step-who');
	const badges = who.locator('[data-character-id]');
	await expect(badges).toHaveCount(3);
	const band = await minionInfo.locator('.row-head .band').boundingBox();
	for (const badge of await badges.all()) {
		await expect(badge).toBeInViewport({ ratio: 1 });
		const box = await badge.boundingBox();
		expect(box!.x + box!.width).toBeLessThanOrEqual(band!.x + band!.width + 1);
	}
});

test(
	'Henchman info and Beast info list every card they can show, with who it points at',
	{ tag: '@rule-check' },
	async ({ page }) => {
		test.slow();
		await startGame(page);
		for (const [number, name] of [
			[1, 'Outlaw'],
			[2, 'Apothecary'],
			[3, 'Peeping Tom'],
			[4, 'Piano Player'],
			[5, 'Card Counter'],
			[6, 'Deputy'],
			[7, 'Sheriff']
		] as const) {
			const sheet = await openSeat(page, number);
			await sheet.getByRole('button', { name: 'Choose' }).first().tap();
			await page
				.getByRole('dialog', { name: `Character for Seat ${number}` })
				.getByRole('button', { name, exact: true })
				.tap();
			await closeSheet(page);
		}
		const minionInfo = await openStep(page, 'Henchman info');
		// The step heads with the character row, its picture in the ring and its players after the
		// name (Trevor, 2026-11-05: nowhere the old way).
		const head = minionInfo.locator('.row-head .ring-row');
		await expect(head).toHaveAttribute('data-team', 'evil');
		await expect(head.locator('.band')).toContainText('Henchman info');
		await expect(head.locator('.ring [data-marker="minioninfo"]')).toBeVisible();
		await expect(head.getByTestId('step-who')).toContainText('Seat 2');
		// Its text is its Steps, as a character's is, and its cards are the next lines with the
		// same eye (Trevor, 2026-11-06: "treated like character with the night order steps and
		// eyes").
		await expect(head.locator('.ring-ability')).toHaveCount(0);
		const lines = minionInfo.getByTestId('night-lines');
		await expect(minionInfo.getByRole('heading', { name: 'Steps' })).toBeVisible();
		await expect(lines.locator('li').first()).toContainText('Wake the Henchmen');
		const cards = lines.getByTestId('evil-info-card');
		// Every card, never one pick (Trevor, 2026-10-18).
		await expect(cards).toHaveCount(2);
		await expect(cards.nth(0)).toContainText('This is the Beast');
		await expect(cards.nth(0)).toContainText('Seat 1');
		await expect(cards.nth(1)).toContainText('These are your Henchmen');
		await expect(cards.nth(1)).toContainText('Seat 2');
		await expect(cards.nth(1)).toContainText('Seat 3');
		// Each card on the line that says to show it (Trevor, 2026-11-06: "wake demon, show them
		// minions ... are the steps"), each player as the badge with their player.
		const line = (n: number) => lines.locator('li').nth(n);
		await expect(line(1)).toContainText('Show them the Beast.');
		await expect(line(1).getByTestId('evil-info-card')).toContainText('This is the Beast');
		await expect(line(2)).toContainText('Show them the other Henchmen.');
		await expect(line(2).getByTestId('evil-info-card')).toContainText('These are your Henchmen');
		await expect(line(2).locator('.who > *')).toHaveCount(2);
		const words = async () => (await line(1).locator('.line').boundingBox())!;
		const unshown = await words();
		await minionInfo.getByRole('button', { name: 'Show to player: This is the Beast' }).tap();
		const shown = page.locator('[data-testid="show-to-player"][open]');
		await expect(shown.getByRole('heading')).toHaveText('This is the Beast');
		// Closing the card goes straight back to the step, never the board in between (Trevor,
		// 2026-10-26: it flashed the grim).
		const gaps = await watchStep(page, 'Henchman info');
		await shown.getByRole('button', { name: 'Close' }).tap();
		await expect(minionInfo).toBeVisible();
		expect(await gaps()).toEqual([]);
		// The shown card's line gets the gold edge, as a character's line does.
		await expect(line(1)).toHaveAttribute('data-marked-row', '');
		await expect(line(2)).not.toHaveAttribute('data-marked-row');
		// The edge is drawn beside the line, so its words stay where they were (tester report,
		// 2026-12-20).
		const { x, width } = await words();
		expect({ x, width }).toEqual({ x: unshown.x, width: unshown.width });

		// Beast info with no bluffs yet: its Henchmen, and a way to choose the bluffs.
		await minionInfo.getByRole('button', { name: 'Next step' }).tap();
		const demonInfo = nightStep(page, 'Beast info');
		await expect(demonInfo.getByTestId('evil-info-card').nth(0)).toContainText(
			'These are your Henchmen'
		);
		await demonInfo.getByRole('button', { name: 'Choose bluffs' }).tap();
		await page.getByTestId('bluff-set').first().getByRole('button', { name: 'Choose' }).tap();
		for (const name of ['Card Reader', 'Barkeep', 'Private Eye'])
			await page
				.getByRole('group', { name: 'Bluff characters' })
				.getByRole('button', { name: new RegExp(`^${name}`) })
				.tap();
		await page.getByRole('button', { name: 'Confirm' }).tap();
		await page.keyboard.press('Escape');

		await openStep(page, 'Beast info');
		await expect(demonInfo.getByTestId('evil-info-card')).toHaveCount(2);
		await demonInfo
			.getByRole('button', { name: 'Show to player: These characters are not in play · Beast' })
			.tap();
		await expect(shown).toContainText('Card Reader');
		await expect(shown).toContainText('Private Eye');
		await shown.getByRole('button', { name: 'Close' }).tap();
		await page.keyboard.press('Escape');

		// A bluff that comes into play is flagged, but can still be shown: the Storyteller decides.
		const sheet = await openSeat(page, 8);
		await sheet.getByRole('button', { name: 'Choose' }).first().tap();
		await page
			.getByRole('dialog', { name: 'Character for Seat 8' })
			.getByRole('button', { name: 'Card Reader', exact: true })
			.tap();
		await closeSheet(page);
		await openStep(page, 'Beast info');
		await expect(demonInfo.getByTestId('evil-info-card').nth(1)).toContainText('In play: replace');
		await demonInfo
			.getByRole('button', { name: 'Show to player: These characters are not in play · Beast' })
			.tap();
		await expect(shown).toContainText('Card Reader');
	}
);

// Sushi Buffet and Whale Buffet give the Beast no bluffs (Trevor, 2026-10-18): Beast info
// offers none to choose, and the board menu's Beast bluffs stays in place, turned off.
test(
	'a mode without Beast bluffs offers none to choose',
	{ tag: '@rule-check' },
	async ({ page }) => {
		await addGameModes(page);
		await startGame(page);
		const gameId = page.url().split('/').pop()!;
		await page.evaluate(
			(id) =>
				localStorage.setItem(
					`grim-games:game-mode:v4:${id}`,
					JSON.stringify({
						modeId: 'sushi-buffet',
						stacked: [],
						restrictions: { banned: [], allowed: [] }
					})
				),
			gameId
		);
		await page.reload();
		for (const [number, name] of [
			[1, 'Outlaw'],
			[2, 'Apothecary'],
			[3, 'Peeping Tom'],
			[4, 'Piano Player'],
			[5, 'Card Counter'],
			[6, 'Deputy'],
			[7, 'Sheriff']
		] as const) {
			const sheet = await openSeat(page, number);
			await sheet.getByRole('button', { name: 'Choose' }).first().tap();
			await page
				.getByRole('dialog', { name: `Character for Seat ${number}` })
				.getByRole('button', { name, exact: true })
				.tap();
			await closeSheet(page);
		}
		const demonInfo = await openStep(page, 'Beast info');
		await expect(demonInfo.getByTestId('evil-info-card').nth(0)).toContainText(
			'These are your Henchmen'
		);
		await expect(demonInfo.getByRole('button', { name: 'Choose bluffs' })).toHaveCount(0);
		await closePane(page);
		// The pane has no Bluffs view.
		await openPane(page, 'Day');
		await expect(paneTab(page, 'Day')).toBeVisible();
		await expect(paneTab(page, 'Bluffs')).toHaveCount(0);
	}
);

test(
	'an information step suggests every valid number, and the roles it could show',
	{ tag: '@rule-check' },
	async ({ page }) => {
		await startGame(page);
		const give = async (seat: number, name: string) => {
			const sheet = await openSeat(page, seat);
			await sheet.getByRole('button', { name: 'Choose' }).first().tap();
			await page
				.getByRole('dialog', { name: `Character for Seat ${seat}` })
				.getByRole('button', { name, exact: true })
				.tap();
			await closeSheet(page);
		};
		await give(1, 'Barkeep');
		await give(2, 'Card Counter');
		await give(3, 'Piano Player');
		await give(4, 'Outlaw');
		// A "learn a role" step names the Citizen it could show (Trevor, 2026-10-25), read from
		// the walk-through's one line.
		const washerwoman = await walkTo(page, 'Barkeep');
		// The strip's one line, on a phone; beside the board the pane has the step whole.
		if (await paneIsSheet(page))
			await expect(washerwoman.getByTestId('night-suggested')).toHaveText(
				/^Valid Information:\s*Card Counter\s*,\s*Piano Player\s*$/
			);
		// No evil pair sits together: the Card Counter's 0.
		const chef = await openStep(page, 'Card Counter');
		const rows = chef.getByRole('list', { name: 'Valid information' }).getByRole('listitem');
		await expect(rows).toHaveCount(1);
		await expect(rows.first().locator('.main')).toHaveText('0');
		await closeStep(page, chef);
		// The walk-through's one line names them in brackets, not a count that reads as the number
		// to give (Trevor, 2026-10-22).
		const strip = await walkTo(page, 'Card Counter');
		if (await paneIsSheet(page))
			await expect(strip.getByTestId('night-suggested')).toHaveText('Valid Information: (0)');
	}
);

// Trevor (2026-10-25): the Private Eye's step shows which Henchman it could see, and a Loner
// as a choice of Henchman.
test(
	'the Private Eye step lists each Henchman, and the Loner as a Henchman you pick',
	{ tag: '@rule-check' },
	async ({ page }) => {
		await startGame(page);
		for (const [seat, name] of [
			[1, 'Private Eye'],
			[2, 'Loner'],
			[3, 'Apothecary'],
			[4, 'Outlaw']
		] as const) {
			const sheet = await openSeat(page, seat);
			await sheet.getByRole('button', { name: 'Choose' }).first().tap();
			await page
				.getByRole('dialog', { name: `Character for Seat ${seat}` })
				.getByRole('button', { name, exact: true })
				.tap();
			await closeSheet(page);
		}
		const step = await openStep(page, 'Private Eye');
		const rows = step.getByTestId('learned-roles').getByRole('listitem');
		await expect(rows).toHaveCount(2);
		await expect(rows.first()).toContainText('Apothecary');
		await expect(rows.first()).toContainText('Seat 3');
		await expect(rows.first()).toContainText('any other player');
		const recluse = rows.nth(1);
		await expect(recluse).toContainText('Registers');
		// Nothing is shown until the Storyteller picks which Henchman the Loner is shown as: the
		// list is ringed, and Show to player opens it (Trevor, 2026-10-28: with the player drunk it
		// wasn't clear a character had to be picked first).
		const show = recluse.getByRole('button', { name: 'Show to player' });
		const shownAs = recluse.getByRole('combobox', { name: 'Shown as' });
		await expect(shownAs).toHaveAttribute('data-attention');
		// Tapping first scrolls the row into view, and a scroll closes an open list (Select).
		await show.scrollIntoViewIfNeeded();
		const baron = page.getByRole('option', { name: 'Railroad Tycoon' });
		await expect(async () => {
			if (!(await baron.isVisible())) await show.tap();
			await expect(baron).toBeVisible({ timeout: 1000 });
		}).toPass();
		await expect(page.locator('[data-testid="show-to-player"][open]')).toHaveCount(0);
		await baron.tap();
		await expect(shownAs).not.toHaveAttribute('data-attention');
		await show.tap();
		const shown = page.locator('[data-testid="show-to-player"][open]');
		await expect(shown).toContainText('Railroad Tycoon');
	}
);

// Trevor (2026-10-28): characters with no info generator get one, starting with one player's
// character. The Godparent learns a good Citizen or Outcast on the first night
//, one player, so no "any other player".
test(
	"the Godparent's first night step lists each good player's character",
	{ tag: '@rule-check' },
	async ({ page }) => {
		await startGame(page, 'Bad Blood');
		for (const [seat, name] of [
			[1, 'Godparent'],
			[2, 'Doctor'],
			[3, 'Cattle Rustler'],
			[4, 'Patient One']
		] as const) {
			const sheet = await openSeat(page, seat);
			await sheet.getByRole('button', { name: 'Choose' }).first().tap();
			await page
				.getByRole('dialog', { name: `Character for Seat ${seat}` })
				.getByRole('button', { name, exact: true })
				.tap();
			await closeSheet(page);
		}
		const step = await openStep(page, 'Godparent');
		const rows = step.getByTestId('learned-roles').getByRole('listitem');
		await expect(rows).toHaveCount(1);
		await expect(rows.first()).toContainText('Doctor');
		await expect(rows.first()).toContainText('Seat 2');
		await expect(rows.first()).not.toContainText('any other player');
	}
);

// Trevor (2026-10-28): the yes or no characters' answers, once the two players chosen are
// picked. Yes when either is the Beast.
test(
	"the Card Reader's step answers for the two players picked",
	{ tag: '@rule-check' },
	async ({ page }) => {
		await startGame(page);
		for (const [seat, name] of [
			[1, 'Card Reader'],
			[2, 'Card Counter'],
			[3, 'Outlaw'],
			[4, 'Deputy']
		] as const) {
			const sheet = await openSeat(page, seat);
			await sheet.getByRole('button', { name: 'Choose' }).first().tap();
			await page
				.getByRole('dialog', { name: `Character for Seat ${seat}` })
				.getByRole('button', { name, exact: true })
				.tap();
			await closeSheet(page);
		}
		// The step's text names the Card Reader as a badge that opens its sheet, under the
		// middle of the step on a phone: tap the step's name instead.
		await walkTo(page, 'Card Reader');
		await openWalkStep(page);
		const step = nightStep(page, 'Card Reader');
		const section = step.getByTestId('night-yes-no');
		const answers = section.getByRole('list', { name: 'Valid information' }).getByRole('listitem');
		await expect(answers).toHaveCount(0);
		// Tapping first scrolls the control into view, and a scroll closes an open list (Select).
		async function pick(label: string, seat: string) {
			const select = section.getByRole('combobox', { name: label });
			await select.scrollIntoViewIfNeeded();
			const option = page.getByRole('option', { name: new RegExp(`${seat}$`) });
			await expect(async () => {
				if (!(await option.isVisible())) await select.tap();
				await expect(option).toBeVisible({ timeout: 1000 });
			}).toPass();
			// The list is as wide as its seats, never cutting a name to "Se…" (Trevor, 2026-10-28).
			const badge = option.getByTestId('player-badge');
			await expect(badge).toHaveText(seat);
			expect(await badge.evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(true);
			await option.tap();
		}
		await expect(section.getByRole('combobox', { name: 'First player chosen' })).toHaveAttribute(
			'data-attention'
		);
		// Each drop-down on a line of its own, never side by side (Trevor, 2026-11-19).
		const firstBox = await section
			.getByRole('combobox', { name: 'First player chosen' })
			.boundingBox();
		const secondBox = await section
			.getByRole('combobox', { name: 'Second player chosen' })
			.boundingBox();
		expect(secondBox!.y).toBeGreaterThanOrEqual(firstBox!.y + firstBox!.height);
		await pick('First player chosen', 'Seat 2');
		await pick('Second player chosen', 'Seat 3');
		await expect(answers).toHaveCount(1);
		await expect(answers.first().locator('strong')).toHaveText('Yes');
		await pick('Second player chosen', 'Seat 4');
		await expect(answers.first().locator('strong')).toHaveText('No');
		// "None" at the top of the list puts the choice back to nothing chosen (Trevor, 2026-10-31).
		const second = section.getByRole('combobox', { name: 'Second player chosen' });
		const none = page.getByRole('option', { name: 'None', exact: true });
		await expect(async () => {
			if (!(await none.isVisible())) await second.tap();
			await expect(none).toBeVisible({ timeout: 1000 });
		}).toPass();
		await none.tap();
		await expect(answers).toHaveCount(0);
		await expect(second).toHaveAttribute('data-attention');
		await pick('Second player chosen', 'Seat 4');
		// The answer shows as the Yes/No info token (Trevor, 2026-10-28).
		await answers.first().getByRole('button', { name: 'Show to player' }).tap();
		await expect(page.locator('[data-testid="show-to-player"][open]')).toContainText('No');
	}
);

// Trevor (2026-10-27): on the first night the Cattle Rustler's step names every Outcast in
// play, ready to show on one card.
test(
	"the Cattle Rustler's first night step shows every Outcast in play",
	{ tag: '@rule-check' },
	async ({ page }) => {
		await startGame(page, 'Bad Blood');
		for (const [seat, name] of [
			[1, 'Cattle Rustler'],
			[2, 'Dynamiter'],
			[3, 'Duellist'],
			[4, 'Revenant']
		] as const) {
			const sheet = await openSeat(page, seat);
			await sheet.getByRole('button', { name: 'Choose' }).first().tap();
			await page
				.getByRole('dialog', { name: `Character for Seat ${seat}` })
				.getByRole('button', { name, exact: true })
				.tap();
			await closeSheet(page);
		}
		const strip = await walkTo(page, 'Cattle Rustler');
		// The phone's strip has the short line; beside the board the pane shows the whole step.
		if (await paneIsSheet(page))
			await expect(strip.getByTestId('night-suggested')).toHaveText(
				/^Valid Information:\s*Dynamiter\s*,\s*Duellist\s*$/
			);
		// Tapping the strip's text could open a glossary word's popover on phones.
		await openWalkStep(page);
		const step = nightStep(page, 'Cattle Rustler');
		const suggested = step.getByTestId('night-suggested');
		await expect(suggested.locator('.main > [data-character-id="dynamiter"]')).toBeVisible();
		await expect(suggested.locator('.main > [data-character-id="duellist"]')).toBeVisible();
		await page.screenshot({ path: `test-results/landboss-${test.info().project.name}.png` });
		await suggested.getByRole('button', { name: 'Show to player' }).tap();
		const shown = page.locator('[data-testid="show-to-player"][open]');
		await expect(shown).toContainText('Dynamiter');
		await expect(shown).toContainText('Duellist');
	}
);

// Trevor (2026-10-28): with no Outcasts in play, Show to player says "No Outsiders".
test(
	'the Cattle Rustler with no Outcasts in play is shown No Outcasts',
	{ tag: '@rule-check' },
	async ({ page }) => {
		await startGame(page, 'Bad Blood');
		for (const [seat, name] of [
			[1, 'Cattle Rustler'],
			[2, 'Card Sharp'],
			[3, 'Revenant']
		] as const) {
			const sheet = await openSeat(page, seat);
			await sheet.getByRole('button', { name: 'Choose' }).first().tap();
			await page
				.getByRole('dialog', { name: `Character for Seat ${seat}` })
				.getByRole('button', { name, exact: true })
				.tap();
			await closeSheet(page);
		}
		const strip = await walkTo(page, 'Cattle Rustler');
		if (await paneIsSheet(page))
			await expect(strip.getByTestId('night-suggested')).toHaveText(
				/^Valid Information:\s*None\s*$/
			);
		await openWalkStep(page);
		const suggested = nightStep(page, 'Cattle Rustler').getByTestId('night-suggested');
		await suggested.getByRole('button', { name: 'Show to player' }).tap();
		await expect(page.locator('[data-testid="show-to-player"][open]')).toContainText('No Outcasts');
	}
);

// Trevor (2026-10-26): with a Loner and a Hired Hand in play and the Bookkeeper's Outcast
// reminder on the Loner, the Loner row comes first and stands out; the Hired Hand stays as an
// alternative.
test('the Bookkeeper step puts the Outcast its reminder marks first, emphasised', async ({
	page
}) => {
	await startGame(page);
	for (const [seat, name] of [
		[1, 'Bookkeeper'],
		[2, 'Hired Hand'],
		[3, 'Loner'],
		[4, 'Outlaw']
	] as const) {
		const sheet = await openSeat(page, seat);
		await sheet.getByRole('button', { name: 'Choose' }).first().tap();
		await page
			.getByRole('dialog', { name: `Character for Seat ${seat}` })
			.getByRole('button', { name, exact: true })
			.tap();
		await closeSheet(page);
	}
	await putReminder(page, 'Outcast', 3);

	const strip = await walkTo(page, 'Bookkeeper');
	if (await paneIsSheet(page)) {
		const line = strip.getByTestId('night-suggested');
		await expect(line).toHaveText(/^Valid Information:\s*Loner\s*,\s*Hired Hand\s*$/);
		await expect(line.locator('.item.marked')).toHaveText('Loner');
	}

	const step = await openStep(page, 'Bookkeeper');
	const rows = step.getByTestId('learned-roles').getByRole('listitem');
	// Trevor (2026-10-27): with one marked, the other valid info folds under a caret.
	await expect(rows).toHaveCount(1);
	await expect(rows.first()).toHaveAttribute('data-marked', '');
	await expect(rows.first()).toContainText('Loner');
	await expect(rows.first()).toContainText('Marked');
	const others = step.getByRole('button', { name: 'Other valid information' });
	await expect(others).toHaveAttribute('aria-expanded', 'false');
	await expect(others.getByTestId('section-count')).toHaveText('1');
	await others.tap();
	await expect(rows).toHaveCount(2);
	await expect(rows.nth(1)).toContainText('Hired Hand');
	await expect(rows.nth(1)).not.toHaveAttribute('data-marked');
	await others.tap();
	await expect(rows).toHaveCount(1);
});

test('a number step offers the "Your number is" info token; a step icon opens its details', async ({
	page
}) => {
	await startGame(page);
	for (const [seat, name] of [
		[2, 'Card Counter'],
		[4, 'Outlaw']
	] as const) {
		const sheet = await openSeat(page, seat);
		await sheet.getByRole('button', { name: 'Choose' }).first().tap();
		await page
			.getByRole('dialog', { name: `Character for Seat ${seat}` })
			.getByRole('button', { name, exact: true })
			.tap();
		await closeSheet(page);
	}
	const shown = page.locator('[data-testid="show-to-player"][open]');
	// Over the step, whose modal dialog hides the rest of the page from the accessibility tree.
	const closeShown = async () => {
		await shown.locator('.close button').tap();
		await expect(shown).toHaveCount(0);
	};
	// The game's night text has the Card Counter give a finger signal (steps without one: night-steps.test.ts).
	const chef = await openStep(page, 'Card Counter');
	// The suggested 0 (no evil pair sits together) is shown from its own row.
	await chef
		.getByRole('list', { name: 'Valid information' })
		.getByRole('button', { name: 'Show to player' })
		.tap();
	await expect(shown.locator('h2.title')).toHaveText('Your number is');
	await expect(shown.locator('.detail')).toHaveText('0');
	// The number fills the space under the title, on one line (Trevor, 2026-10-30).
	const view = page.viewportSize()!;
	const digit = (await shown.locator('.detail').boundingBox())!;
	expect(digit.height).toBeGreaterThan(Math.min(view.width, view.height) * 0.3);
	expect(digit.x).toBeGreaterThanOrEqual(0);
	expect(digit.x + digit.width).toBeLessThanOrEqual(view.width);
	await closeShown();
	// Any other number from the step's own info token.
	const number = chef.getByTestId('step-number');
	await pickNumber(number, 'Your number is', 2);
	await number.getByRole('button', { name: 'Show to player' }).tap();
	await expect(shown.locator('.detail')).toHaveText('2');
	await closeShown();
	// The step's row opens the Card Counter's details from its ring, as every character row does.
	const details = page
		.getByRole('dialog', { name: 'Card Counter', exact: true })
		.filter({ has: page.getByTestId('own-summary') });
	await chef.getByRole('button', { name: 'About the Card Counter' }).tap();
	await expect(details).toBeVisible();
	await details.getByRole('button', { name: 'Close' }).tap();
	await expect(details).toHaveCount(0);
	await closeStep(page, chef);
	// And from the walk-through.
	const strip = await walkTo(page, 'Card Counter');
	await strip.getByRole('button', { name: 'About the Card Counter' }).tap();
	await expect(details).toBeVisible();
});

// Trevor (2026-11-18): the board's ⋯ menu became the pane, a nav with a sub-nav ("only game,
// players, and more"); Bluffs under Game, Settings and Report in the app's menu. History is
// Game's last view (Trevor, 2026-11-19: "that way we don't have to have ... in more").
test("the pane's subjects and views hold what the board's menu did", async ({ page }) => {
	await startGame(page);
	await expect(page.getByRole('button', { name: 'More', exact: true })).toHaveCount(0);
	const pane = await openPane(page);
	const tabs = (rail: string) =>
		pane.getByRole('tablist', { name: rail, exact: true }).getByRole('tab');
	const game = ['Day', 'Night', 'Votes', 'Bluffs', 'Script', 'History'];
	const players = [/^\s*Players/, /^\s*Chat/, 'Transcript', /^\s*Call/, 'Notes'];
	const more = ['Rulings', 'Seats', 'Sounds', 'Theme', 'Session'];
	if (await paneIsSheet(page)) {
		// On a phone the subjects are the bar's along the bottom, after Grim.
		const subjects = page.getByRole('tablist', { name: 'Game', exact: true }).getByRole('tab');
		await expect(subjects).toHaveText(['Grim', 'Game', /^Players/, 'More']);
		await expect(tabs('Game views')).toHaveText(game);
		await openPane(page, 'Notes');
		await expect(tabs('Players views')).toHaveText(players);
		await openPane(page, 'Seats');
		await expect(tabs('More views')).toHaveText(more);
	} else {
		// Beside the board one rail has them all (Trevor, 2026-12-22, "A: one side rail").
		await expect(tabs('Game')).toHaveText([...game, ...players, ...more]);
		await openPane(page, 'Seats');
	}
	// They fit across the pane, with no "More tabs" ⋯.
	await expect(pane.getByRole('button', { name: 'More tabs' })).toHaveCount(0);
	// Seats always shows its tools; a phone goes to the board to drag (Trevor, 2026-12-23).
	await expect(pane.getByTestId('pane-seats')).toBeVisible();
	const seats = await pane.getByTestId('pane-seats').getByRole('button').allTextContents();
	expect(seats.map((name) => name.trim()).filter(Boolean)).toEqual([
		...((await paneIsSheet(page)) ? ['Move seats on the board'] : []),
		'Distribute',
		'Add seat',
		'Count off',
		// It opens by itself for a game round a table (Trevor, 2026-12-23), here since 2026-12-28.
		'Space map',
		'Set up your space'
	]);
	// Turning the seats is only where they show: a phone's is in the board's bar (Trevor,
	// 2026-12-28: "users cannot see what they are rotating").
	await expect(pane.getByTestId('pane-seats').getByRole('button', { name: /^Rotate/ })).toHaveCount(
		(await paneIsSheet(page)) ? 0 : 2
	);
	await openPane(page, 'Session');
	// Game info only while the board hides the corner's script name.
	await expect(pane.getByTestId('pane-session')).toBeVisible();
	const session = await pane.getByTestId('pane-session').getByRole('button').allTextContents();
	expect(session.map((name) => name.trim()).join(' ')).toMatch(
		/^(Character selection )?Add rule Day and votes (Game info )?Who can come in End game$/
	);
	await closePane(page);
	// Submit feedback opens its window over the board (Trevor, 2026-10-20).
	await openFeedback(page);
	await expect(page.getByRole('dialog', { name: 'Feedback' })).toBeVisible();
});

test('a Beast bluff in play can still be chosen, after a confirm', async ({ page }) => {
	await startGame(page);
	const sheet = await openSeat(page, 1);
	await sheet.getByRole('button', { name: 'Choose' }).first().tap();
	await page
		.getByRole('dialog', { name: 'Character for Seat 1' })
		.getByRole('button', { name: 'Card Counter', exact: true })
		.tap();
	await closeSheet(page);
	await menu(page, 'Beast bluffs');
	await page.getByTestId('bluff-set').first().getByRole('button', { name: 'Choose' }).tap();
	// Hidden at first (Trevor, 2026-10-20); the toggle shows it.
	await page.getByText('Not in play only', { exact: true }).tap();
	// Marked as in play, never locked (the Storyteller can override anything).
	await page
		.getByRole('group', { name: 'Bluff characters' })
		.getByRole('button', { name: /^Card Counter/ })
		.tap();
	await page.getByRole('button', { name: 'Confirm' }).tap();
	const ask = page.getByRole('alertdialog', { name: 'Save bluffs that are in play?' });
	await expect(ask).toContainText('Card Counter');
	await ask.getByRole('button', { name: 'Confirm' }).tap();
	const set = page.getByTestId('bluff-set').first();
	await expect(set).toContainText('Card Counter');
	await expect(set).toContainText('In play: replace');
	// The warning sits right before the Bluff tag, not midway along the band (Trevor, 2026-12-23).
	const gap = await set.locator('[data-in-play] .band').evaluate((band) => {
		const rem = parseFloat(getComputedStyle(document.documentElement).fontSize);
		const note = band.querySelector('.note')!.getBoundingClientRect();
		const tag = band.querySelector('[data-testid="bluff-tag"]')!.getBoundingClientRect();
		return (tag.left - note.right) / rem;
	});
	expect(gap).toBeGreaterThanOrEqual(0);
	expect(gap).toBeLessThan(1);
});

test(
	'Run Night Order skips dead players, except an ability set off by dying tonight',
	{ tag: '@rule-check' },
	async ({ page }) => {
		await startGame(page);
		const seats = [
			[1, 'Barkeep', false],
			[2, 'Piano Player', true],
			[3, 'Telegraph Operator', true]
		] as const;
		for (const [seat, name] of seats) {
			const sheet = await openSeat(page, seat);
			await sheet.getByRole('button', { name: 'Choose' }).first().tap();
			await page
				.getByRole('dialog', { name: `Character for Seat ${seat}` })
				.getByRole('button', { name, exact: true })
				.tap();
			await closeSheet(page);
		}
		// The first night ends; the Piano Player is executed on Day 1 and the Beast kills the
		// Telegraph Operator tonight. An execution would not wake them: the Telegraph Operator wakes only on
		// dying at night.
		const first = await walkTo(page, 'Dusk');
		await first.getByRole('button', { name: 'Next step' }).tap();
		await endNight(page);
		await page.keyboard.press('Escape');
		for (const [seat, , dies] of seats) {
			const sheet = await openSeat(page, seat);
			if (dies) {
				await sheet.getByRole('combobox', { name: 'Status: Alive' }).tap();
				await page
					.getByRole('listbox')
					.getByRole('option', { name: seat === 2 ? 'Executed' : 'The Beast' })
					.tap();
				// During the day, Executed asks as the day's Execution does (Trevor, 2026-10-23),
				// and its Confirm ends the day.
				const ask = page.getByRole('alertdialog', { name: 'End the day?' });
				if (seat === 2) {
					await expect(ask.getByRole('combobox', { name: 'Execution' })).toContainText('Seat 2');
					await ask.getByRole('button', { name: 'Confirm', exact: true }).tap();
					continue;
				}
				await expect(
					sheet.getByRole('combobox', { name: 'Status: Dead: The Beast' })
				).toBeVisible();
			}
			await closeSheet(page);
		}
		// Trevor (2026-10-18): "If character is dead do not show them in assisted night order."
		// The Telegraph Operator still wakes on the night they die
		//.
		const strip = walkThrough(page);
		const names: string[] = [];
		for (let i = 0; i < 12; i++) {
			names.push((await strip.locator('[data-walk-name]').textContent()) ?? '');
			const next = strip.getByRole('button', { name: 'Next step' });
			// The last step; End night ends the night (Trevor, 2026-10-18).
			if (await lastStep(strip)) break;
			await next.tap();
		}
		expect(names).toContain('Telegraph Operator');
		expect(names).not.toContain('Piano Player');
	}
);

test("a game mode is named where the script's name is, apart from it", async ({ page }) => {
	await addGameModes(page);
	await startGame(page);
	await expect(page.getByTestId('game-mode')).toHaveCount(0);
	// Started in Sushi Buffet (the game modes thread keeps the mode beside the game).
	const gameId = page.url().split('/').pop()!;
	await page.evaluate(
		(id) =>
			localStorage.setItem(
				`grim-games:game-mode:v4:${id}`,
				JSON.stringify({
					modeId: 'sushi-buffet',
					stacked: [],
					restrictions: { banned: [], allowed: [] }
				})
			),
		gameId
	);
	await page.reload();
	// Trevor (2026-10-18): different text and styling for alternative game modes.
	await expect(page.getByTestId('game-mode')).toHaveText('Sushi Buffet');
	// The mode follows the script's name; the game's name is on the same line.
	await expect(page.getByTestId('script-title')).toContainText(/First Round\s*Sushi Buffet/);
	await expect(page.getByTestId('board-game')).toHaveText('Last Orders');
});

test('the script name keeps clear of every seat, and a town names its mode once', async ({
	page
}) => {
	// Trevor (2026-10-18, phone screenshot): the name ran into Seat 4's name in the corner.
	// Four games in one test: give it the time, and let each board settle before measuring.
	test.slow();
	const overlaps = (a: Box, b: Box) =>
		a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.height && b.y < a.y + a.height;
	type Box = { x: number; y: number; width: number; height: number };
	// A mode named like the start of the script, as a town's script is ("Two Towns and a
	// Powder Keg 1"), so the name says it once.
	const trouble = {
		format: 2,
		id: 'trouble',
		name: 'Trouble',
		games: [{ id: 'wildheart-last-orders', version: GAME_VERSION }],
		sources: [{ title: 'Our group', url: 'https://example.com/trouble' }],
		setup: {
			pool: { kind: 'all-characters' },
			restricted: { banned: [] },
			assignment: {
				kind: 'choose-own',
				when: 'first-night',
				reconsider: false,
				instructions: 'Each player chooses a character of the type they were dealt.'
			}
		}
	};
	for (const players of [5, 9, 12, 15]) {
		await page.goto('/new-game');
		await page.evaluate((mode) => {
			localStorage.setItem('grim-games:custom-modes:v1', JSON.stringify([mode]));
		}, trouble);
		await page.reload();
		await chooseScript(page, 'First Round');
		await page.getByRole('button', { name: 'Create game' }).tap();
		await expect(page).toHaveURL(/\/game\/[\w-]+\/setup$/);
		const count = page.getByTestId('player-count');
		await setPlayers(page, players);
		await expect(count).toContainText(String(players));
		await toBoard(page);
		await expect(page.getByTestId('seat')).toHaveCount(players);
		const gameId = page.url().split('/').pop()!;
		await page.evaluate(
			(id) =>
				localStorage.setItem(
					`grim-games:game-mode:v4:${id}`,
					JSON.stringify({
						modeId: 'trouble',
						stacked: [],
						restrictions: { banned: [], allowed: [] }
					})
				),
			gameId
		);
		await page.reload();
		const corner = page.getByTestId('script-title');
		await expect(corner).toBeVisible({ timeout: 15_000 });
		await expect(page.getByTestId('game-mode')).toHaveText('Trouble');
		await expect(corner).not.toContainText(/Trouble.*Trouble/);
		const clashes = async () => {
			const box = (await corner.boundingBox())!;
			let count = 0;
			for (const seat of await page.getByTestId('seat').all()) {
				// The token itself: its slot has a --u of room either side.
				const slot = (await seat.boundingBox())!;
				const token = { ...slot, x: slot.x + (slot.width - slot.height) / 2, width: slot.height };
				if (overlaps(box, token)) count++;
			}
			for (const name of await page.getByText(/^Seat \d+$/).all())
				if (overlaps(box, (await name.boundingBox())!)) count++;
			return count;
		};
		await expect.poll(clashes).toBe(0);
	}
});

test('a reminder in hand marks its source seat, the seats it fits, or both', async ({ page }) => {
	await startGame(page);
	const sheet = await openSeat(page, 1);
	await sheet.getByRole('button', { name: 'Choose' }).first().tap();
	await page
		.getByRole('dialog', { name: 'Character for Seat 1' })
		.getByRole('button', { name: 'Apothecary', exact: true })
		.tap();
	await closeSheet(page);
	const all = page.getByRole('list', { name: 'Reminder bank' });
	const token = all.getByRole('button', { name: 'Poisoned reminder' });
	const box = (await token.boundingBox())!;
	const board = (await page.locator('.board').boundingBox())!;
	await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
	await page.mouse.down();
	await page.mouse.move(box.x + box.width / 2, box.y - box.height, { steps: 4 });
	await page.mouse.move(board.x + board.width / 2, board.y + board.height / 2, { steps: 6 });
	// Trevor (2026-10-18): a ring on the Apothecary's seat, a glow on each seat it may go on.
	const seats = page.getByTestId('seat');
	await expect(seats.first()).toHaveAttribute('data-role', /^(source|both)$/);
	for (const seat of (await seats.all()).slice(1))
		await expect(seat).toHaveAttribute('data-role', 'target');
	await page.mouse.up();
	await expect(page.locator('[data-testid="seat"][data-role]')).toHaveCount(0);
});

test('the bank button starts the game, ends each night and day, and resumes a stopped night', async ({
	page
}) => {
	await trackSaves(page);
	await page.goto('/new-game');
	await chooseScript(page, 'First Round');
	await page.getByRole('button', { name: 'Create game' }).tap();
	await expect(page).toHaveURL(/\/game\/[\w-]+\/setup$/);
	await setPlayers(page, 7);
	await toBoard(page);
	const board = page.url();
	// Always in place, so the bank never moves: Set up until the tokens are handed out
	// (Trevor, 2026-10-19), then Start game.
	const bank = page.getByRole('list', { name: 'Reminder bank' }).locator('..');
	const button = (name: string) => bank.getByRole('button', { name, exact: true });
	const start = button('Start game');
	const run = button('Run Night Order');
	const end = button('End night');
	const endDay = button('Execution');
	await expect(button('Set up')).toBeEnabled();
	await expect(start).toHaveCount(0);
	await page.goto(`${new URL(board).pathname}/setup`);
	await openBagStep(page, 'Characters');
	for (const name of [
		'Barkeep',
		'Piano Player',
		'Deputy',
		'Card Counter',
		'Card Reader',
		'Apothecary',
		'Outlaw'
	])
		await page.getByRole('button', { name, exact: true }).first().tap();
	await buildBag(page);
	for (let n = 1; n <= 7; n++) {
		await page.getByRole('button', { name: `Tile ${n}`, exact: true }).tap();
		await page.getByRole('button', { name: 'Confirm' }).tap();
	}
	await savesSettled(page);
	await page.goto(board);
	await expect(page.getByTestId('seat')).toHaveCount(7);
	// The Card Reader's Red Herring isn't placed, so Start game asks first (Trevor, 2026-10-20).
	const begin = async () => {
		await start.tap();
		await page
			.getByRole('alertdialog', { name: 'Start the game?' })
			.getByRole('button', { name: 'Confirm', exact: true })
			.tap();
	};
	// Trevor (2026-10-19): Start game before the first night.
	await begin();
	const strip = walkThrough(page);
	await expect(strip).toBeVisible();
	// While a night runs it is End night, in the same place (Trevor, 2026-10-18).
	await expect(start).toHaveCount(0);
	await expect(end).toBeEnabled();
	// Only a phone's strip can be closed: beside the board the pane keeps the night.
	if (await paneIsSheet(page)) {
		// Stopped before anything is done, it is Start game again.
		await strip.getByRole('button', { name: 'Stop the walk-through' }).tap();
		await begin();
		// Stopped mid-night, Run night picks the walk-through up again, past the steps done.
		await strip.getByRole('button', { name: 'Next step' }).tap();
		await strip.getByRole('button', { name: 'Stop the walk-through' }).tap();
		await run.tap();
		await expect(strip).toHaveAttribute('data-step', '2');
	}
	await end.tap();
	await page
		.getByRole('alertdialog', { name: 'End the night?' })
		.getByRole('button', { name: 'Confirm', exact: true })
		.tap();
	await expect(page.getByTestId('pane-day')).toBeVisible();
	await page.keyboard.press('Escape');
	// The day: Execution, which asks who was executed, then starts the next night (Trevor,
	// 2026-10-19; 2026-10-22).
	await expect(run).toHaveCount(0);
	await endDay.tap();
	await chooseExecution(page);
	await expect(strip).toBeVisible();
	await leaveChecklist(page);
	// The night starts on Dusk, though End day has ticked it (Trevor, 2026-10-20).
	await expect(strip.locator('[data-walk-name]')).toHaveText('Dusk');
	await expect(strip).toHaveAttribute('data-step', '1');
	// Dusk has no number: the count is the one on the tokens' leaves (Trevor, 2026-11-04).
	await expect(strip.locator('.count')).toHaveCount(0);

	// With "Open the day after End night" off, set in Settings from the confirm's ⋯, the
	// Storyteller stays on the grimoire (Trevor, 2026-10-18; 2026-10-30).
	await strip.getByRole('button', { name: 'Next step' }).tap();
	await end.tap();
	const confirm = page.getByRole('alertdialog', { name: 'End the night?' });
	const settings = await aidInSettings(page, confirm, 'Open the day after End night');
	const dayAfter = settings.getByRole('checkbox', { name: 'Open the day after End night' });
	await expect(dayAfter).toBeChecked();
	await settings.getByText('Open the day after End night', { exact: true }).tap();
	await expect(dayAfter).not.toBeChecked();
	await closeSettings(settings);
	await confirm.getByRole('button', { name: 'Confirm', exact: true }).tap();
	await expect(confirm).toHaveCount(0);
	// Beside the board the pane is always there, and turns to its Day tab.
	if (await paneIsSheet(page)) await expect(page.getByTestId('pane-day')).toHaveCount(0);
	await expect(endDay).toBeEnabled();
});

// A living player, different to last
// night (Trevor, 2026-10-23: last night's player is not suggested again, but can be chosen).
test(
	"the Crooked Judge's token is not suggested on last night's player",
	{ tag: '@rule-check' },
	async ({ page }) => {
		await startGame(page, 'Bad Blood');
		const first = await openSeat(page, 1);
		await first.getByRole('button', { name: 'Choose' }).first().tap();
		await page
			.getByRole('dialog', { name: 'Character for Seat 1' })
			.getByRole('button', { name: 'Crooked Judge', exact: true })
			.tap();
		await closeSheet(page);
		await walkTo(page, 'Dusk');

		// Night 1: the Crooked Judge chooses Seat 2. A tap holds the bank's token, fading the
		// seats it doesn't usually go on.
		const row = (seat: number) => boardSeat(page, seat);
		const choose = async () => (await binToken(page, 'Survives Execution')).tap();
		await choose();
		await expect(row(2)).not.toHaveAttribute('data-misfit');
		await row(2).tap();
		await closeBin(page);
		await endNight(page);
		await expect(page.getByTestId('pane-day')).toBeVisible();
		await page.keyboard.press('Escape');

		// Night 2: the token comes off Seat 2, which is then marked as not a usual place for it.
		await page
			.locator('.chip-slot[data-seat="2"]')
			.getByRole('button', { name: 'Survives Execution reminder' })
			.tap();
		await heldAction(page, 'Remove reminder');
		await choose();
		await expect(row(2)).toHaveAttribute('data-misfit');
		await expect(row(3)).not.toHaveAttribute('data-misfit');
		// Warn, never lock: placed on Seat 2 anyway, with a note saying why.
		await row(2).tap();
		await expect(page.getByText(/the ability says different to last night/)).toBeVisible();
	}
);

// The Henchman shown is another player; the
// other player shown may be the Private Eye (Trevor, 2026-10-18).
test("the Private Eye's own seat fits its Wrong; its Henchman is marked and warns if placed", async ({
	page
}) => {
	await startGame(page);
	const sheet = await openSeat(page, 1);
	await sheet.getByRole('button', { name: 'Choose' }).first().tap();
	await page
		.getByRole('dialog', { name: 'Character for Seat 1' })
		.getByRole('button', { name: 'Private Eye', exact: true })
		.tap();
	await closeSheet(page);
	// Setup tokens: a tap holds each, fading the seats it doesn't usually go on.
	const ownSeat = boardSeat(page, 1);
	const choose = async (label: string) => (await binToken(page, label)).tap();
	await choose('Wrong');
	await expect(ownSeat).not.toHaveAttribute('data-misfit');
	// Escape puts it down.
	await page.keyboard.press('Escape');
	await expect(inHand(page)).toBeHidden();
	await choose('Henchman');
	await expect(ownSeat).toHaveAttribute('data-misfit');
	// Warn, never lock: it is still placed, with a note saying why.
	await ownSeat.tap();
	await expect(seatLabelled(page, 'Seat 1: no name, Private Eye, 1 reminder')).toBeAttached();
	// The Private Eye is no Henchman, so its Henchman never fits its own seat (Trevor, 2026-10-23:
	// no rule about self is needed).
	await expect(page.getByText(/the character type is not one it goes on/)).toBeVisible();
});

test('Join game names a game’s alternative mode beside its script', async ({ page }) => {
	await addGameModes(page);
	await startGame(page);
	const plain = new URL(page.url()).pathname;
	await startGame(page, 'Loose Talk');
	// Started in Sushi Buffet, as the game modes feature records it (game-mode-store).
	const gameId = new URL(page.url()).pathname.split('/').pop()!;
	await page.evaluate(
		(id) =>
			localStorage.setItem(
				`grim-games:game-mode:v4:${id}`,
				JSON.stringify({
					modeId: 'sushi-buffet',
					stacked: [],
					restrictions: { banned: [], allowed: [] }
				})
			),
		gameId
	);
	await page.goto('/join-game');
	const saved = page.getByRole('region', { name: 'Saved games' });
	await expect(saved.getByRole('link', { name: /Loose Talk · Sushi Buffet/ })).toBeVisible();
	// A standard game shows nothing extra.
	await expect(saved.locator(`a[href$="${plain}"]`).getByTestId('game-mode')).toHaveCount(0);
});

// Trevor (2026-10-30): a tap holds a bank token instead of listing seats; the seat tapped
// next gets it, and its pill's ⋯ has its details and actions.
test('a tapped bank token is held until a seat is tapped, or put down', async ({
	page
}, testInfo) => {
	await startGame(page);
	const sheet = await openSeat(page, 1);
	await sheet.getByRole('button', { name: 'Choose' }).first().tap();
	await page
		.getByRole('dialog', { name: 'Character for Seat 1' })
		.getByRole('button', { name: 'Apothecary', exact: true })
		.tap();
	await closeSheet(page);
	const poisoned = page
		.getByRole('list', { name: 'Reminder bank' })
		.getByRole('button', { name: 'Poisoned reminder' });
	// Tapped again, or ×, it is put down; nothing opens.
	await poisoned.tap();
	await expect(inHand(page)).toBeVisible();
	await expect(page.getByRole('dialog')).toHaveCount(0);
	await poisoned.tap();
	await expect(inHand(page)).toBeHidden();
	await poisoned.tap();
	await inHand(page).getByRole('button', { name: 'Put down' }).tap();
	await expect(inHand(page)).toBeHidden();
	// A tap on the open board puts it down too, and opens nothing there.
	await poisoned.tap();
	const board = (await page.locator('.board').boundingBox())!;
	await page.touchscreen.tap(board.x + board.width / 2, board.y + board.height * 0.45);
	await expect(inHand(page)).toBeHidden();
	await expect(page.getByRole('dialog')).toHaveCount(0);
	// A right-click holds it with its ⋯ open; About shows the ability it comes from.
	await poisoned.click({ button: 'right' });
	await expect(page.getByRole('menuitem', { name: 'Duplicate reminder' })).toBeVisible();
	await page.screenshot({ path: testInfo.outputPath('held-token-menu.png') });
	await expect(page.getByRole('menuitem', { name: 'About this reminder' })).toHaveCount(0);
	await page.keyboard.press('Escape');
	await inHand(page).getByRole('button', { name: 'About this reminder' }).tap();
	const about = page.getByRole('dialog', { name: 'Poisoned' });
	await expect(about).not.toContainText('From');
	// Its character as the Script tab shows it: the ring row, whose ring opens the character's
	// page (Trevor, 2026-10-30); no line left under it.
	await expect(about.locator('.ring-row')).toContainText('They are poisoned');
	await about.getByRole('button', { name: 'About the Apothecary' }).tap();
	const page2 = page.getByRole('dialog', { name: 'Apothecary' });
	await expect(page2).toBeVisible();
	await page2.getByRole('button', { name: 'Close' }).tap();
	await expect(page2).toBeHidden();
	await about.getByRole('button', { name: 'Close' }).tap();
	// Still in hand: the seat tapped next gets it, without opening its sheet.
	await boardSeat(page, 2).tap();
	await expect(inHand(page)).toBeHidden();
	await expect(seatLabelled(page, 'Seat 2: no name, no character, 1 reminder')).toBeAttached();
	await expect(page.getByRole('dialog')).toHaveCount(0);
});

test("a reminder's ⋯ duplicates it into the bank, from the board or the bank", async ({ page }) => {
	// Two seats and a placed reminder take most of the default 30 s on a slow runner.
	test.slow();
	await startGame(page);
	const sheet = await openSeat(page, 1);
	await sheet.getByRole('button', { name: 'Choose' }).first().tap();
	await page
		.getByRole('dialog', { name: 'Character for Seat 1' })
		.getByRole('button', { name: 'Apothecary', exact: true })
		.tap();
	await closeSheet(page);
	await putReminder(page, 'Poisoned', 1);
	// A second Apothecary: the game gives two Poisoned tokens, one still in the bank.
	const second = await openSeat(page, 2);
	await second.getByRole('button', { name: 'Choose' }).first().tap();
	await page
		.getByRole('dialog', { name: 'Character for Seat 2' })
		.getByRole('button', { name: 'Apothecary', exact: true })
		.tap();
	await closeSheet(page);
	const inBank = page
		.getByRole('list', { name: 'Reminder bank' })
		.getByRole('button', { name: 'Poisoned reminder' });
	await expect(inBank).toHaveCount(1);

	const onSeat = page.locator('.chip-slot[data-seat="1"]');
	await onSeat.getByRole('button', { name: 'Poisoned reminder' }).tap();
	// A menu row, not a button (Trevor, 2026-10-30).
	await page.getByRole('button', { name: 'More reminder actions' }).tap();
	await page.getByRole('menuitem', { name: 'Duplicate reminder' }).tap();
	// Trevor (2026-10-18): allowed, but more than the game gives, so it says so. The copy lands
	// in the bank, not on the board (Trevor, 2026-10-20).
	await expect(page.getByText(/More copies of this reminder than the game gives/)).toBeVisible();
	await expect(onSeat).toHaveCount(1);
	await expect(inBank).toHaveCount(2);
	// The copy is marked in the bank as it is on the board (Trevor, 2026-10-22).
	const bankExtras = page.locator('[aria-label="Reminder bank"] li[data-extra]');
	await expect(bankExtras).toHaveCount(1);
	await expect(bankExtras.getByRole('button', { name: 'Poisoned reminder' })).toHaveCount(1);
	// From the bank too, in the held token's ⋯ (Trevor, 2026-10-30).
	await inBank.first().tap();
	await heldAction(page, 'Duplicate reminder');
	await expect(inHand(page)).toBeHidden();
	await expect(inBank).toHaveCount(3);
	await expect(bankExtras).toHaveCount(2);
	// A copy in the bank is removed from its ⋯, as on the board (Trevor, 2026-10-24); the
	// game's own token has no such row.
	await inBank.first().tap();
	await inHand(page).getByRole('button', { name: 'More reminder actions' }).tap();
	// The menu is open first, or the Escape puts the token down instead of closing it.
	await expect(page.getByRole('menuitem', { name: 'Duplicate reminder' })).toBeVisible();
	await expect(page.getByRole('menuitem', { name: 'Remove copy' })).toHaveCount(0);
	await page.keyboard.press('Escape');
	await expect(page.getByRole('menuitem', { name: 'Duplicate reminder' })).toBeHidden();
	await inHand(page).getByRole('button', { name: 'Put down' }).tap();
	await expect(inHand(page)).toBeHidden();
	await bankExtras.getByRole('button', { name: 'Poisoned reminder' }).first().tap();
	await heldAction(page, 'Remove copy');
	await expect(inHand(page)).toBeHidden();
	await expect(inBank).toHaveCount(2);
	await expect(bankExtras).toHaveCount(1);
	// Placed, an added copy is marked as more than the game gives.
	for (let n = 0; n < 2; n++) await tapToSeat(page, inBank.first(), 2);
	await expect(inBank).toHaveCount(0);
	await expect(page.locator('.chip-slot[data-extra]')).toHaveCount(1);
});

test('"+ New token" makes a reusable ∞ token whose copies carry its look', async ({ page }) => {
	// Plan B9 (Trevor, 2026-10-23: "Tokens only").
	await startGame(page);
	const bank = page.getByRole('list', { name: 'Reminder bank' });
	await bank.getByRole('button', { name: 'New token' }).tap();
	const text = page.getByTestId('reminder-note');
	await text.fill('Red herring');
	await pickLook(page, 'Star');
	await pickLook(page, 'Red');
	await confirmToken(page);
	await expect(text).toBeHidden();
	// Confirmed, it is in hand (Trevor, 2026-11-10, option B).
	await inHand(page).getByRole('button', { name: 'Put down' }).tap();
	const token = bank.getByRole('button', { name: 'Generic reminder: Red herring' });
	await expect(token.locator('[data-symbol^="ph:"]')).toBeAttached();
	// "+ New token" stays last, after the plain ∞ and the new token.
	await expect(bank.locator('> li').last().getByRole('button')).toHaveAccessibleName('New token');

	// A copy goes on a seat with the token's look; the token stays in the bank.
	await tapToSeat(page, token, 1);
	const placed = page.locator(
		'[data-testid="board-reminder"][aria-label="Generic reminder: Red herring"]'
	);
	await expect(placed).toHaveCount(2);
	await expect(placed.first().locator('[data-symbol^="ph:"]')).toBeAttached();
	await expect(token).toHaveCount(1);

	// Saved with the game.
	await page.reload();
	await expect(token).toHaveCount(1);

	// Edited from its ✎: the copy already placed keeps its words.
	await token.tap();
	await heldAction(page, 'Edit token');
	await text.fill('Changed');
	await text.press('Enter');
	await expect(text).toBeHidden();
	const changed = bank.getByRole('button', { name: 'Generic reminder: Changed' });
	await expect(changed).toHaveCount(1);
	await expect(placed).toHaveCount(1);

	// The red trash takes it out of the bank; the copy on the seat, changed since, stays.
	await changed.tap();
	await heldAction(page, 'Delete token');
	await page
		.getByRole('alertdialog', { name: 'Delete token' })
		.getByRole('button', { name: 'Confirm' })
		.tap();
	await expect(changed).toHaveCount(0);
	await expect(placed).toHaveCount(1);
});

test('an ∞ token is edited beside a live preview of it', async ({ page }, testInfo) => {
	// Trevor (2026-11-10, option B Tabs): a small preview beside the text, so everything fits
	// one phone screen with the keyboard up.
	await startGame(page);
	const bank = page.getByRole('list', { name: 'Reminder bank' });
	await bank.getByRole('button', { name: 'New token' }).tap();
	const dialog = page.getByRole('dialog', { name: /token/ });
	const preview = dialog.getByTestId('generic-token-preview');
	const previewBox = (await preview.boundingBox())!;
	const textBox = (await page.getByTestId('reminder-note').boundingBox())!;
	expect(previewBox.x + previewBox.width).toBeLessThanOrEqual(textBox.x);

	// Each change shows at once, the text while it is typed, before Enter saves it.
	const token = preview.getByTestId('board-reminder');
	await expect(token).toHaveAttribute('aria-label', 'Generic reminder');
	await page.getByTestId('reminder-note').fill('Red herring');
	await expect(token).toHaveAttribute('aria-label', 'Generic reminder: Red herring');
	await pickLook(page, 'Star');
	await expect(token.locator('[data-symbol="ph:star"]')).toBeAttached();
	await page.getByText('Filled symbol', { exact: true }).tap();
	await expect(token.locator('[data-icon="ph:star-fill"] svg')).toBeAttached();
	// Picking a symbol kept the words typed before it.
	await expect(page.getByTestId('reminder-note')).toHaveValue('Red herring');
	await expect(token).toHaveAttribute('aria-label', 'Generic reminder: Red herring');
	await page.screenshot({ path: testInfo.outputPath('generic-token-editor.png') });
});

test('an ∞ token can have a filled symbol, and copying one is not unusual', async ({ page }) => {
	// Trevor (2026-10-23): fill is set on each ∞ token, a filled icon is drawn, and an ∞ token
	// has no "Uncommon" warning when copied.
	await startGame(page);
	const bank = page.getByRole('list', { name: 'Reminder bank' });
	await bank.getByRole('button', { name: 'New token' }).tap();
	const filled = page.getByRole('checkbox', { name: 'Filled symbol' });
	const fillLabel = page.getByText('Filled symbol', { exact: true });
	// Only for an icon symbol, like its colour.
	await expect(filled).toBeDisabled();
	await pickLook(page, 'Star');
	await fillLabel.tap();
	await expect(filled).toBeChecked();
	await confirmToken(page);
	await expect(fillLabel).toBeHidden();
	await inHand(page).getByRole('button', { name: 'Put down' }).tap();
	const token = bank.getByRole('button', { name: 'Generic reminder' }).filter({
		has: page.locator('[data-symbol="ph:star"]')
	});
	// Drawn, not an empty box.
	await expect(token.locator('[data-icon="ph:star-fill"] svg')).toBeAttached();

	// A copy on a seat starts filled; its own sheet draws it as an outline again.
	await tapToSeat(page, token, 1);
	const placed = page
		.locator('.chip-slot[data-seat="1"]')
		.getByTestId('board-reminder')
		.filter({
			has: page.locator('[data-symbol="ph:star"]')
		});
	await expect(placed.locator('[data-icon="ph:star-fill"] svg')).toBeAttached();
	await placed.tap();
	await inHand(page).getByRole('button', { name: 'About this reminder' }).tap();
	await fillLabel.tap();
	await expect(filled).not.toBeChecked();
	await page.keyboard.press('Escape');
	await expect(placed.locator('[data-icon="ph:star-fill"]')).toHaveCount(0);
	await expect(placed.locator('[data-icon^="ph:star"] svg')).toBeAttached();
	// The bank's token stays filled.
	await expect(token.locator('[data-icon="ph:star-fill"]')).toBeAttached();

	// Duplicating an ∞ reminder gives no "Uncommon" warning.
	await inHand(page).getByRole('button', { name: 'More reminder actions' }).tap();
	await page.getByRole('menuitem', { name: 'Duplicate reminder' }).tap();
	await expect(page.getByText('Uncommon', { exact: true })).toHaveCount(0);
});

test('the generic ∞ reminder is always in the bank and can carry a few words', async ({ page }) => {
	await startGame(page);
	const bank = page.getByRole('list', { name: 'Reminder bank' });
	// Last in the bank, whatever is in play (Trevor, 2026-10-18), before "+ New token" (plan B9).
	await expect(bank.locator('> li').last().getByRole('button')).toHaveAccessibleName('New token');
	await expect(bank.locator('> li').nth(-3).getByTestId('board-reminder')).toHaveAttribute(
		'aria-label',
		'Generic reminder'
	);
	// Captioned ∞ above its cell, like the bank's other stretches (Trevor, 2026-10-19).
	const caption = page.getByTestId('bank-generic');
	await expect(caption).toHaveText('∞');
	const cell = (await bank.getByRole('button', { name: 'Generic reminder' }).boundingBox())!;
	const mark = (await caption.boundingBox())!;
	expect(mark.y + mark.height).toBeLessThanOrEqual(cell.y + 1);
	// From the stretch's line, as the other captions are, so over the cell's start.
	expect(mark.x).toBeLessThan(cell.x + cell.width / 2);
	expect(mark.x + mark.width).toBeGreaterThan(cell.x);
	await tapToSeat(page, bank.getByRole('button', { name: 'Generic reminder' }), 1);
	await expect(seatLabelled(page, 'Seat 1: no name, no character, 1 reminder')).toBeAttached();
	// Placing one never uses it up.
	await expect(bank.getByRole('button', { name: 'Generic reminder' })).toHaveCount(1);

	const sheet = await openSeat(page, 1);
	await sheet.getByRole('button', { name: 'Actions for ∞' }).tap();
	const text = page.getByTestId('reminder-note');
	await text.fill('Chose Sam');
	await text.press('Enter');
	// Its own symbol (Trevor, 2026-10-19: chosen per token); none by default.
	await pickLook(page, 'Owl');
	// Its symbol's colour (Trevor, 2026-10-20: per token): only under Symbols (Trevor,
	// 2026-11-10), and an emoji keeps its own colours, so it waits for an icon symbol.
	const colour = page.getByRole('radio', { name: 'Red', exact: true });
	await expect(colour).toBeHidden();
	await page.getByRole('tab', { name: 'Symbols', exact: true }).tap();
	await expect(colour).toBeDisabled();
	await page.keyboard.press('Escape');
	await closeSheet(page);
	// On the board: its actions' title shows the same token while open.
	const placed = page.locator(
		'.chip-slot > [data-testid="board-reminder"][aria-label="Generic reminder: Chose Sam"]'
	);
	await expect(placed).toHaveCount(1);
	// Look C: the chosen symbol in the middle; the bank's stays blank.
	await expect(placed.locator('[data-symbol="🦉"]')).toBeVisible();
	const blank = bank.getByRole('button', { name: 'Generic reminder' });
	await expect(blank.locator('[data-symbol]')).toHaveCount(0);
	// The dashed ring inside the rim only while the token is empty; once it carries a symbol
	// the rim's colour says enough (Trevor, 2026-10-19).
	const ring = (el: Element) => getComputedStyle(el, '::before').borderStyle;
	expect(await blank.evaluate(ring)).toBe('dashed');
	expect(await placed.evaluate(ring)).not.toBe('dashed');
	// A rim round the token and its words, like every other reminder (Trevor, 2026-10-19).
	const colours = await placed.evaluate((el) => {
		const css = getComputedStyle(el);
		const label = el.querySelector('.label');
		return {
			rim: css.borderTopColor,
			face: css.backgroundColor,
			band: label ? getComputedStyle(label).boxShadow : ''
		};
	});
	expect(colours.rim).not.toBe(colours.face);
	expect(colours.band).toContain(colours.rim);

	// An icon symbol takes a colour from the theme's own, and tapping it again its ink.
	await openSeat(page, 1);
	await page.getByRole('button', { name: 'Actions for Chose Sam' }).tap();
	await pickLook(page, 'Star');
	const icon = placed.locator('[data-symbol^="ph:"]');
	await expect(icon).toBeAttached();
	const ink = await icon.evaluate((el) => getComputedStyle(el).color);
	await expect(colour).toBeEnabled();
	await pickLook(page, 'Red');
	const evil = await page.evaluate(() => {
		const probe = document.createElement('span');
		probe.style.color = 'var(--evil)';
		document.body.append(probe);
		const value = getComputedStyle(probe).color;
		probe.remove();
		return value;
	});
	await expect(icon).toHaveCSS('color', evil);
	// Red again gives it back its ink (Trevor, 2026-11-10: no Default, tap to clear).
	await pickLook(page, 'Red');
	await expect(icon).toHaveCSS('color', ink);
	// Star again takes the symbol off.
	await pickLook(page, 'Star');
	await expect(placed.locator('[data-symbol]')).toHaveCount(0);
	await expect(colour).toBeDisabled();
});

// Closing a step opened from the walk-through must not crash the dialog (Grimoire board,
// 2026-10-18). The tap once opened a glossary word in the strip's text as well, and closing
// the step closed that popover from inside zag, which crashed Svelte (null batch). The strip's
// words are plain now: one tap opens the step only (Trevor, 2026-10-27).
test('a step opened from the walk-through closes cleanly', async ({ page }) => {
	phoneStrip();
	const errors: string[] = [];
	page.on('pageerror', (error) => errors.push(error.message));
	await startGame(page);
	for (const [number, name] of [
		[1, 'Barkeep'],
		[2, 'Outlaw']
	] as const) {
		const sheet = await openSeat(page, number);
		await sheet.getByRole('button', { name: 'Choose' }).first().tap();
		await page
			.getByRole('dialog', { name: `Character for Seat ${number}` })
			.getByRole('button', { name, exact: true })
			.tap();
		await closeSheet(page);
	}
	const strip = await walkTo(page, 'Barkeep');
	await expect(strip.locator('.night-text')).not.toBeEmpty();
	await expect(strip.locator('.glossary-term')).toHaveCount(0);
	await strip.locator('.night-text').tap();
	const step = nightStep(page, 'Barkeep');
	await expect(step).toBeVisible();
	// Its words are explained in the step itself.
	await expect(step.locator('.glossary-term').first()).toBeVisible();
	await expect(page.locator('[data-scope="popover"][data-part="content"]')).toHaveCount(0);
	await closePane(page);
	await expect(step).toBeHidden();
	await expect(page.getByText("Couldn't show this part")).toHaveCount(0);
	await expect(strip).toContainText('Barkeep');
	expect(errors).toEqual([]);
});

test(
	'placing the Right Hand\'s "Is The Beast" offers to change her into the Beast',
	{ tag: '@rule-check' },
	async ({ page }) => {
		// She becomes the Beast who died.
		await startGame(page);
		for (const [number, name] of [
			[1, 'Right Hand'],
			[2, 'Outlaw']
		] as const) {
			const sheet = await openSeat(page, number);
			await sheet.getByRole('button', { name: 'Choose' }).first().tap();
			await page
				.getByRole('dialog', { name: `Character for Seat ${number}` })
				.getByRole('button', { name, exact: true })
				.tap();
			await closeSheet(page);
		}
		await putReminder(page, 'Is The Beast', 1);
		const ask = page.getByRole('alertdialog', { name: 'Change into the Beast?' });
		await expect(ask).toContainText(/Current character\s*Right Hand/);
		await expect(ask).toContainText(/New character\s*Outlaw/);
		await ask.getByRole('button', { name: 'Confirm' }).tap();
		await expect(ask).toBeHidden();
		await closeBin(page);
		const sheet = await openSeat(page, 1);
		await expect(sheet).toContainText(/Beast · Evil · Seat 1[\s\S]*Outlaw/);
		await closeSheet(page);
		await expect(seatLabelled(page, 'Seat 1: no name, Outlaw, 1 reminder')).toBeAttached();
	}
);

test('the night walk-through rises into place, and appears at once with animations off', async ({
	page
}) => {
	// It checks the walk-through rises, then appears at once with Reduce motion.
	await withMotion(page);
	phoneStrip();
	// Trevor (2026-10-19): a transition instead of appearing instantly; the shared `rise`.
	await startGame(page);
	// A character in play, so there is a night to run.
	const sheet = await openSeat(page, 1);
	await sheet.getByRole('button', { name: 'Choose' }).first().tap();
	await page
		.getByRole('dialog', { name: 'Character for Seat 1' })
		.getByRole('button', { name: 'Piano Player', exact: true })
		.tap();
	await closeSheet(page);
	// Counts the animations started on the strip, however fast the runner is: Svelte's
	// transitions run through Element.animate.
	await page.evaluate(() => {
		const w = window as unknown as { stripAnimations: number };
		w.stripAnimations = 0;
		const animate = Element.prototype.animate;
		Element.prototype.animate = function (...args) {
			if (this.matches('[data-testid="night-strip"]')) w.stripAnimations++;
			return animate.apply(this, args);
		};
	});
	const animations = () =>
		page.evaluate(() => (window as unknown as { stripAnimations: number }).stripAnimations);
	const strip = walkThrough(page);
	await tapStartGame(page, bankNight(page, 'Start game'));
	await expect(strip).toBeVisible();
	await expect.poll(animations).toBeGreaterThan(0);

	await page.getByRole('button', { name: 'Stop the walk-through' }).tap();
	await expect(strip).toHaveCount(0);
	await page.emulateMedia({ reducedMotion: 'reduce' });
	await page.evaluate(
		() => ((window as unknown as { stripAnimations: number }).stripAnimations = 0)
	);
	await tapStartGame(page, bankNight(page, 'Start game'));
	await expect(strip).toBeVisible();
	// No motion: the strip is there at once, fully shown.
	await expect(strip).toHaveCSS('opacity', '1');
});

test('the seat last touched draws over the seats it overlaps, name and all', async ({ page }) => {
	// Trevor (2026-10-19): where tokens overlap, the one last touched is on top.
	await startGame(page);
	for (const [number, name] of [
		[1, 'Piano Player'],
		[2, 'Outlaw']
	] as const) {
		const sheet = await openSeat(page, number);
		await sheet.getByRole('button', { name: 'Choose' }).first().tap();
		await page
			.getByRole('dialog', { name: `Character for Seat ${number}` })
			.getByRole('button', { name, exact: true })
			.tap();
		await closeSheet(page);
	}
	const seat = (n: number) => page.getByRole('button', { name: new RegExp(`^Seat ${n}:`) });
	const one = (await seat(1).boundingBox())!;
	const two = (await seat(2).boundingBox())!;
	// Seat 2, drawn after seat 1, goes just below it: its token covers seat 1's badge, but
	// it is too far off seat 1 to be a drop that swaps their places (closer than 0.6 of a
	// token). Measured on the token itself, as fonts change the button's box.
	const size = await seatLabelled(page, 'Seat 1:').evaluate((el) =>
		parseFloat(getComputedStyle(el).getPropertyValue('--size'))
	);
	const from = { x: two.x + two.width / 2, y: two.y + two.height / 2 };
	const to = { x: one.x + one.width / 2, y: one.y + one.height / 2 + size * 0.7 };
	await menu(page, 'Seating');
	const toolbar = seatingTools(page);
	await expect(toolbar).toBeVisible();
	// Under load the first press can land before the seats take drags: drag until it moves.
	await expect(async () => {
		await page.mouse.move(from.x, from.y);
		await page.mouse.down();
		await page.mouse.move((from.x + to.x) / 2, (from.y + to.y) / 2, { steps: 4 });
		await page.mouse.move(to.x, to.y, { steps: 4 });
		await page.mouse.up();
		const at = (await seat(2).boundingBox())!.x;
		// What took the press, if not the seat: shown in the log when the drag misses.
		if (Math.abs(at - one.x) >= 0.5)
			console.log(
				'missed drag, pressed on:',
				await page.evaluate(
					({ x, y }) => document.elementFromPoint(x, y)?.outerHTML.slice(0, 200),
					from
				)
			);
		expect(at).toBeCloseTo(one.x, 0);
	}).toPass();
	await leaveSeating(page);
	await expect(seatLabelled(page, 'Seat 2: no name, Outlaw')).toBeAttached();

	// What is drawn on top at the middle of a badge: its own pill, or another seat. Badges let
	// taps through to their token, so the probe makes just the pills hit-testable.
	await page.addStyleTag({
		content: '[data-testid="token-player-name"] > * { pointer-events: auto !important; }'
	});
	const onTop = (n: number) =>
		seatLabelled(page, `Seat ${n}:`)
			.getByTestId('token-player-name')
			.evaluate((svg) => {
				const pill = svg.querySelector('rect')!.getBoundingClientRect();
				const hit = document.elementFromPoint(pill.x + pill.width / 2, pill.y + pill.height / 2);
				return hit?.closest('[data-testid="token-player-name"]') === svg;
			});
	// Seat 2 was dragged last: it covers seat 1's name. Polled, as the seat may still be
	// gliding into place.
	await expect.poll(() => onTop(2)).toBe(true);
	await expect.poll(() => onTop(1)).toBe(false);
	// Tapping seat 1 brings it to the front, its name with it.
	await openSeat(page, 1);
	await closeSheet(page);
	await expect.poll(() => onTop(1)).toBe(true);
});

test('a big name badge beside a dialog title shrinks instead of squeezing the title', async ({
	page
}) => {
	// Trevor (2026-10-19): at 150% names in text the seat menu read "S-E-A-T 8" down the side.
	await page.addInitScript(() => {
		const key = 'grim-games:preferences:v1';
		const saved = JSON.parse(localStorage.getItem(key) ?? '{}');
		saved.tokenAppearance = {
			...saved.tokenAppearance,
			inlineNameTextScale: 1.5,
			inlineNameIconScale: 1.5,
			inlineNameBadgeScale: 1.5
		};
		localStorage.setItem(key, JSON.stringify(saved));
	});
	await startGame(page);
	const sheet = await openSeat(page, 1);
	await sheet.getByRole('button', { name: 'Choose' }).first().tap();
	await page
		.getByRole('dialog', { name: 'Character for Seat 1' })
		.getByRole('button', { name: 'Card Reader', exact: true })
		.tap();
	await sheet.getByRole('button', { name: 'Seat actions' }).tap();
	// The title is the character's badge with its player (Trevor, 2026-11-06).
	const menu = page.getByRole('dialog').last();
	const title = menu.locator('[data-part="title"]');
	await expect(title.locator('[data-character-id="cardreader"]')).toContainText(
		/Card Reader\s*Seat 1/
	);
	// One line: the badge is not broken across lines, so the title is no taller than the badge's
	// own line.
	const { height, line } = await title.evaluate((el) => {
		const badge = el.querySelector('[data-character-id]')!;
		const first = badge.getClientRects()[0];
		return { height: el.getBoundingClientRect().height, line: first.height * 1.5 };
	});
	expect(height).toBeLessThanOrEqual(line);
	// The badge stays in the header, beside the ✕, not over it.
	const head = await menu.locator('.head').boundingBox();
	const badge = await title.boundingBox();
	const close = await menu.getByRole('button', { name: 'Close' }).boundingBox();
	expect(badge!.x).toBeGreaterThanOrEqual(head!.x - 1);
	expect(badge!.x + badge!.width).toBeLessThanOrEqual(close!.x);
});

test('the Storyteller is the Profile’s name, set nowhere else', async ({ page }) => {
	// Trevor, 2026-10-30: "No longer allow setting storyteller name from app. All connected to
	// profile name".
	await startGame(page);
	const board = new URL(page.url()).pathname;
	await page.goto(`${board}/setup`);
	await expect(page.getByRole('textbox', { name: 'Storyteller' })).toHaveCount(0);
	await page.goto(board);
	await openGameInfo(page);
	const info = page.getByRole('dialog', { name: GAME_INFO });
	const name = info.locator('[data-field="storyteller"]');
	await expect(name).toHaveText('Storyteller: None');
	await expect(info.getByTestId('game-info-edit')).toHaveCount(0);
	await page.keyboard.press('Escape');
	await expect(info).toBeHidden();

	// Renaming the Profile renames the game in play.
	await nameStoryteller(page, 'Trev');
	await openGameInfo(page);
	await expect(name).toHaveText('Storyteller: Trev');
	await page.keyboard.press('Escape');

	// A new game starts with it.
	await page.goto('/new-game');
	await startGame(page);
	await openGameInfo(page);
	await expect(name).toHaveText('Storyteller: Trev');
});

test('the corner script name opens the game’s info, in a Standard game too', async ({ page }) => {
	// Trevor, 2026-10-19: "Allow tapping on the script name ... even in normal mode".
	await startGame(page);
	await nameStoryteller(page, 'Trev');
	const dialog = page.getByRole('dialog', { name: GAME_INFO });
	const row = (field: string) => dialog.locator(`[data-field="${field}"]`);
	await openGameInfo(page);
	await expect(row('script')).toHaveText('First Round');
	await expect(row('storyteller')).toHaveText('Storyteller: Trev');
	// Trevor, 2026-10-19: "In Game info, include player count as well", then how the
	// characters split by type: the standard split until characters are assigned.
	const seats = await page.getByTestId('seat').count();
	await expect(row('players').getByRole('heading')).toHaveText(`Players ${seats}`);
	await expect(row('players').getByRole('listitem')).toHaveText([
		/^\d+ Citizens$/,
		/^\d+ Outcasts?$/,
		/^\d+ Hench(man|men)$/,
		'1 Beast'
	]);
	await expect(row('mode')).toHaveText('Standard');
	await expect(row('rules')).toHaveText('None');
	await expect(row('byline')).toHaveText('by Wildheart');
});

test('the corner’s Game info closes when a seat opens', async ({ page }) => {
	// Trevor, 2026-10-19: "Game info popup should close if other item is opened like a character".
	await startGame(page);
	const corner = page.getByTestId('mode-menu');
	// A phone's is a sheet over the board, with no seat to press beside it.
	if ((page.viewportSize()?.width ?? 0) < 640) return;
	await corner.tap();
	const info = page.getByRole('dialog', { name: GAME_INFO });
	await expect(info).toBeVisible();
	// A seat where the popover leaves part of it clear: it covers most of a phone's board.
	const clear = await page.getByTestId('seat').evaluateAll((seats) => {
		for (const [index, seat] of seats.entries()) {
			const box = seat.getBoundingClientRect();
			for (const fx of [0.5, 0.15, 0.85])
				for (const fy of [0.5, 0.15, 0.85]) {
					const x = box.width * fx;
					const y = box.height * fy;
					const at = document.elementFromPoint(box.x + x, box.y + y);
					if (at && seat.contains(at)) return { index, x, y };
				}
		}
	});
	expect(clear).toBeDefined();
	await page
		.getByTestId('seat')
		.nth(clear!.index)
		.tap({ position: { x: clear!.x, y: clear!.y } });
	await expect(info).toBeHidden();
});

test('Dawn is the last night step, and ends the night only by asking', async ({ page }) => {
	// Trevor (2026-10-19): Next past the end points at End night; it never ends the night.
	// Dawn is always the last step (Trevor, 2026-10-20).
	await startGame(page);
	const sheet = await openSeat(page, 1);
	await sheet.getByRole('button', { name: 'Choose' }).first().tap();
	await page
		.getByRole('dialog', { name: 'Character for Seat 1' })
		.getByRole('button', { name: 'Piano Player', exact: true })
		.tap();
	await closeSheet(page);
	await tapStartGame(page, bankNight(page, 'Start game'));
	const strip = walkThrough(page);
	await leaveChecklist(page);
	const next = strip.getByRole('button', { name: 'Next step' });
	for (let i = 0; i < 30 && !(await lastStep(strip)); i++) await next.tap();
	await expect(strip.locator('[data-walk-name]')).toHaveText('Dawn');
	const end = bankNight(page, 'End night');
	await expect(end).not.toHaveAttribute('data-hint');
	// Beside the board, Dawn's Next is End night itself, which asks first (Trevor, 2026-11-17:
	// "on the last screen, dawn, change arrow into an end night button").
	if (test.info().project.name !== 'phone') {
		await expect(next).toHaveCount(0);
		await strip.getByTestId('step-end-night').tap();
		const ask = page.getByRole('alertdialog', { name: 'End the night?' });
		await ask.getByRole('button', { name: 'Cancel', exact: true }).tap();
		await expect(ask).toBeHidden();
		await expect(page.getByTestId('pane-day')).toBeHidden();
		return;
	}
	await next.tap();
	await expect(next).toBeEnabled();
	// Ticking Dawn here doesn't start the day: End night does, after asking.
	await expect(page.getByTestId('pane-day')).toBeHidden();
	await expect(end).toHaveAttribute('data-hint', '');
	// A ring on the cell's own edge, following its rounded corners (Trevor, 2026-10-20).
	const ring = await end.evaluate((el) => {
		const css = getComputedStyle(el);
		return { shadow: css.boxShadow, outline: css.outlineStyle };
	});
	expect(ring.shadow).toContain('inset');
	expect(ring.outline).toBe('none');
	await expect(strip).toBeVisible();
	// It fades after a moment, and lights up again on the next tap.
	await expect(end).not.toHaveAttribute('data-hint', { timeout: 5000 });
	await next.tap();
	await expect(end).toHaveAttribute('data-hint', '');
});

// Trevor, 2026-10-19: each special rule helps run the game. I See Dead People: poisoned
// players don't wake (https://beardytas.com/garden-of-djinn/i-see-dead-people/).
test(
	'with I See Dead People, the walk-through says a poisoned player doesn’t wake',
	{ tag: '@rule-check' },
	async ({ page }) => {
		await addSpecialRules(page);
		await page.goto('/new-game');
		await pickScript(page, 'First Round');
		await page.getByRole('button', { name: 'Create game' }).tap();
		await chooseRulesOnSetup(page, 'I See Dead People');
		await toBoard(page);
		for (const [number, name] of [
			[1, 'Apothecary'],
			[2, 'Piano Player']
		] as const) {
			const sheet = await openSeat(page, number);
			await sheet.getByRole('button', { name: 'Choose' }).first().tap();
			await page
				.getByRole('dialog', { name: `Character for Seat ${number}` })
				.getByRole('button', { name, exact: true })
				.tap();
			await closeSheet(page);
		}
		const guide = await openStep(page, 'Apothecary');
		await placeFromStep(page, guide, 2);
		await closeStep(page, guide);

		const strip = await walkTo(page, 'Apothecary');
		await expect(strip.getByTestId('step-asleep')).toHaveCount(0);
		await walkTo(page, 'Piano Player');
		await expect(strip.getByTestId('step-asleep')).toHaveText(
			'Poisoned: doesn’t wake (I See Dead People)'
		);
	}
);

// https://beardytas.com/garden-of-djinn/the-ballad-of-seat-7/: seat 7 is dealt a character
// but no one plays it; its choices are arbitrary.
test(
	'with The Ballad of Seat 7, the walk-through says seat 7 has no player',
	{ tag: '@rule-check' },
	async ({ page }) => {
		await addSpecialRules(page);
		await page.goto('/new-game');
		await pickScript(page, 'First Round');
		await page.getByRole('button', { name: 'Create game' }).tap();
		await chooseRulesOnSetup(page, 'The Ballad of Seat 7');
		await toBoard(page);
		for (const [number, name] of [
			[6, 'Barkeep'],
			[7, 'Piano Player']
		] as const) {
			const sheet = await openSeat(page, number);
			await sheet.getByRole('button', { name: 'Choose' }).first().tap();
			await page
				.getByRole('dialog', { name: `Character for Seat ${number}` })
				.getByRole('button', { name, exact: true })
				.tap();
			await closeSheet(page);
		}

		// The Storyteller marks which seat no one plays (Trevor, 2026-11-12: any seat).
		await seatMenu(page, await openSeat(page, 7), 'No player for this seat');
		await closeSheet(page);
		const strip = await walkTo(page, 'Barkeep');
		await expect(strip.getByTestId('step-empty-seat')).toHaveCount(0);
		await walkTo(page, 'Piano Player');
		await expect(strip.getByTestId('step-empty-seat')).toHaveText(
			'No player: make its choices (The Ballad of Seat 7)'
		);
	}
);

// Trevor (2026-11-12): "Can be any seat. Ballad of seat 7 could be used in any player count."
// The author's page: "Once per game the storyteller may speak on its behalf."
test(
	'with The Ballad of Seat 7, any seat can be the one no one plays, spoken for once',
	{ tag: '@rule-check' },
	async ({ page }) => {
		await addSpecialRules(page);
		await page.goto('/new-game');
		await pickScript(page, 'First Round');
		await page.getByRole('button', { name: 'Create game' }).tap();
		await chooseRulesOnSetup(page, 'The Ballad of Seat 7');
		await toBoard(page);
		for (const [number, name] of [
			[2, 'Barkeep'],
			[7, 'Piano Player']
		] as const) {
			const sheet = await openSeat(page, number);
			await sheet.getByRole('button', { name: 'Choose' }).first().tap();
			await page
				.getByRole('dialog', { name: `Character for Seat ${number}` })
				.getByRole('button', { name, exact: true })
				.tap();
			await closeSheet(page);
		}
		const two = await openSeat(page, 2);
		await two.getByRole('button', { name: 'Seat actions' }).tap();
		const menu = page.getByRole('dialog');
		// Not that seat yet, so it can't be spoken for.
		await expect(menu.getByRole('button', { name: 'Spoke for this seat' })).toBeDisabled();
		await menu.getByRole('button', { name: 'No player for this seat' }).tap();
		await closeSheet(page);

		const strip = await walkTo(page, 'Barkeep');
		await expect(strip.getByTestId('step-empty-seat')).toHaveText(
			'No player: make its choices (The Ballad of Seat 7)'
		);
		await walkTo(page, 'Piano Player');
		await expect(strip.getByTestId('step-empty-seat')).toHaveCount(0);

		const again = await openSeat(page, 2);
		await seatMenu(page, again, 'Spoke for this seat');
		await again.getByRole('button', { name: 'Seat actions' }).tap();
		await expect(
			page.getByRole('dialog').getByRole('button', { name: 'Spoke for this seat' })
		).toBeDisabled();
		await expect(
			page.getByRole('dialog').getByRole('button', { name: 'Give this seat a player' })
		).toBeVisible();
	}
);

// The author's optional rules (https://beardytas.com/garden-of-djinn/the-ballad-of-seat-7/),
// switches on the rule. A Terrifying Whisper: "The Seat may speak twice per game. Once privately
// and once publicly." Seats Rise Up: "Once per day, if the seat still has a vote, the storyteller
// may choose one nomination and a vote to it's total." Stranger to Myself at Home: whoever sits there is
// "not told the role". The Godparent Principle: "At the start of night 1, one player is woken
// to learn that they have been chose to protect the seat."
test(
	'Seat 7’s optional rules: speaking twice, voting once a day, never shown its character',
	{ tag: '@rule-check' },
	async ({ page }) => {
		await addSpecialRules(page);
		await page.goto('/new-game');
		await pickScript(page, 'First Round');
		await page.getByRole('button', { name: 'Create game' }).tap();
		await chooseRulesOnSetup(page, 'The Ballad of Seat 7');
		await page.getByTestId('setup-special-rules').tap();
		const rules = page.getByRole('dialog', { name: 'Special rules' });
		const seven = rules
			.getByTestId('special-rules')
			.locator(':scope > li')
			.filter({ hasText: 'The Ballad of Seat 7' })
			.first();
		for (const name of [
			'A Terrifying Whisper',
			'Seats Rise Up',
			'Amnesiac at Home',
			'The Grandmother Principle'
		]) {
			await seven.getByText(name, { exact: true }).tap();
			await expect(seven.getByRole('checkbox', { name, includeHidden: true })).toBeChecked();
		}
		await rules.getByRole('button', { name: 'Close' }).tap();
		await toBoard(page);
		const sheet = await openSeat(page, 7);
		await sheet.getByRole('button', { name: 'Choose' }).first().tap();
		await page
			.getByRole('dialog', { name: 'Character for Seat 7' })
			.getByRole('button', { name: 'Piano Player', exact: true })
			.tap();
		await seatMenu(page, sheet, 'No player for this seat');
		await expect(sheet.getByRole('button', { name: 'Show to player' })).toBeDisabled();
		await seatMenu(page, sheet, 'Spoke privately for this seat');
		await seatMenu(page, sheet, 'Voted with this seat today');
		await sheet.getByRole('button', { name: 'Seat actions' }).tap();
		const menu = page.getByRole('dialog');
		await expect(
			menu.getByRole('button', { name: 'Spoke privately for this seat' })
		).toBeDisabled();
		await expect(menu.getByRole('button', { name: 'Spoke publicly for this seat' })).toBeEnabled();
		await expect(menu.getByRole('button', { name: 'Voted with this seat today' })).toBeDisabled();
		await expect(menu.getByRole('button', { name: 'Spoke for this seat' })).toHaveCount(0);
		await menu.getByRole('button', { name: 'Close' }).tap();
		await closeSheet(page);
		// The protector wakes on the first night, in a step of the rule's own after Dusk.
		await walkTo(page, 'Dusk');
		const strip = walkThrough(page);
		await strip.getByRole('button', { name: 'Next step' }).tap();
		await expect(strip.locator('[data-walk-name]')).toHaveText('The Ballad of Seat 7');
		await expect(strip).toContainText('protecting the seat no one plays');
	}
);

test('a Dead reminder put on a living player marks them dead', async ({ page }) => {
	// Trevor (2026-12-22, "C: The Demon's Dead reminder does it"): placing a death reminder marks
	// the player dead at once, with Undo; a switch in Settings turns it off. The Outlaw's "Dead".
	await startGame(page);
	const sheet = await openSeat(page, 1);
	await sheet.getByRole('button', { name: 'Choose' }).first().tap();
	await page
		.getByRole('dialog', { name: 'Character for Seat 1' })
		.getByRole('button', { name: 'Outlaw', exact: true })
		.tap();
	await closeSheet(page);

	// The Outlaw's one Dead token, from the bank; taken off the seat it was on first.
	const addDead = async (seat: number, from?: number) => {
		if (from) {
			await page
				.locator(`.chip-slot[data-seat="${from}"]`)
				.getByRole('button', { name: 'Dead reminder' })
				.tap();
			await heldAction(page, 'Remove reminder');
			await expect(page.getByRole('dialog', { name: 'Dead' })).toBeHidden();
		}
		await putReminder(page, 'Dead', seat);
	};
	await addDead(2);
	await expect(deadToast(page, 2)).toContainText('Outlaw');
	await expect(page.getByRole('alertdialog')).toHaveCount(0);
	await expect(seatLabelled(page, 'Seat 2: no name, no character, dead')).toBeAttached();
	await closeBin(page);
	await openSeat(page, 2);
	// The reminder's own character is the cause (Trevor, 2026-10-23: "it should know the token
	// caused the death").
	await expect(
		page
			.locator('[data-scope="drawer"][data-part="content"]')
			.getByRole('combobox', { name: /^Status: Dead: Outlaw/ })
	).toBeVisible();
	await closeSheet(page);

	// Undo leaves them alive, with the reminder; switched off, it marks nobody.
	await addDead(3, 2);
	await undoDead(page, 3);
	await expect(seatLabelled(page, 'Seat 3: no name, no character, 1 reminder')).toBeAttached();
	await closeBin(page);
	await boardSettings(page, 'Last Orders');
	const settings = page.getByRole('dialog', { name: 'Settings' });
	const aid = 'Dead reminders mark players dead';
	await settings.getByText(aid, { exact: true }).tap();
	await expect(settings.getByRole('checkbox', { name: aid })).not.toBeChecked();
	await closeSettings(settings);
	await addDead(4, 3);
	await expect(seatLabelled(page, 'Seat 4: no name, no character, 1 reminder')).toBeAttached();
	await expect(seatLabelled(page, 'Seat 4: no name, no character, 1 reminder')).not.toHaveAttribute(
		'aria-label',
		/dead/
	);
	await expect(page.getByRole('alertdialog')).toHaveCount(0);
});

test(
	'when the Outlaw kills itself, a living Henchman is chosen to become the Outlaw',
	{ tag: '@rule-check' },
	async ({ page }) => {
		// Trevor (2026-10-19): the Outlaw's star pass.
		await startGame(page);
		for (const [number, name] of [
			[1, 'Card Counter'],
			[3, 'Outlaw'],
			[4, 'Apothecary']
		] as const) {
			const sheet = await openSeat(page, number);
			await sheet.getByRole('button', { name: 'Choose' }).first().tap();
			await page
				.getByRole('dialog', { name: `Character for Seat ${number}` })
				.getByRole('button', { name, exact: true })
				.tap();
			await closeSheet(page);
		}
		const sheet = await openSeat(page, 3);
		await sheet.getByRole('combobox', { name: 'Status: Alive' }).tap();
		await page.getByRole('listbox').getByRole('option', { name: 'The Beast' }).tap();
		const ask = page.getByRole('alertdialog', { name: 'Choose the new Outlaw' });
		await expect(ask.getByRole('radio', { name: /Seat 4/, includeHidden: true })).toBeChecked();
		await ask.getByRole('button', { name: 'Confirm', exact: true }).tap();
		await expect(ask).toBeHidden();
		await closeSheet(page);
		await expect(seatLabelled(page, 'Seat 4: no name, Outlaw')).toBeAttached();
		await expect(seatLabelled(page, 'Seat 3: no name, Outlaw')).toHaveAttribute(
			'aria-label',
			/dead/
		);
		await expect(page.getByRole('alertdialog')).toHaveCount(0);
	}
);

test(
	'with several living Henchmen, the Right Hand stands out as the new Outlaw',
	{ tag: '@rule-check' },
	async ({ page }) => {
		// Trevor (2026-11-02): her ability makes her the Outlaw with 5 or more alive
		//; warn, never lock.
		await startGame(page);
		for (const [number, name] of [
			[1, 'Card Counter'],
			[2, 'Deputy'],
			[3, 'Outlaw'],
			[4, 'Apothecary'],
			[5, 'Right Hand'],
			[6, 'Piano Player']
		] as const) {
			const sheet = await openSeat(page, number);
			await sheet.getByRole('button', { name: 'Choose' }).first().tap();
			await page
				.getByRole('dialog', { name: `Character for Seat ${number}` })
				.getByRole('button', { name, exact: true })
				.tap();
			await closeSheet(page);
		}
		const sheet = await openSeat(page, 3);
		await sheet.getByRole('combobox', { name: 'Status: Alive' }).tap();
		await page.getByRole('listbox').getByRole('option', { name: 'The Beast' }).tap();
		const ask = page.getByRole('alertdialog', { name: 'Choose the new Outlaw' });
		const scarlet = ask.locator('[data-part="item"][data-emphasized]');
		await expect(scarlet).toHaveAttribute('data-emphasized', 'chosen');
		await expect(scarlet.getByRole('radio', { includeHidden: true })).toBeChecked();
		await expect(scarlet).toContainText('Seat 5');
		// Her ability says why, under the Outlaw's.
		await expect(ask.locator('.ring-row[data-character-id="righthand"]')).toBeVisible();
		if (process.env.SHOT_DIR) await ask.screenshot({ path: `${process.env.SHOT_DIR}/chosen.png` });
		// Choosing another Henchman is allowed, with a warning on her.
		// Tapping the badge itself picks the player, never opens the character (Trevor,
		// 2026-11-08: "impossible to select a different minion, it opens the glossary").
		const poisoner = ask.locator('[data-part="item"]', { hasText: 'Seat 4' });
		await poisoner.locator('.ring-row, [data-character-id]').first().tap();
		await expect(page.getByRole('dialog', { name: /Apothecary/ })).toHaveCount(0);
		await expect(scarlet).toHaveAttribute('data-emphasized', 'passed-over');
		await expect(scarlet.getByRole('img', { name: 'Warning' })).toBeVisible();
		if (process.env.SHOT_DIR)
			await ask.screenshot({ path: `${process.env.SHOT_DIR}/passed-over.png` });
		await ask.getByRole('button', { name: 'Confirm', exact: true }).tap();
		await expect(ask).toBeHidden();
		await closeSheet(page);
		await expect(seatLabelled(page, 'Seat 4: no name, Outlaw')).toBeAttached();
	}
);

test(
	'the star pass is asked again when a revived Outlaw kills itself again',
	{ tag: '@rule-check' },
	async ({ page }) => {
		// Trevor (2026-10-31): Cancel once, bring the Outlaw back, kill it by its own kill again.
		await startGame(page);
		for (const [number, name] of [
			[3, 'Outlaw'],
			[4, 'Apothecary']
		] as const) {
			const sheet = await openSeat(page, number);
			await sheet.getByRole('button', { name: 'Choose' }).first().tap();
			await page
				.getByRole('dialog', { name: `Character for Seat ${number}` })
				.getByRole('button', { name, exact: true })
				.tap();
			await closeSheet(page);
		}
		const ask = page.getByRole('alertdialog', { name: 'Choose the new Outlaw' });
		const status = page.getByRole('listbox');
		const sheet = await openSeat(page, 3);
		await sheet.getByRole('combobox', { name: 'Status: Alive' }).tap();
		await status.getByRole('option', { name: 'The Beast' }).tap();
		await ask.getByRole('button', { name: 'Cancel', exact: true }).tap();
		await expect(ask).toBeHidden();
		await sheet.getByRole('combobox', { name: /^Status: / }).tap();
		await status.getByRole('option', { name: 'Alive', exact: true }).tap();
		await page
			.getByRole('alertdialog', { name: 'Bring Seat 3 back to life?' })
			.getByRole('button', { name: 'Confirm', exact: true })
			.tap();
		await sheet.getByRole('combobox', { name: 'Status: Alive' }).tap();
		await status.getByRole('option', { name: 'The Beast' }).tap();
		await expect(ask).toBeVisible();
	}
);

test(
	'a player whose character changed since dawn is woken that night to learn it',
	{ tag: '@rule-check' },
	async ({ page }) => {
		await startGame(page);
		for (const [number, name] of [
			[1, 'Apothecary'],
			[2, 'Outlaw']
		] as const) {
			const sheet = await openSeat(page, number);
			if (number === 1) await nameSeat(sheet, 'Sam');
			await sheet.getByRole('button', { name: 'Choose' }).first().tap();
			await page
				.getByRole('dialog', { name: `Character for ${number === 1 ? 'Sam' : 'Seat 2'}` })
				.getByRole('button', { name, exact: true })
				.tap();
			await closeSheet(page);
		}
		const first = await walkTo(page, 'Dusk');
		await first.getByRole('button', { name: 'Next step' }).tap();
		await endNight(page);
		await closePane(page);

		// The Apothecary becomes the Outlaw.
		const sheet = await openSeat(page, 1);
		await seatMenu(page, sheet, 'Change character');
		await page
			.getByRole('dialog', { name: 'Character for Sam' })
			.getByRole('button', { name: 'Outlaw', exact: true })
			.tap();
		await page
			.getByRole('alertdialog', { name: 'Change character?' })
			.getByRole('button', { name: 'Confirm', exact: true })
			.tap();
		await closeSheet(page);

		const strip = await walkTo(page, 'Dusk');
		for (let i = 0; i < 30 && !(await lastStep(strip)); i++)
			await strip.getByRole('button', { name: 'Next step' }).tap();
		// Just before Dawn, the last step.
		await expect(strip.locator('[data-walk-name]')).toHaveText('Dawn');
		await strip.getByRole('button', { name: 'Previous step' }).tap();
		await expect(strip.locator('[data-walk-name]')).toHaveText('Outlaw');
		await expect(strip).toContainText('Sam');
		await expect(strip).toContainText('Wake this player.');
		await expect(strip).toContainText('You are');
	}
);

test('an Alive reminder put on a dead player asks whether to revive them', async ({ page }) => {
	// Trevor (2026-10-19): the same question as a Dead reminder, the other way round. The
	// Two-Gun Devil may bring back a player it killed.
	await startGame(page, 'Bad Blood');
	const sheet = await openSeat(page, 1);
	await sheet.getByRole('button', { name: 'Choose' }).first().tap();
	await page
		.getByRole('dialog', { name: 'Character for Seat 1' })
		.getByRole('button', { name: 'Two-Gun Devil', exact: true })
		.tap();
	await closeSheet(page);

	const add = (seat: number, label: 'Dead' | 'Alive') => putReminder(page, label, seat);
	await add(2, 'Dead');
	await expect(seatLabelled(page, 'Seat 2: no name, no character, dead')).toBeAttached();
	// Gone, not still fading over the board, before the next token is picked up.
	await expect(page.locator('[data-part="backdrop"]')).toHaveCount(0);
	await page.keyboard.press('Escape');
	await closeSheet(page);

	await add(2, 'Alive');
	// The Two-Gun Devil's Alive follows its Dead, so the app first asks to take Dead off (M71).
	// Keep it here, so the revive question below is the one under test.
	await page
		.getByRole('alertdialog', { name: 'Take Dead off?' })
		.getByRole('button', { name: 'Cancel', exact: true })
		.tap();
	const ask = page.getByRole('alertdialog', { name: /^Revive Seat 2 ?\?$/ });
	await expect(ask).toBeVisible();
	await closeSettings(await aidInSettings(page, ask, 'Ask to revive'));
	await ask.getByRole('button', { name: 'Confirm', exact: true }).tap();
	await expect(seatLabelled(page, 'Seat 2: no name, no character, 2 reminders')).toBeAttached();
	await expect(seatLabelled(page, 'Seat 2:')).not.toHaveAttribute('aria-label', /dead/);
	await page.keyboard.press('Escape');
	await closeSheet(page);

	await expect(page.getByRole('alertdialog')).toHaveCount(0);
});

test('two copies of a character each have their own reminders, in their own colour', async ({
	page
}) => {
	// Trevor (2026-10-19): a good Outlaw and an evil Outlaw. The Outlaw lists one "Dead" token
	//, so each Outlaw has one, in its colour.
	await startGame(page);
	for (const number of [1, 3]) {
		const sheet = await openSeat(page, number);
		await sheet.getByRole('button', { name: 'Choose' }).first().tap();
		await page
			.getByRole('dialog', { name: `Character for Seat ${number}` })
			.getByRole('button', { name: 'Outlaw', exact: true })
			.tap();
		if (number === 3) {
			await seatMenu(page, sheet, 'Change alignment');
			await page
				.getByRole('dialog', { name: 'Alignment' })
				.getByRole('button', { name: 'Confirm' })
				.tap();
			await expect(sheet).toContainText(/Beast · Good · Seat 3[\s\S]*Outlaw/);
		}
		await closeSheet(page);
	}
	const bank = page.getByRole('list', { name: 'Reminder bank' });
	const dead = bank.locator('[data-testid="board-reminder"][aria-label="Dead reminder"]');
	await expect(dead).toHaveCount(2);
	// Each token's rim shows its Outlaw's team; the emoji icon is the same for both.
	await expect(dead.nth(0)).toHaveAttribute('data-alignment', 'evil');
	await expect(dead.nth(1)).toHaveAttribute('data-alignment', 'good');
	await expect(dead.locator('img').first()).toHaveAttribute(
		'src',
		/^data:image\/png|cowboy-hat-face\.svg$/
	);

	// The good Outlaw's token keeps its colour on the board; the evil Outlaw's stays in the bank.
	await tapToSeat(page, dead.nth(1), 2);
	// A Dead reminder marks the player dead; not this time.
	await undoDead(page, 2);
	await expect(dead).toHaveCount(1);
	await expect(dead).toHaveAttribute('data-alignment', 'evil');
	const all = page.locator('[data-testid="board-reminder"][aria-label="Dead reminder"]');
	await expect(all).toHaveCount(2);
	await expect(all.and(page.locator('[data-alignment="good"]'))).toHaveCount(1);
});

test('an empty seat and a named one show their name in the same badge', async ({ page }) => {
	// Trevor (2026-10-19): "an added empty seat looks slightly different ... consolidate".
	await startGame(page);
	const badge = (seat: number) =>
		seatLabelled(page, `Seat ${seat}:`).getByTestId('token-player-name');
	await expect(badge(1)).toHaveText('Seat 1');
	const before = await badge(1).boundingBox();
	const sheet = await openSeat(page, 1);
	await nameSeat(sheet, 'Ana');
	await closeSheet(page);
	await expect(badge(1)).toHaveText('Ana');
	expect((await badge(1).boundingBox())?.y).toBeCloseTo(before!.y, 0);
	await expect(seatLabelled(page, 'Seat 1:').locator('.name')).toHaveCount(0);
});

test('holding a seat token, then dragging, moves the seat; a hold alone opens nothing', async ({
	page
}) => {
	// Trevor (2026-10-25, built in 2026-10-26): a long press on a token then a drag moves it,
	// as Arrange seats does; holding a token does nothing else.
	await startGame(page);
	const seat = (n: number) => page.getByRole('button', { name: new RegExp(`^Seat ${n}:`) });
	const centre = async (n: number) => {
		const box = (await seat(n).boundingBox())!;
		return { x: box.x + box.width / 2, y: box.y + box.height / 2 };
	};
	const board = (await page.locator('.board').boundingBox())!;
	const to = { x: board.x + board.width / 2, y: board.y + board.height * 0.3 };
	const sheet = page.locator('[data-scope="drawer"][data-part="content"]');

	// A hold let go where it was moves nothing and opens nothing.
	const start = await centre(1);
	await page.mouse.move(start.x, start.y);
	await page.mouse.down();
	await page.waitForTimeout(700);
	await page.mouse.up();
	expect(await centre(1)).toEqual(start);
	await expect(sheet).toBeHidden();

	// A quick drag, before the hold, moves nothing either.
	await page.mouse.move(start.x, start.y);
	await page.mouse.down();
	await page.mouse.move(to.x, to.y, { steps: 4 });
	await page.mouse.up();
	expect(await centre(1)).toEqual(start);

	const seat2 = await centre(2);
	await page.mouse.move(start.x, start.y);
	await page.mouse.down();
	await page.waitForTimeout(700);
	// Held: the seat lifts and the rest of the board darkens (Trevor, 2026-10-26).
	await expect(page.locator('.board')).toHaveClass(/holding/);
	await expect(page.locator('.slot.dragging')).toHaveCount(1);
	await expect(page.locator('.slot:not(.dragging)').first()).toHaveCSS('opacity', '0.35');
	await page.mouse.move((start.x + to.x) / 2, (start.y + to.y) / 2, { steps: 4 });
	await page.mouse.move(to.x, to.y, { steps: 4 });
	await page.mouse.up();
	const moved = await centre(1);
	expect(Math.abs(moved.x - to.x)).toBeLessThan(4);
	expect(Math.abs(moved.y - to.y)).toBeLessThan(4);
	expect(await centre(2)).toEqual(seat2);
	await expect(sheet).toBeHidden();
	await expect(page.locator('.board')).not.toHaveClass(/holding/);
	// A tap still opens the seat.
	await openSeat(page, 1);
	await closeSheet(page);
});

test("a dragged seat's reminders go along with it, and fit around it again once dropped", async ({
	page
}) => {
	// Trevor (2026-10-26): mid-drag, the reminders moved away from the token, then came back.
	await startGame(page);
	const sheet = await openSeat(page, 1);
	await sheet.getByRole('button', { name: 'Choose' }).first().tap();
	await page
		.getByRole('dialog', { name: 'Character for Seat 1' })
		.getByRole('button', { name: 'Outlaw', exact: true })
		.tap();
	await closeSheet(page);
	await page
		.getByRole('list', { name: 'Reminder bank' })
		.locator('[data-testid="board-reminder"][aria-label="Dead reminder"]')
		.first()
		.tap();
	await boardSeat(page, 1).tap();
	// The Beast died, so the game may be over: not this time, and Undo is still there after it.
	await page
		.getByRole('alertdialog', { name: 'End game?' })
		.getByRole('button', { name: 'Cancel' })
		.tap();
	await undoDead(page, 1);
	const chip = page.locator('.chip-slot[data-seat="1"]');
	await expect(chip).toHaveCount(1);

	const seat = page.getByRole('button', { name: /^Seat 1:/ });
	const centre = async (l: Locator) => {
		const box = (await l.boundingBox())!;
		return { x: box.x + box.width / 2, y: box.y + box.height / 2 };
	};
	const from = await centre(seat);
	const before = await centre(chip);
	const board = (await page.locator('.board').boundingBox())!;
	const to = { x: board.x + board.width / 2, y: board.y + board.height * 0.35 };
	await page.mouse.move(from.x, from.y);
	await page.mouse.down();
	await expect(page.locator('.board')).toHaveClass(/holding/);
	await page.mouse.move((from.x + to.x) / 2, (from.y + to.y) / 2, { steps: 4 });
	await page.mouse.move(to.x, to.y, { steps: 4 });
	// Mid-drag the reminder keeps its place beside the token.
	const now = await centre(seat);
	const mid = await centre(chip);
	expect(Math.abs(now.y - from.y)).toBeGreaterThan(40);
	expect(Math.abs(mid.x - now.x - (before.x - from.x))).toBeLessThan(3);
	expect(Math.abs(mid.y - now.y - (before.y - from.y))).toBeLessThan(3);
	await page.mouse.up();
	await expect(chip).toHaveCount(1);
});

test('the walk-through shows the character as its row, its player on the band, with the count at the top right', async ({
	page
}) => {
	phoneStrip();
	// Trevor (2026-11-02): the strip's character is the shared character row with its ability
	// turned off, the player on its band; the count is the night's, so it sits beside the band,
	// right-aligned before ⋯ and X (Trevor, 2026-10-20), never on it.
	await startGame(page);
	const sheet = await openSeat(page, 1);
	await nameSeat(sheet, 'Samantha Longname-Example');
	await sheet.getByRole('button', { name: 'Choose' }).first().tap();
	await page
		.getByRole('dialog', { name: 'Character for Samantha Longname-Example' })
		.getByRole('button', { name: 'Card Reader', exact: true })
		.tap();
	await closeSheet(page);
	const strip = await walkTo(page, 'Card Reader');
	const row = strip.locator('.row');
	await expect(row.locator('.band')).toContainText('Card Reader');
	await expect(row.locator('.band')).toContainText('Samantha');
	await expect(row.locator('.ring-ability')).toHaveCount(0);
	await expect(row.locator('.band .count')).toHaveCount(0);
	// The count is the token's leaf number, among the characters that wake (Trevor,
	// 2026-11-04): Dusk, Henchman info, Beast info and Dawn are tonight's steps too, but uncounted.
	await expect(strip.locator('.count')).toHaveText('1/1');
	expect(Number(await strip.getAttribute('data-steps'))).toBeGreaterThan(1);
	// What to do comes before any information, such as suggestions (Trevor, 2026-10-20).
	const order = await strip.locator('.body').evaluate((body) => {
		const kids = [...body.children];
		const at = (selector: string) => kids.findIndex((kid) => kid.matches(selector));
		return { text: at('.text'), info: at('[data-testid^="night-"]') };
	});
	expect(order.text).toBeGreaterThan(-1);
	if (order.info > -1) expect(order.text).toBeLessThan(order.info);
	// The text starts under the row, and the count sits level with the band.
	const band = (await row.locator('.band').boundingBox())!;
	const ring = (await row.locator('.ring').boundingBox())!;
	const text = (await strip.locator('.text').boundingBox())!;
	expect(text.y).toBeGreaterThanOrEqual(band.y + band.height - 1);
	const count = (await strip.locator('.count').boundingBox())!;
	expect(Math.abs(count.y + count.height / 2 - (band.y + band.height / 2))).toBeLessThan(6);
	expect(count.x).toBeGreaterThanOrEqual(band.x + band.width - 1);
	expect(ring.x).toBeLessThan(band.x);
	const more = (await strip.getByRole('button', { name: 'Character reminders' }).boundingBox())!;
	expect(count.x + count.width).toBeLessThanOrEqual(more.x + 1);
	expect(count.y).toBeLessThan(more.y + more.height);
});

test("putting a dead character's reminder on the board asks first", async ({ page }) => {
	// Trevor (2026-10-20): a dead Hexer curses no one
	//, so placing her Cursed asks; the
	// Heartbreaker's Drunk goes down once she dies
	//, so it never asks.
	await startGame(page, 'Loose Talk');
	for (const [number, name] of [
		[1, 'Hexer'],
		[3, 'Heartbreaker']
	] as const) {
		const sheet = await openSeat(page, number);
		await sheet.getByRole('button', { name: 'Choose' }).first().tap();
		await page
			.getByRole('dialog', { name: `Character for Seat ${number}` })
			.getByRole('button', { name, exact: true })
			.tap();
		await sheet.getByRole('combobox', { name: 'Status: Alive' }).tap();
		await page.getByRole('listbox').getByRole('option', { name: 'Executed' }).tap();
		if (number === 3) {
			// Skip the Heartbreaker's "Put Drunk on" question; Drunk is placed by hand below.
			const choose = page
				.getByRole('dialog')
				.filter({ has: page.getByRole('heading', { name: /^Put\b.*\bDrunk\b.*\bon$/ }) });
			await expect(choose).toBeVisible();
			await page.keyboard.press('Escape');
			await expect(choose).toBeHidden();
		}
		await closeSheet(page);
	}
	const bank = page.getByRole('list', { name: 'Reminder bank' });
	const put = (label: string) =>
		tapToSeat(page, bank.getByRole('button', { name: `${label} reminder` }), 2);
	const onBoard = (label: string) => page.locator(`.chip-slot [aria-label="${label} reminder"]`);
	const ask = page.getByRole('alertdialog', { name: /^Place/ });

	// Cancel takes it back off; Confirm keeps it.
	await put('Cursed');
	await expect(ask).toContainText('is dead.');
	await closeSettings(await aidInSettings(page, ask, "Ask before a dead character's reminder"));
	await ask.getByRole('button', { name: 'Cancel' }).tap();
	await expect(onBoard('Cursed')).toHaveCount(0);
	await put('Cursed');
	await ask.getByRole('button', { name: 'Confirm', exact: true }).tap();
	await expect(onBoard('Cursed')).toHaveCount(1);

	await put('Drunk');
	await expect(onBoard('Drunk')).toHaveCount(1);
	await expect(page.getByRole('alertdialog')).toHaveCount(0);
});

test('Start game with setup reminders still to place asks first, listing them', async ({
	page
}) => {
	// Trevor (2026-10-20): a reminder, never a lock. The Card Reader's Red Herring is placed
	// at setup.
	await startGame(page);
	const sheet = await openSeat(page, 1);
	await sheet.getByRole('button', { name: 'Choose' }).first().tap();
	await page
		.getByRole('dialog', { name: 'Character for Seat 1' })
		.getByRole('button', { name: 'Card Reader', exact: true })
		.tap();
	await closeSheet(page);
	await bankNight(page, 'Start game').tap();
	const ask = page.getByRole('alertdialog', { name: 'Start the game?' });
	await expect(ask.getByTestId('setup-left')).toContainText('Red Herring');
	await ask.getByRole('button', { name: 'Cancel' }).tap();
	await expect(walkThrough(page)).toHaveCount(0);
	await bankNight(page, 'Start game').tap();
	await ask.getByRole('button', { name: 'Confirm', exact: true }).tap();
	await expect(walkThrough(page)).toBeVisible();
});

test('Start game with players without a character asks first, listing them', async ({ page }) => {
	// Trevor (2026-11-01): a game started with empty seats warns, never locks.
	await startGame(page);
	const sheet = await openSeat(page, 1);
	await sheet.getByRole('button', { name: 'Choose' }).first().tap();
	await page
		.getByRole('dialog', { name: 'Character for Seat 1' })
		.getByRole('button', { name: 'Outlaw', exact: true })
		.tap();
	await closeSheet(page);
	await bankNight(page, 'Start game').tap();
	const ask = page.getByRole('alertdialog', { name: 'Start the game?' });
	await expect(ask).toContainText('Players without a character:');
	const empty = ask.getByTestId('no-character');
	await expect(empty).toContainText('Seat 2');
	await expect(empty).not.toContainText('Seat 1');
	await ask.getByRole('button', { name: 'Confirm', exact: true }).tap();
	await expect(walkThrough(page)).toBeVisible();
});

test(
	'a Rodeo Clown marked dead is offered to survive their first death',
	{ tag: '@rule-check' },
	async ({ page }) => {
		// Trevor (2026-10-22): the Rodeo Clown's first death,
		// never against the Hired Gun.
		await startGame(page, 'Bad Blood');
		for (const [number, name] of [
			[1, 'Rodeo Clown'],
			[2, 'Hired Gun'],
			[3, 'Revenant']
		] as const) {
			const sheet = await openSeat(page, number);
			await sheet.getByRole('button', { name: 'Choose' }).first().tap();
			await page
				.getByRole('dialog', { name: `Character for Seat ${number}` })
				.getByRole('button', { name, exact: true })
				.tap();
			await closeSheet(page);
		}
		const sheet = await openSeat(page, 1);
		await sheet.getByRole('combobox', { name: 'Status: Alive' }).tap();
		await page.getByRole('listbox').getByRole('option', { name: 'The Beast' }).tap();
		const ask = page.getByRole('alertdialog', { name: 'Use the Rodeo Clown’s ability?' });
		await expect(ask).toContainText('No Ability');
		await ask.getByRole('button', { name: 'Confirm', exact: true }).tap();
		await expect(ask).toBeHidden();
		await closeSheet(page);
		await expect(seatLabelled(page, 'Seat 1: no name, Rodeo Clown, 1 reminder')).toBeAttached();
		await expect(
			seatLabelled(page, 'Seat 1: no name, Rodeo Clown, 1 reminder')
		).not.toHaveAttribute('aria-label', /dead/);
	}
);

test(
	'a Dentist marked dead is offered Haircuts Tonight, staying dead',
	{ tag: '@rule-check' },
	async ({ page }) => {
		// Trevor (2026-11-06): "If the Barber dies, mark them with the HAIRCUTS TONIGHT reminder"
		//, by any death.
		await startGame(page, 'Loose Talk');
		for (const [number, name] of [
			[1, 'Dentist'],
			[2, 'Liar King']
		] as const) {
			const sheet = await openSeat(page, number);
			await sheet.getByRole('button', { name: 'Choose' }).first().tap();
			await page
				.getByRole('dialog', { name: `Character for Seat ${number}` })
				.getByRole('button', { name, exact: true })
				.tap();
			await closeSheet(page);
		}
		const sheet = await openSeat(page, 1);
		await sheet.getByRole('combobox', { name: 'Status: Alive' }).tap();
		await page.getByRole('listbox').getByRole('option', { name: 'The Beast' }).tap();
		const ask = page.getByRole('alertdialog', { name: 'Use the Dentist’s ability?' });
		await expect(ask).toContainText('Haircuts Tonight');
		await ask.getByRole('button', { name: 'Confirm', exact: true }).tap();
		await expect(ask).toBeHidden();
		await closeSheet(page);
		const barber = seatLabelled(page, 'Seat 1: no name, Dentist');
		await expect(barber).toHaveAttribute('aria-label', /dead/);
		await expect(barber).toHaveAttribute('aria-label', /1 reminder/);
	}
);

test(
	'a Heartbreaker marked dead asks whom to make drunk',
	{ tag: '@rule-check' },
	async ({ page }) => {
		// Trevor (2026-11-10): "If the Sweetheart dies, you choose any one player to become drunk"
		//, when it dies, not at its night step.
		await startGame(page, 'Loose Talk');
		for (const [number, name] of [
			[1, 'Heartbreaker'],
			[2, 'Liar King'],
			[3, 'Surveyor']
		] as const) {
			const sheet = await openSeat(page, number);
			await sheet.getByRole('button', { name: 'Choose' }).first().tap();
			await page
				.getByRole('dialog', { name: `Character for Seat ${number}` })
				.getByRole('button', { name, exact: true })
				.tap();
			await closeSheet(page);
		}
		const sheet = await openSeat(page, 1);
		await sheet.getByRole('combobox', { name: 'Status: Alive' }).tap();
		await page.getByRole('listbox').getByRole('option', { name: 'The Beast' }).tap();
		const choose = page
			.getByRole('dialog')
			.filter({ has: page.getByRole('heading', { name: /^Put\b.*\bDrunk\b.*\bon$/ }) });
		await choose.getByRole('button', { name: /Seat 3$/ }).tap();
		await expect(choose).toBeHidden();
		await closeSheet(page);
		await expect(seatLabelled(page, 'Seat 1: no name, Heartbreaker')).toHaveAttribute(
			'aria-label',
			/dead/
		);
		await expect(seatLabelled(page, 'Seat 3: no name, Surveyor')).toHaveAttribute(
			'aria-label',
			/1 reminder/
		);
	}
);

test(
	'with the Second Wind, a player who dies is reincarnated as a Stranger',
	{ tag: '@rule-check' },
	async ({ page }) => {
		// The first four to die come back as Strangers the Storyteller picks, same alignment
		//.
		await startGame(page, 'First Round');
		const sheet = await openSeat(page, 1);
		await sheet.getByRole('button', { name: 'Choose' }).first().tap();
		await page
			.getByRole('dialog', { name: 'Character for Seat 1' })
			.getByRole('button', { name: 'Card Counter', exact: true })
			.tap();
		await closeSheet(page);
		await menu(page, 'Add rule');
		const adding = page.getByRole('dialog', { name: 'Add rule' });
		await adding.getByRole('button', { name: 'Second Wind', exact: true }).tap();
		await expect(adding).toBeHidden();

		await (await openSeat(page, 1)).getByRole('combobox', { name: 'Status: Alive' }).tap();
		await page.getByRole('listbox').getByRole('option', { name: 'The Beast' }).tap();
		const picker = page.getByRole('dialog', { name: 'Reincarnate Seat 1 as' });
		// Each Stranger shows in the player's alignment, good here, not the Strangers' own colours.
		const gunslinger = picker.getByRole('button', { name: 'Quick Draw, Recommended' });
		await expect(picker.locator('[data-team="good"]').first()).toBeVisible();
		await expect(picker.locator('[data-team="traveller"]')).toHaveCount(0);
		await gunslinger.tap();
		await expect(picker).toBeHidden();
		await closeSheet(page);
		const seat = seatLabelled(page, 'Seat 1: no name, Quick Draw');
		await expect(seat).toBeAttached();
		await expect(seat).not.toHaveAttribute('aria-label', /dead/);
	}
);

test(
	'with the Second Wind, the Beast among the first four to die ends the game for good',
	{ tag: '@rule-check' },
	async ({ page }) => {
		// If the Beast is one of the first four to die, it is not reborn and the game ends with good
		// winning; a Right Hand would still keep it
		// going, as for any Beast's death (Trevor, 2026-10-31).
		await startGame(page, 'First Round');
		for (const [number, name] of [
			[1, 'Outlaw'],
			[2, 'Apothecary']
		] as const) {
			const sheet = await openSeat(page, number);
			await sheet.getByRole('button', { name: 'Choose' }).first().tap();
			await page
				.getByRole('dialog', { name: `Character for Seat ${number}` })
				.getByRole('button', { name, exact: true })
				.tap();
			await closeSheet(page);
		}
		await menu(page, 'Add rule');
		const adding = page.getByRole('dialog', { name: 'Add rule' });
		await adding.getByRole('button', { name: 'Second Wind', exact: true }).tap();
		await expect(adding).toBeHidden();

		await (await openSeat(page, 1)).getByRole('combobox', { name: 'Status: Alive' }).tap();
		await page.getByRole('listbox').getByRole('option', { name: 'Executed' }).tap();
		const prompt = page.getByRole('alertdialog', { name: 'End game?' });
		const line = prompt.locator('[data-rule="demon-dead"]');
		// The line shows the Second Wind's ability, so the Storyteller sees why.
		await expect(line).toContainText('come back at once as Strangers');
		await expect(line).toContainText('Good wins');
		await expect(page.getByRole('dialog', { name: 'Reincarnate Seat 1 as' })).toHaveCount(0);
	}
);

test(
	"with the Second Wind's optional rule chosen at the start, a reborn Beast passes to a Henchman",
	{ tag: '@rule-check' },
	async ({ page }) => {
		// The optional rule: if the Beast becomes a Stranger, a Henchman becomes the Beast
		//. It is chosen with the special rules.
		await page.goto('/new-game');
		await pickScript(page, 'First Round');
		await page.getByRole('button', { name: 'Create game' }).tap();
		await openBagStep(page, 'Characters');
		await page.getByRole('button', { name: 'Add an Edict' }).tap();
		const loric = page.getByRole('dialog', { name: 'All Edicts' });
		await loric.getByRole('searchbox').fill('Second Wind');
		await loric.getByRole('button', { name: /^Second Wind/ }).tap();
		await page.keyboard.press('Escape');
		await expect(loric).toBeHidden();
		await openBagStep(page, 'Players');
		await page.getByTestId('setup-special-rules').tap();
		const rules = page.getByRole('dialog', { name: 'Special rules' });
		const optional = rules.getByTestId('optional-rules');
		const hinduRule = optional.getByRole('checkbox', {
			name: 'Optional rule of Second Wind',
			includeHidden: true
		});
		await expect(hinduRule).not.toBeChecked();
		// The character's standard row with its ability, then the rule and its switch beneath
		// (Trevor, 2026-10-31): the rule in the ruleset's own words.
		await expect(optional.getByText(/first 4 players to die/i)).toBeVisible();
		await expect(optional.getByRole('paragraph')).toHaveText(
			/^If the Beast is one of the first players to die/
		);
		await optional.locator('[data-scope="switch"][data-part="control"]').tap();
		await expect(hinduRule).toBeChecked();
		await rules.getByRole('button', { name: 'Close' }).tap();
		await expect(rules).toBeHidden();
		await expect(page.getByTestId('setup-special-rules')).toHaveText('Special rules 1');
		await toBoard(page);

		for (const [number, name] of [
			[1, 'Outlaw'],
			[2, 'Apothecary']
		] as const) {
			const sheet = await openSeat(page, number);
			await sheet.getByRole('button', { name: 'Choose' }).first().tap();
			await page
				.getByRole('dialog', { name: `Character for Seat ${number}` })
				.getByRole('button', { name, exact: true })
				.tap();
			await closeSheet(page);
		}
		await (await openSeat(page, 1)).getByRole('combobox', { name: 'Status: Alive' }).tap();
		await page.getByRole('listbox').getByRole('option', { name: 'Executed' }).tap();
		await expect(page.getByRole('alertdialog', { name: 'End game?' })).toHaveCount(0);
		const picker = page.getByRole('dialog', { name: 'Reincarnate Seat 1 as' });
		await picker.getByRole('button', { name: 'Quick Draw, Recommended' }).tap();
		const ask = page.getByRole('alertdialog', { name: 'Choose the new Outlaw' });
		await expect(ask.getByRole('radio', { name: /Seat 2/, includeHidden: true })).toBeChecked();
		await ask.getByRole('button', { name: 'Confirm', exact: true }).tap();
		await expect(ask).toBeHidden();
		await closeSheet(page);
		await expect(seatLabelled(page, 'Seat 1: no name, Quick Draw')).not.toHaveAttribute(
			'aria-label',
			/dead/
		);
		await expect(seatLabelled(page, 'Seat 2: no name, Outlaw')).toBeAttached();
		await expect(page.getByRole('alertdialog')).toHaveCount(0);

		// Game info says the optional rule is in play.
		await openGameInfo(page);
		await expect(
			page.getByTestId('game-info').locator('[data-field="optional-rules"]')
		).toContainText('Second Wind');
	}
);

/** A First Round game with one special rule, these seats given these characters. */
async function startWithRule(
	page: Page,
	rule: string,
	cast: readonly (readonly [number, string])[]
) {
	await addSpecialRules(page);
	await page.goto('/new-game');
	await pickScript(page, 'First Round');
	await page.getByRole('button', { name: 'Create game' }).tap();
	await chooseRulesOnSetup(page, rule);
	await toBoard(page);
	for (const [number, name] of cast) {
		const sheet = await openSeat(page, number);
		await sheet.getByRole('button', { name: 'Choose' }).first().tap();
		await page
			.getByRole('dialog', { name: `Character for Seat ${number}` })
			.getByRole('button', { name, exact: true })
			.tap();
		await closeSheet(page);
	}
}

/** From a night's walk-through, through the day, to the next night's Dusk. */
async function nextNight(page: Page) {
	await endNight(page);
	const day = page.getByTestId('pane-day');
	await expect(day).toBeVisible();
	await closePane(page);
	if (await paneIsSheet(page)) await expect(day).toBeHidden();
	// The night's strip slides away before the next night can start.
	await expect(walkThrough(page)).toHaveCount(0);
	await walkTo(page, 'Dusk');
}

/** Every step name in tonight's walk-through, from the current step on. */
async function stepNames(page: Page): Promise<string[]> {
	const strip = walkThrough(page);
	const names: string[] = [];
	for (let i = 0; i < 30; i++) {
		names.push((await strip.locator('[data-walk-name]').textContent()) ?? '');
		if (await lastStep(strip)) break;
		await strip.getByRole('button', { name: 'Next step' }).tap();
	}
	return names;
}

// One Day More's Signal Failure (https://beardytas.com/garden-of-djinn/one-day-more/): "There
// is a 24 hour delay impacting all characters with abilities that know or learn information."
test(
	'with One Day More, the Card Counter’s first-night number is kept and given the next night',
	{ tag: '@rule-check' },
	async ({ page }) => {
		await startWithRule(page, 'One Day More', [
			[1, 'Card Counter'],
			[2, 'Outlaw']
		]);
		const shown = page.locator('[data-testid="show-to-player"][open]');
		const chef = await openStep(page, 'Card Counter');
		const held = chef.getByTestId('held-info');
		await expect(held).toContainText('Held from last night');
		await expect(held).toContainText('No information');
		await expect(held.getByTestId('held-note')).toHaveText(
			'Tonight’s information is kept for tomorrow night.'
		);
		await chef
			.getByRole('list', { name: 'Valid information' })
			.getByRole('button', { name: 'Show to player' })
			.tap();
		await expect(shown.locator('.detail')).toHaveText('0');
		await shown.locator('.close button').tap();
		await expect(shown).toHaveCount(0);
		await closeStep(page, chef);
		await nextNight(page);
		// The Card Counter doesn't wake on other nights, but does tonight, to receive last night's number.
		const again = await openStep(page, 'Card Counter');
		const kept = again.getByTestId('held-info');
		await expect(kept.locator('li')).toHaveCount(1);
		await expect(kept.locator('li')).toContainText('Shown 0');
		await kept.getByRole('button', { name: 'Show to player' }).tap();
		await expect(shown.locator('.detail')).toHaveText('0');
	}
);

test(
	'with The Phantom Detectives, living Citizens sleep and the dead keep waking',
	{ tag: '@rule-check' },
	async ({ page }) => {
		// https://schnauzerclub.neocities.org/scripts/thephantomdetectives (Trevor, 2026-10-22).
		await startWithRule(page, 'The Phantom Detectives', [
			[1, 'Barkeep'],
			[2, 'Apothecary'],
			[3, 'Outlaw']
		]);
		await walkTo(page, 'Dusk');
		const first = await stepNames(page);
		expect(first).toContain('Apothecary');
		expect(first).not.toContain('Barkeep');
		// Dead, the Apothecary keeps its ability and still wakes.
		await nextNight(page);
		const sheet = await openSeat(page, 2);
		await sheet.getByRole('combobox', { name: 'Status: Alive' }).tap();
		await page.getByRole('listbox').getByRole('option', { name: 'Executed' }).tap();
		await closeSheet(page);
		await walkTo(page, 'Apothecary');
	}
);

test(
	'with Trained Killer, the Beast’s step names the next character in script order',
	{ tag: '@rule-check' },
	async ({ page }) => {
		// https://beardytas.com/garden-of-djinn/trained-killer/ (Trevor, 2026-10-22).
		await startWithRule(page, 'Trained Killer', [
			[1, 'Outlaw'],
			[2, 'Card Counter'],
			[3, 'Barkeep']
		]);
		await walkTo(page, 'Dusk');
		await nextNight(page);
		// The Card Counter is above the Barkeep on First Round's script (TPI's order).
		const strip = await walkTo(page, 'Outlaw');
		await expect(strip.getByTestId('step-attack')).toHaveText('Attacks Seat 2 (Trained Killer)');
	}
);

test(
	'with Council of the Dead, night 4 starts with the dead waking together',
	{ tag: '@rule-check' },
	async ({ page }) => {
		// https://beardytas.com/garden-of-djinn/council-of-the-dead/ (Trevor, 2026-10-22).
		await startWithRule(page, 'Council of the Dead', [[1, 'Outlaw']]);
		await walkTo(page, 'Dusk');
		expect(await stepNames(page)).not.toContain('Council of the Dead');
		for (let night = 2; night <= 4; night++) await nextNight(page);
		await walkThrough(page).getByRole('button', { name: 'Next step' }).tap();
		await expect(walkThrough(page).locator('[data-walk-name]')).toHaveText('Council of the Dead');
	}
);

// One format for game modes and special rules (Trevor, 2026-11-01): a game mode may set a
// rule's parts (M61e: its rules block), and the night plays its step as it plays Council of
// the Dead's.
test(
	'a game mode that sets a night step adds it to the night, headed by the mode',
	{ tag: '@rule-check' },
	async ({ page }) => {
		const mode = {
			format: 2,
			id: 'dead-wake',
			name: 'Dead Wake',
			games: [{ id: 'wildheart-last-orders', version: GAME_VERSION }],
			sources: [],
			setup: { assignment: { kind: 'bag' } },
			rules: { nightWakes: [{ when: 'one-night', night: 1, dead: true }] }
		};
		await page.goto('/new-game');
		await page.evaluate((m) => {
			localStorage.setItem('grim-games:custom-modes:v1', JSON.stringify([m]));
		}, mode);
		await page.reload();
		await pickScript(page, 'First Round');
		// Every mode but Standard is marked Beta where it is picked (Trevor, 2026-12-16).
		await pickModes(page, 'Dead Wake (Beta)');
		await expect(modesAndRules(page)).toContainText('Dead Wake');
		await page.getByRole('button', { name: 'Create game' }).tap();
		await toBoard(page);
		const sheet = await openSeat(page, 1);
		await sheet.getByRole('button', { name: 'Choose' }).first().tap();
		await page
			.getByRole('dialog', { name: 'Character for Seat 1' })
			.getByRole('button', { name: 'Outlaw', exact: true })
			.tap();
		await closeSheet(page);
		await walkTo(page, 'Dusk');
		await walkThrough(page).getByRole('button', { name: 'Next step' }).tap();
		await expect(walkThrough(page).locator('[data-walk-name]')).toHaveText('Dead Wake');
	}
);

test('with Track nominations on, a seat sheet records who nominated whom under the ghost vote', async ({
	page
}) => {
	// Trevor (2026-10-22): "Make nomination tracking a setting. if enabled, just add beneath dead
	// vote the same area there to track it."
	await startGame(page);
	await expect((await openSeat(page, 1)).getByTestId('sheet-nominated')).toHaveCount(0);
	await closeSheet(page);
	await trackNominations(page);

	let sheet = await openSeat(page, 1);
	const nominated = sheet.getByTestId('sheet-nominated');
	await expect(nominated).toHaveText('None');
	await expect(sheet.getByTestId('sheet-nominated-by')).toHaveText('None');
	await nominated.tap();
	await page.getByRole('dialog', { name: 'Who did Seat 1 nominate?' }).getByText('Seat 3').tap();
	await expect(nominated).toHaveText('Seat 3');
	await closeSheet(page);
	// Trevor (2026-10-23): every living seat has the marks, greyed until they happen, side by
	// side in one pill that never changes size.
	const seats = page.getByTestId('seat');
	const marks = page.getByTestId('nomination-marks');
	await expect(marks).toHaveCount(8);
	const on = (seat: number, mark: string) =>
		seats
			.nth(seat - 1)
			.getByTestId(mark)
			.and(page.locator('[data-on]'));
	await expect(on(1, 'nominator-mark')).toHaveCount(1);
	await expect(on(1, 'nominated-mark')).toHaveCount(0);
	await expect(on(3, 'nominated-mark')).toHaveCount(1);
	await expect(on(2, 'nominator-mark')).toHaveCount(0);
	const finger = await seats.nth(0).getByTestId('nominator-mark').boundingBox();
	const gavel = await seats.nth(0).getByTestId('nominated-mark').boundingBox();
	// Side by side, not stacked.
	expect(Math.abs((finger?.y ?? 0) - (gavel?.y ?? 1))).toBeLessThan(1);
	expect(gavel!.x).toBeGreaterThan(finger!.x);
	const one = await seats.nth(0).getByTestId('nomination-marks').boundingBox();
	const two = await seats.nth(1).getByTestId('nomination-marks').boundingBox();
	expect(Math.abs((one?.width ?? 0) - (two?.width ?? 1))).toBeLessThan(1);
	// The nominee's sheet shows it from the other side.
	sheet = await openSeat(page, 3);
	await expect(sheet.getByTestId('sheet-nominated-by')).toHaveText('Seat 1');
	// None clears it.
	await sheet.getByTestId('sheet-nominated-by').tap();
	await page
		.getByRole('dialog', { name: /^Who nominated Seat 3\s?\?$/ })
		.getByRole('button', { name: 'None', exact: true })
		.tap();
	await expect(sheet.getByTestId('sheet-nominated-by')).toHaveText('None');
	await closeSheet(page);
	// The nomination is gone from both sides, so no mark is lit.
	await expect(marks).toHaveCount(8);
	await expect(page.locator('[data-testid="nomination-marks"] [data-on]')).toHaveCount(0);
});

// Trevor (2026-10-23): tapping a seat's nomination marks asks who that player nominated, and
// tracking feeds nomination abilities: a Citizen who nominates the Newlywed is executed
// straight away. The dead keep only the gavel,
// unless they nominated today before dying.
test(
	'tapping the nomination marks records a nomination, and the Newlywed executes a Citizen',
	{ tag: '@rule-check' },
	async ({ page }) => {
		await startGame(page);
		for (const [number, name] of [
			[1, 'Newlywed'],
			[2, 'Card Counter'],
			[4, 'Piano Player']
		] as const) {
			const sheet = await openSeat(page, number);
			await sheet.getByRole('button', { name: 'Choose' }).first().tap();
			await page
				.getByRole('dialog', { name: `Character for Seat ${number}` })
				.getByRole('button', { name, exact: true })
				.tap();
			await closeSheet(page);
		}
		await trackNominations(page);
		const seats = page.getByTestId('seat');
		await seats.nth(1).getByTestId('nomination-marks').tap();
		await page
			.getByRole('dialog', { name: 'Who did Seat 2 nominate?' })
			.getByText('Seat 1', { exact: true })
			.tap();
		const ask = page.getByRole('alertdialog', { name: /^Newlywed: execute .*Seat 2\s?\?$/ });
		await ask.getByRole('button', { name: 'Confirm' }).tap();
		await expect(ask).toBeHidden();
		await expect(seatLabelled(page, 'Seat 2: no name, Card Counter, dead')).toBeAttached();
		// The Newlywed is the cause of death (Trevor, 2026-10-27).
		const chef = await openSeat(page, 2);
		await expect(chef.getByRole('combobox', { name: 'Status: Dead: Newlywed' })).toBeVisible();
		await closeSheet(page);
		// The Newlywed's ability is used: her "No Ability" reminder is placed.
		await expect(seatLabelled(page, 'Seat 1: no name, Newlywed, 1 reminder')).toBeAttached();
		// Dead, but nominated today: the marks stay, the finger lit.
		await expect(
			seats.nth(1).getByTestId('nominator-mark').and(page.locator('[data-on]'))
		).toHaveCount(1);
		// A player who died without nominating may still be nominated, but not nominate
		// (Trevor, 2026-10-24): only the gavel.
		const empath = await openSeat(page, 4);
		await empath.getByRole('combobox', { name: 'Status: Alive' }).tap();
		await page.getByRole('listbox').getByRole('option', { name: 'The Beast' }).tap();
		await closeSheet(page);
		await expect(seats.nth(3).getByTestId('nominated-mark')).toHaveCount(1);
		await expect(seats.nth(3).getByTestId('nominator-mark')).toHaveCount(0);
		await expect(page.getByTestId('nomination-marks')).toHaveCount(8);
	}
);

// Trevor (2026-10-23): "town crier is giving valid info no when we haven't implemented
// nomination tracking". The Newspaper Editor's answer comes from the nominations recorded today
//: a Henchman's recorded nomination marks
// Henchman nominated and swaps his tokens (Trevor, 2026-10-24).
test(
	"the Newspaper Editor's step reads today's recorded nominations",
	{ tag: '@rule-check' },
	async ({ page }) => {
		await startGame(page, 'Loose Talk');
		// Dawn's token changes follow the Storyteller setting, off by default (Trevor, 2026-11-03).
		await removeReminders(page);
		for (const [number, name] of [
			[1, 'Newspaper Editor'],
			[2, 'Hexer'],
			[3, 'Body Hopper']
		] as const) {
			const sheet = await openSeat(page, number);
			await sheet.getByRole('button', { name: 'Choose' }).first().tap();
			await page
				.getByRole('dialog', { name: `Character for Seat ${number}` })
				.getByRole('button', { name, exact: true })
				.tap();
			await closeSheet(page);
		}
		const first = await walkTo(page, 'Dusk');
		await first.getByRole('button', { name: 'Next step' }).tap();
		await endNight(page);
		await closePane(page);
		// Dawn puts his "not nominated" token on (wiki How to Run).
		const token = (label: string) =>
			// Placed on the board, not waiting in the reminder bank.
			page.locator(
				`[data-testid="board-reminder"][aria-label="${label} reminder"]:not([aria-label="Reminder bank"] *)`
			);
		await expect(token('Henchmen Not Nominated')).toHaveCount(1);

		// The Hexer (a Henchman) nominates the Body Hopper.
		await trackNominations(page);
		const sheet = await openSeat(page, 2);
		await sheet.getByTestId('sheet-nominated').tap();
		await page.getByRole('dialog', { name: 'Who did Seat 2 nominate?' }).getByText('Seat 3').tap();
		await closeSheet(page);
		await expect(token('Henchman Nominated')).toHaveCount(1);
		await expect(token('Henchmen Not Nominated')).toHaveCount(0);
		const suggested = (await openStep(page, 'Newspaper Editor')).getByTestId('night-suggested');
		await expect(suggested).not.toContainText('No nominations recorded today');
		await expect(suggested).toContainText('Yes');
		await expect(suggested.locator('.because')).toContainText('Seat 2');
	}
);

// Trevor (2026-11-02): "flowergirl, is not populating the yes/no info token". Each answer the
// day's marks give is shown as the Yes/No card, only its answer
//.
test(
	'the Poll Watcher and Newspaper Editor steps show their answer as the Yes/No card',
	{ tag: '@rule-check' },
	async ({ page }) => {
		test.slow();
		await startGame(page, 'Loose Talk');
		for (const [number, name] of [
			[1, 'Poll Watcher'],
			[2, 'Newspaper Editor'],
			[3, 'Body Hopper']
		] as const) {
			const sheet = await openSeat(page, number);
			await sheet.getByRole('button', { name: 'Choose' }).first().tap();
			await page
				.getByRole('dialog', { name: `Character for Seat ${number}` })
				.getByRole('button', { name, exact: true })
				.tap();
			await closeSheet(page);
		}
		const first = await walkTo(page, 'Dusk');
		await first.getByRole('button', { name: 'Next step' }).tap();
		await endNight(page);
		await closePane(page);
		// Each step asks its day's fact (Trevor, 2026-11-03: not at Execution); No answers it.
		const shown = page.locator('[data-testid="show-to-player"][open]');
		for (const title of ['Poll Watcher', 'Newspaper Editor']) {
			const step = await openStep(page, title);
			const suggested = step.getByTestId('night-suggested');
			await suggested.getByTestId('day-mark-answer').getByRole('button', { name: 'No' }).tap();
			await expect(suggested).toContainText('No');
			await suggested.getByRole('button', { name: 'Show to player' }).tap();
			await expect(shown).toContainText('No');
			await shown.getByRole('button', { name: 'Close' }).tap();
			await closePane(page);
			// Beside the board the step stays in the pane until the walk moves on.
			if (await paneIsSheet(page)) await expect(step).toBeHidden();
		}
	}
);

// Trevor (2026-11-02): the Late Caller's chosen player is asked "Sleep with the Harlot?"; with a
// yes, the Late Caller is shown "This player is" with their character
//.
test(
	'the Late Caller step asks the chosen player, then shows the Late Caller their character',
	{ tag: '@rule-check' },
	async ({ page }) => {
		test.slow();
		await startGame(page, 'Loose Talk');
		for (const [number, name] of [
			[1, 'Late Caller'],
			[2, 'Surveyor']
		] as const) {
			const sheet = await openSeat(page, number);
			await sheet.getByRole('button', { name: 'Choose' }).first().tap();
			await page
				.getByRole('dialog', { name: `Character for Seat ${number}` })
				.getByRole('button', { name: new RegExp(`^${name}(, Recommended)?$`) })
				.tap();
			// The Late Caller is a Stranger: its alignment first.
			if (name === 'Late Caller')
				await page
					.getByRole('dialog', { name: 'Alignment' })
					.getByRole('button', { name: 'Good' })
					.tap();
			await closeSheet(page);
		}
		const first = await walkTo(page, 'Dusk');
		await first.getByRole('button', { name: 'Next step' }).tap();
		await endNight(page);
		await closePane(page);
		await walkTo(page, 'Late Caller');
		await openWalkStep(page);
		const step = nightStep(page, 'Late Caller');
		// Every card the step offers has its eye on the step's lines (Trevor, 2026-11-09).
		const lines = step.getByTestId('night-lines');
		const shown = page.locator('[data-testid="show-to-player"][open]');
		await lines
			.getByRole('button', { name: /^Show to player: Open the door to the Late Caller\?/ })
			.tap();
		await expect(shown).toHaveAccessibleName('Open the door to the Late Caller?');
		await shown.getByRole('button', { name: 'Close' }).tap();
		await lines.getByRole('button', { name: /^Show to player: This player is/ }).tap();
		await page
			.getByRole('dialog', { name: 'Late Caller chose' })
			.getByRole('button', { name: /Surveyor Seat 2/ })
			.tap();
		await expect(shown).toHaveAccessibleName('This player is: Surveyor');
	}
);

/** Turns on Settings > Storyteller > Track nominations. */
async function trackNominations(page: Page) {
	await page.getByRole('button', { name: /^(Open menu|Menu)$/ }).tap();
	await page
		.getByRole('dialog', { name: APP_NAME })
		.getByRole('button', { name: 'Settings' })
		.tap();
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

/** Records on `nominator`'s seat sheet that they nominated `nominee`. */
async function nominate(page: Page, nominator: number, nominee: number) {
	const sheet = await openSeat(page, nominator);
	await sheet.getByTestId('sheet-nominated').tap();
	await page
		.getByRole('dialog', { name: `Who did Seat ${nominator} nominate?` })
		.getByText(`Seat ${nominee}`, { exact: true })
		.tap();
}

// https://beardytas.com/garden-of-djinn/the-warrens/: while 5 or more live, an evil player who
// nominates a living evil player swaps characters with them (Trevor, 2026-10-23).
test(
	'with The Warrens, an evil nomination of an evil player offers to swap their characters',
	{ tag: '@rule-check' },
	async ({ page }) => {
		await startWithRule(page, 'The Warrens', [
			[1, 'Outlaw'],
			[2, 'Apothecary'],
			[3, 'Card Counter']
		]);
		await trackNominations(page);
		// A good nominee: nothing to swap.
		await nominate(page, 2, 3);
		await expect(page.getByRole('alertdialog')).toHaveCount(0);
		await closeSheet(page);
		await nominate(page, 2, 1);
		const ask = page.getByRole('alertdialog', { name: 'The Warrens: swap characters?' });
		// The rule asking sits at the top (Trevor, 2026-10-23).
		await expect(ask.getByTestId('rule-header')).toContainText('The Warrens');
		await ask.getByRole('button', { name: 'Confirm' }).tap();
		await expect(ask).toBeHidden();
		await closeSheet(page);
		await expect(seatLabelled(page, 'Seat 1: no name, Apothecary')).toBeAttached();
		await expect(seatLabelled(page, 'Seat 2: no name, Outlaw')).toBeAttached();
	}
);

// https://beardytas.com/garden-of-djinn/the-djinns-bargain/: a nominator may choose to die.
test(
	"with The Djinn's Bargain, a nomination asks whether the nominator chose to die",
	{ tag: '@rule-check' },
	async ({ page }) => {
		await startWithRule(page, 'The Djinn’s Bargain', [[1, 'Card Counter']]);
		await trackNominations(page);
		await nominate(page, 1, 2);
		const ask = page.getByRole('alertdialog', {
			name: /^The Djinn’s Bargain: did .*Seat 1\s?choose to die\?$/
		});
		await ask.getByRole('button', { name: 'Confirm' }).tap();
		await expect(ask).toBeHidden();
		await closeSheet(page);
		await expect(seatLabelled(page, 'Seat 1: no name, Card Counter, dead')).toBeAttached();
	}
);

// Trevor (2026-10-29): the bank pulls up to show every token, without scrolling; 2026-10-30: by
// a handle bar, the bank itself growing, not a caret and a second sheet. A token dragged out of
// it drops it back to its row until it is put down.
// Trevor (2026-10-31): the Right Hand's "Is the Demon" was cut off at the bin's edge.
test("the pulled-up bank fits every token's words, at the largest Reminder words settings", async ({
	page
}) => {
	await page.addInitScript(() => {
		const key = 'grim-games:preferences:v1';
		const prefs = JSON.parse(localStorage.getItem(key) ?? '{}');
		prefs.tokenAppearance = { ...prefs.tokenAppearance, reminderScale: 2, reminderLabelWidth: 3 };
		localStorage.setItem(key, JSON.stringify(prefs));
	});
	await startGame(page);
	const sheet = await openSeat(page, 1);
	await sheet.getByRole('button', { name: 'Choose' }).first().tap();
	await page
		.getByRole('dialog', { name: 'Character for Seat 1' })
		.getByRole('button', { name: 'Right Hand', exact: true })
		.tap();
	await closeSheet(page);
	const bin = await openBin(page);
	await expect(bin.getByText('Is The Beast', { exact: true })).toBeVisible();
	const groups = (await bin.getByTestId('reminder-groups').boundingBox())!;
	for (const label of await bin.locator('[data-testid="board-reminder"] .label').all()) {
		const box = (await label.boundingBox())!;
		expect(box.x).toBeGreaterThanOrEqual(groups.x);
		expect(box.x + box.width).toBeLessThanOrEqual(groups.x + groups.width);
	}
});

test('the reminder bank pulls up by its handle bar to show every token, and tokens drag out of it', async ({
	page
}, testInfo) => {
	await startGame(page);
	const handle = bankHandle(page);
	const bank = page.locator('[data-tray]');
	const bin = page.getByTestId('reminder-bin');
	await expect(handle).toHaveAttribute('aria-expanded', 'false');
	const rowTop = (await bank.boundingBox())!.y;

	// Pulled up: the bank itself grows over the board, its foot and run button where they were.
	const run = bank.getByRole('button', { name: 'Set up' });
	const runAt = (await run.boundingBox())!;
	const h = (await handle.boundingBox())!;
	await page.mouse.move(h.x + h.width / 2, h.y + h.height / 2);
	await page.mouse.down();
	await page.mouse.move(h.x + h.width / 2, h.y - 100, { steps: 6 });
	await page.mouse.up();
	await expect(bin).toBeVisible();
	await expect(handle).toHaveAttribute('aria-expanded', 'true');
	await expect(page.getByRole('list', { name: 'Reminder bank' })).toHaveCount(0);
	expect((await bank.boundingBox())!.y).toBeLessThan(rowTop - 20);
	expect((await run.boundingBox())!.y).toBeCloseTo(runAt.y, 0);
	// Under the bank's own captions, in rows.
	await expect(bin.getByText('∞', { exact: true })).toBeVisible();
	await page.screenshot({ path: testInfo.outputPath('bin-open.png') });

	// Dragged out: the bank drops back to its row, tokens and all, and stays down once it is
	// put down (Trevor, 2026-11-02: back to its closed state).
	const token = bin.getByRole('button', { name: 'Generic reminder' });
	const from = (await token.boundingBox())!;
	const to = (await seatLabelled(page, 'Seat 1:').boundingBox())!;
	await page.mouse.move(from.x + from.width / 2, from.y + from.height / 2);
	await page.mouse.down();
	await page.mouse.move(to.x + to.width / 2, to.y + to.height / 2 + 20, { steps: 6 });
	await expect(bank).toHaveClass(/lowered/);
	await expect(page.getByRole('list', { name: 'Reminder bank' })).toBeVisible();
	await page.mouse.move(to.x + to.width / 2, to.y + to.height / 2, { steps: 4 });
	await page.mouse.up();
	await expect(seatLabelled(page, 'Seat 1: no name, no character, 1 reminder')).toBeAttached();
	await expect(bank).not.toHaveClass(/lowered/);
	await expect(bin).toBeHidden();
	await expect(handle).toHaveAttribute('aria-expanded', 'false');
	await openBin(page);

	// A tap holds it, as in the row, and lowers the bank to its row, tokens and all, while a
	// seat is tapped (Trevor, 2026-10-30: not an empty pulled-up bank).
	await token.tap();
	await expect(inHand(page)).toBeVisible();
	await expect(bin).toBeHidden();
	await expect(
		page.getByRole('list', { name: 'Reminder bank' }).getByRole('button', { name: /reminder$/ })
	).not.toHaveCount(0);
	await boardSeat(page, 2).tap();
	await expect(seatLabelled(page, 'Seat 2: no name, no character, 1 reminder')).toBeAttached();
	await expect(inHand(page)).toBeHidden();
	await openBin(page);

	// Pulled down, a tap on its handle, Escape or a tap outside it puts it back down.
	const top = (await handle.boundingBox())!;
	await page.mouse.move(top.x + top.width / 2, top.y + top.height / 2);
	await page.mouse.down();
	await page.mouse.move(top.x + top.width / 2, top.y + 100, { steps: 6 });
	await page.mouse.up();
	await expect(bin).toBeHidden();
	await expect(page.getByRole('list', { name: 'Reminder bank' })).toBeVisible();
	await handle.tap();
	await expect(bin).toBeVisible();
	await handle.tap();
	await expect(bin).toBeHidden();
	await handle.tap();
	await page.keyboard.press('Escape');
	await expect(bin).toBeHidden();
	await handle.tap();
	const board = (await page.locator('.board').boundingBox())!;
	await page.mouse.click(board.x + board.width / 2, board.y + board.height * 0.15);
	await expect(bin).toBeHidden();
});

// Trevor (2026-10-22, plan D2): a crowded seat's reminders keep a thin line back to it.
// Trevor (2026-10-23): every reminder is always on the board, so there is no "+N" stack.
test('reminders keep a line back to their seat, and all of them stay on the board', async ({
	page
}) => {
	await startGame(page);
	const bank = page.getByRole('list', { name: 'Reminder bank' });
	for (let n = 0; n < 4; n++)
		await tapToSeat(page, bank.getByRole('button', { name: 'Generic reminder' }), 1);
	await expect(seatLabelled(page, 'Seat 1: no name, no character, 4 reminders')).toBeAttached();
	await expect(page.locator('.chip-slot[data-seat="1"]')).toHaveCount(4);
	// One line per reminder, from the seat's rim.
	await expect(page.locator('line[data-tether="1"]')).toHaveCount(4);
	await expect(page.locator('line[data-tether="2"]')).toHaveCount(0);
	// The lines draw under everything but the logo and background (Trevor, 2026-10-24): the
	// seats, with their names, ghost votes and marks, and the reminders paint over them.
	const under = await page.evaluate(() => {
		const lines = document.querySelector('svg.tethers')!;
		const zOf = (el: Element) => getComputedStyle(el).zIndex;
		return (
			[...lines.parentElement!.children]
				.filter((el) => el.matches('.slot, .chip-slot'))
				.every(
					(el) =>
						lines.compareDocumentPosition(el) & Node.DOCUMENT_POSITION_FOLLOWING &&
						(zOf(el) === 'auto' || Number(zOf(el)) >= 0)
				) && zOf(lines) === 'auto'
		);
	});
	expect(under).toBe(true);
	// Each line's edge is the character token's rim colour, not black (Trevor, 2026-11-18).
	const edge = await page.evaluate(() => {
		const probe = document.createElementNS('http://www.w3.org/2000/svg', 'line');
		probe.style.stroke = 'var(--token-face-shade, var(--border))';
		document.querySelector('svg.tethers')!.append(probe);
		const rim = getComputedStyle(probe).stroke;
		probe.remove();
		return { rim, edge: getComputedStyle(document.querySelector('svg.tethers line.edge')!).stroke };
	});
	expect(edge.edge).toBe(edge.rim);

	// While one reminder is dragged, the seat's other lines stay (Trevor, 2026-11-18); only the
	// dragged one, which has left its spot, loses its line.
	const chip = (await page.locator('.chip-slot[data-seat="1"]').first().boundingBox())!;
	await page.mouse.move(chip.x + chip.width / 2, chip.y + chip.height / 2);
	await page.mouse.down();
	await page.mouse.move(chip.x + chip.width / 2 + 60, chip.y + chip.height / 2 + 60, { steps: 6 });
	await expect(page.locator('line[data-tether="1"]')).toHaveCount(3);
	await page.mouse.move(chip.x + chip.width / 2, chip.y + chip.height / 2, { steps: 6 });
	await page.mouse.up();
	await expect(page.locator('line[data-tether="1"]')).toHaveCount(4);

	const dialog = await openBoardTheme(page, 'Board');
	await expect(dialog.getByText('Stack crowded reminders')).toHaveCount(0);

	// When the lines show is the Storyteller's choice (Trevor, 2026-10-29): Never takes them off.
	await dialog.getByRole('combobox', { name: 'Reminder lines' }).tap();
	await page.getByRole('option', { name: 'Never', exact: true }).tap();
	await closePane(page);
	await expect(page.locator('line[data-tether]')).toHaveCount(0);
});

// Once per game it chooses a living player; the
// Runaway Heiress, if chosen, becomes a not-in-play Citizen. Only the Runaway Heiress is offered, and only
// Citizens no one plays.
test(
	"the Pony Express Rider's step turns the Runaway Heiress into a not-in-play Citizen",
	{ tag: '@rule-check' },
	async ({ page }) => {
		await startGame(page);
		for (const [seat, name] of [
			[1, 'Pony Express Rider'],
			[2, 'Runaway Heiress'],
			[3, 'Card Counter']
		] as const) {
			const sheet = await openSeat(page, seat);
			await sheet.getByRole('button', { name: 'Choose' }).first().tap();
			const picker = page.getByRole('dialog', { name: `Character for Seat ${seat}` });
			const button = picker.getByRole('button', { name, exact: true });
			// The picker keeps its "not on the script" switch between seats.
			if (!(await button.count()))
				await picker.getByText('Include characters not on the script').tap();
			await button.tap();
			await closeSheet(page);
		}

		// The step's middle is a character badge in its night text on a phone, which opens that
		// character instead; its name opens the step.
		const strip = await walkTo(page, 'Pony Express Rider');
		// The Henchmen learn of the Runaway Heiress at Henchman
		// info, so the Runaway Heiress's own step doesn't follow (it wakes only for a Runaway Heiress made mid-game).
		const name = strip.locator('[data-walk-name]');
		await strip.getByRole('button', { name: 'Next step' }).tap();
		await expect(name).not.toHaveText('Pony Express Rider');
		await expect(name).not.toHaveText('Runaway Heiress');
		await strip.getByRole('button', { name: 'Previous step' }).tap();
		await expect(name).toHaveText('Pony Express Rider');
		await openWalkStep(page);
		const step = nightStep(page, 'Pony Express Rider');
		await expect(step).toBeVisible();
		await expect(step.getByTestId('change-character')).toContainText('None');
		await step.getByTestId('change-character').getByRole('button', { name: 'Choose' }).tap();
		const seats = page.getByRole('dialog', { name: 'Changes character' });
		await expect(seats.getByRole('button', { name: /Seat 1/ })).toHaveCount(0);
		await seats.getByRole('button', { name: /Seat 2/ }).tap();
		const townsfolk = page.getByRole('dialog', { name: 'Choose a character' });
		await expect(townsfolk.getByRole('button', { name: 'Card Counter', exact: true })).toHaveCount(
			0
		);
		await townsfolk.getByRole('button', { name: 'Piano Player', exact: true }).tap();
		await expect(step.getByTestId('change-character')).toContainText('Piano Player');
		await closePane(page);
		const seat = await openSeat(page, 2);
		await expect(seat).toContainText(/Citizen · Good · Seat 2[\s\S]*Piano Player/);
	}
);

// Each night but the first, the Storyteller
// changes any player's character, but never the player the Trickster marked Not Me by day.
test(
	"the Trickster's step changes any player's character but the one marked Not Me",
	{ tag: '@rule-check' },
	async ({ page }) => {
		test.slow();
		await startGame(page);
		for (const [seat, name] of [
			[1, 'Trickster'],
			[2, 'Card Counter'],
			[3, 'Piano Player'],
			[4, 'Outlaw']
		] as const) {
			const sheet = await openSeat(page, seat);
			await sheet.getByRole('button', { name: 'Choose' }).first().tap();
			const picker = page.getByRole('dialog', { name: `Character for Seat ${seat}` });
			const button = picker.getByRole('button', { name, exact: true });
			// The picker keeps its "not on the script" switch between seats.
			if (!(await button.count()))
				await picker.getByText('Include characters not on the script').tap();
			await button.tap();
			// A Stranger's alignment is asked as it is chosen.
			if (name === 'Trickster')
				await page
					.getByRole('dialog', { name: 'Alignment' })
					.getByRole('button', { name: 'Good' })
					.tap();
			await closeSheet(page);
		}
		await walkTo(page, 'Dusk');
		await nextNight(page);
		await putReminder(page, 'Not Me', 2);

		await walkTo(page, 'Trickster');
		await openWalkStep(page);
		const step = nightStep(page, 'Trickster');
		await step.getByTestId('change-character').getByRole('button', { name: 'Choose' }).tap();
		const seats = page.getByRole('dialog', { name: 'Changes character' });
		await expect(seats.getByRole('button', { name: /Seat 2/ })).toHaveCount(0);
		await seats.getByRole('button', { name: /Seat 3/ }).tap();
		await page
			.getByRole('dialog', { name: 'Choose a character' })
			.getByRole('button', { name: 'Barkeep', exact: true })
			.tap();
		await expect(step.getByTestId('change-character')).toContainText('Barkeep');
		await closePane(page);
		const seat = await openSeat(page, 3);
		await expect(seat).toContainText(/Citizen · Good · Seat 3[\s\S]*Barkeep/);
	}
);

// When the Homesteader dies at night, an alive good
// player becomes a Homesteader. Its step offers only the alive good players.
test(
	"the Homesteader's step makes an alive good player the new Homesteader",
	{ tag: '@rule-check' },
	async ({ page }) => {
		await startGame(page);
		for (const [seat, name] of [
			[1, 'Homesteader'],
			[2, 'Card Counter'],
			[3, 'Apothecary'],
			[4, 'Outlaw'],
			[5, 'Piano Player']
		] as const) {
			const sheet = await openSeat(page, seat);
			await sheet.getByRole('button', { name: 'Choose' }).first().tap();
			const picker = page.getByRole('dialog', { name: `Character for Seat ${seat}` });
			const button = picker.getByRole('button', { name, exact: true });
			// The picker keeps its "not on the script" switch between seats.
			if (!(await button.count()))
				await picker.getByText('Include characters not on the script').tap();
			await button.tap();
			await closeSheet(page);
		}
		await walkTo(page, 'Dusk');
		await nextNight(page);
		// The Beast kills the Homesteader tonight; the Piano Player is already dead.
		for (const seat of [1, 5]) {
			const sheet = await openSeat(page, seat);
			await sheet.getByRole('combobox', { name: 'Status: Alive' }).tap();
			await page.getByRole('listbox').getByRole('option', { name: 'The Beast' }).tap();
			await closeSheet(page);
		}

		await walkTo(page, 'Homesteader');
		await openWalkStep(page);
		const step = nightStep(page, 'Homesteader');
		const row = step.getByTestId('pass-on');
		await expect(row).toContainText('None');
		await row.getByRole('button', { name: 'Choose' }).tap();
		const seats = page.getByRole('dialog', { name: 'New character' });
		await expect(seats.locator('li button')).toHaveCount(1);
		await seats.getByRole('button', { name: /Seat 2/ }).tap();
		await expect(row).toContainText('Homesteader');
		await expect(row.getByRole('button', { name: 'Choose' })).toHaveCount(0);
		await closePane(page);
		const seat = await openSeat(page, 2);
		await expect(seat).toContainText(/Citizen · Good · Seat 2[\s\S]*Homesteader/);
	}
);

// If the Dentist died today or tonight, the Beast
// may choose 2 players (not another Beast) to swap characters. Alignments stay; the Beast is
// faded, still choosable as an override.
test(
	"the Dentist's step swaps two players' characters, keeping alignments",
	{ tag: '@rule-check' },
	async ({ page }) => {
		// Two nights and four seats to cast.
		test.slow();
		await startGame(page);
		for (const [seat, name] of [
			[1, 'Dentist'],
			[2, 'Card Counter'],
			[3, 'Apothecary'],
			[4, 'Outlaw']
		] as const) {
			const sheet = await openSeat(page, seat);
			await sheet.getByRole('button', { name: 'Choose' }).first().tap();
			const picker = page.getByRole('dialog', { name: `Character for Seat ${seat}` });
			const button = picker.getByRole('button', { name, exact: true });
			// The picker keeps its "not on the script" switch between seats.
			if (!(await button.count()))
				await picker.getByText('Include characters not on the script').tap();
			await button.tap();
			await closeSheet(page);
		}
		await walkTo(page, 'Dusk');
		await nextNight(page);
		const sheet = await openSeat(page, 1);
		await sheet.getByRole('combobox', { name: 'Status: Alive' }).tap();
		await page.getByRole('listbox').getByRole('option', { name: 'Executed' }).tap();
		// Its death asks to place Haircuts Tonight.
		await page
			.getByRole('alertdialog', { name: 'Use the Dentist’s ability?' })
			.getByRole('button', { name: 'Confirm', exact: true })
			.tap();
		await closeSheet(page);

		await walkTo(page, 'Dentist');
		await openWalkStep(page);
		const step = nightStep(page, 'Dentist');
		await expect(step).toBeVisible();
		const swap = step.getByTestId('swap-characters');
		await expect(swap).toContainText('None');
		await swap.getByRole('button', { name: 'Choose' }).tap();
		const first = page.getByRole('dialog', { name: 'Swaps character' });
		await expect(first.getByRole('button', { name: /Seat 4/ })).toBeVisible();
		await first.getByRole('button', { name: /Seat 2/ }).tap();
		const second = page.getByRole('dialog', { name: 'Swaps with' });
		await expect(second.getByRole('button', { name: /Seat 2/ })).toHaveCount(0);
		await second.getByRole('button', { name: /Seat 3/ }).tap();
		await expect(swap).toContainText('Apothecary');
		await expect(swap).toContainText('Card Counter');
		await closePane(page);
		await expect(await openSeat(page, 2)).toContainText(
			/Henchman · Good · Seat 2[\s\S]*Apothecary/
		);
		await closeSheet(page);
		await expect(await openSeat(page, 3)).toContainText(
			/Citizen · Evil · Seat 3[\s\S]*Card Counter/
		);
	}
);

// If it died today or tonight, each Henchman and
// Beast player may choose another character of their own type to become.
test(
	"the Tailor's step lets each Henchman and Beast become another of their type",
	{ tag: '@rule-check' },
	async ({ page }) => {
		// Two nights and four seats to cast.
		test.slow();
		await startGame(page);
		for (const [seat, name] of [
			[1, 'Tailor'],
			[2, 'Card Counter'],
			[3, 'Apothecary'],
			[4, 'Outlaw']
		] as const) {
			const sheet = await openSeat(page, seat);
			await sheet.getByRole('button', { name: 'Choose' }).first().tap();
			const picker = page.getByRole('dialog', { name: `Character for Seat ${seat}` });
			const button = picker.getByRole('button', { name, exact: true });
			// The picker keeps its "not on the script" switch between seats.
			if (!(await button.count()))
				await picker.getByText('Include characters not on the script').tap();
			await button.tap();
			await closeSheet(page);
		}
		await walkTo(page, 'Dusk');
		await nextNight(page);
		const sheet = await openSeat(page, 1);
		await sheet.getByRole('combobox', { name: 'Status: Alive' }).tap();
		await page.getByRole('listbox').getByRole('option', { name: 'Executed' }).tap();
		// Its death asks to place Tea Party Tonight.
		await page
			.getByRole('alertdialog', { name: 'Use the Tailor’s ability?' })
			.getByRole('button', { name: 'Confirm', exact: true })
			.tap();
		await closeSheet(page);

		await walkTo(page, 'Tailor');
		await openWalkStep(page);
		const step = nightStep(page, 'Tailor');
		await expect(step).toBeVisible();
		const change = step.getByTestId('change-character');
		await expect(change).toContainText('None');
		await change.getByRole('button', { name: 'Choose' }).tap();
		const seats = page.getByRole('dialog', { name: 'Changes character' });
		await expect(seats.getByRole('button', { name: /Seat 2/ })).toHaveCount(0);
		await expect(seats.getByRole('button', { name: /Seat 4/ })).toBeVisible();
		await seats.getByRole('button', { name: /Seat 3/ }).tap();
		const minions = page.getByRole('dialog', { name: 'Choose a character' });
		await expect(minions.getByRole('button', { name: 'Apothecary', exact: true })).toHaveCount(0);
		await expect(minions.getByRole('button', { name: 'Card Counter', exact: true })).toHaveCount(0);
		await minions.getByRole('button', { name: 'Peeping Tom', exact: true }).tap();
		await expect(change).toContainText('Peeping Tom');
		// The Beast may still change.
		await expect(change.getByRole('button', { name: 'Choose' })).toBeVisible();
		await closePane(page);
		await expect(await openSeat(page, 3)).toContainText(
			/Henchman · Evil · Seat 3[\s\S]*Peeping Tom/
		);
	}
);

// Once per game it chooses which Henchmen or which
// Beast are in play; the evil players keep their type.
test(
	"the Train Dispatcher's step changes a Henchman into another Henchman",
	{ tag: '@rule-check' },
	async ({ page }) => {
		await startGame(page);
		for (const [seat, name] of [
			[1, 'Train Dispatcher'],
			[2, 'Card Counter'],
			[3, 'Apothecary'],
			[4, 'Outlaw']
		] as const) {
			const sheet = await openSeat(page, seat);
			await sheet.getByRole('button', { name: 'Choose' }).first().tap();
			const picker = page.getByRole('dialog', { name: `Character for Seat ${seat}` });
			const button = picker.getByRole('button', { name, exact: true });
			// The picker keeps its "not on the script" switch between seats.
			if (!(await button.count()))
				await picker.getByText('Include characters not on the script').tap();
			await button.tap();
			await closeSheet(page);
		}
		await walkTo(page, 'Train Dispatcher');
		await openWalkStep(page);
		const step = nightStep(page, 'Train Dispatcher');
		const change = step.getByTestId('change-character');
		await change.getByRole('button', { name: 'Choose' }).tap();
		const seats = page.getByRole('dialog', { name: 'Changes character' });
		await expect(seats.getByRole('button', { name: /Seat 2/ })).toHaveCount(0);
		await seats.getByRole('button', { name: /Seat 3/ }).tap();
		await page
			.getByRole('dialog', { name: 'Choose a character' })
			.getByRole('button', { name: 'Right Hand', exact: true })
			.tap();
		await expect(change).toContainText('Right Hand');
		await closePane(page);
		await expect(await openSeat(page, 3)).toContainText(
			/Henchman · Evil · Seat 3[\s\S]*Right Hand/
		);
	}
);

// Each night it becomes the alignment of an
// alive neighbour. Its step shows its alignment and offers a neighbour's that differs.
test(
	"the Tent Revivalist's step offers a living neighbour's alignment",
	{ tag: '@rule-check' },
	async ({ page }) => {
		await startGame(page);
		for (const [seat, name] of [
			[1, 'Outlaw'],
			[2, 'Tent Revivalist'],
			[3, 'Card Counter']
		] as const) {
			const sheet = await openSeat(page, seat);
			await sheet.getByRole('button', { name: 'Choose' }).first().tap();
			const picker = page.getByRole('dialog', { name: `Character for Seat ${seat}` });
			const button = picker.getByRole('button', { name, exact: true });
			// The picker keeps its "not on the script" switch between seats.
			if (!(await button.count()))
				await picker.getByText('Include characters not on the script').tap();
			await button.tap();
			await closeSheet(page);
		}
		await walkTo(page, 'Tent Revivalist');
		await openWalkStep(page);
		const step = nightStep(page, 'Tent Revivalist');
		const row = step.getByTestId('neighbour-alignment');
		await expect(row).toContainText('Good');
		await row.getByRole('button', { name: 'Make evil' }).tap();
		await expect(row.getByRole('button', { name: 'Make good' })).toBeVisible();
		await closePane(page);
		await expect(await openSeat(page, 2)).toContainText(
			/Citizen · Evil · Seat 2[\s\S]*Tent Revivalist/
		);
	}
);

// On the 3rd night it points at a player and at
// a Beast on the character sheet; that player becomes the evil Beast.
test(
	"the Rainmaker's Night 3 step makes the chosen player the Beast it points at",
	{ tag: '@rule-check' },
	async ({ page }) => {
		await startGame(page);
		const sheet = await openSeat(page, 1);
		await sheet.getByRole('button', { name: 'Choose' }).first().tap();
		const picker = page.getByRole('dialog', { name: 'Character for Seat 1' });
		await picker.getByText('Include characters not on the script').tap();
		await picker.getByRole('button', { name: 'Rainmaker', exact: true }).tap();
		await closeSheet(page);
		await putRunReminder(page, 'Night 3', 1);

		const step = await openStep(page, 'Rainmaker');
		await expect(step.getByTestId('change-character')).toContainText('None');
		await step.getByTestId('change-character').getByRole('button', { name: 'Choose' }).tap();
		await page
			.getByRole('dialog', { name: 'Becomes the Beast' })
			.getByRole('button', { name: /Seat 2/ })
			.tap();
		// The Beast list can be handed to the Rainmaker: only Beasts, nothing of the grimoire.
		const demons = page.getByRole('dialog', { name: 'Choose a Beast' });
		await expect(demons.getByRole('button', { name: 'Outlaw', exact: true })).toBeVisible();
		await expect(demons).not.toContainText('Seat');
		await expect(demons.getByRole('button', { name: 'Rainmaker', exact: true })).toHaveCount(0);
		await demons.getByRole('button', { name: 'Outlaw', exact: true }).tap();
		await expect(step.getByTestId('change-character')).toContainText('Outlaw');
		await expect(
			step.getByTestId('change-character').getByRole('button', { name: 'Show to player' })
		).toBeVisible();
		await closePane(page);
		const seat = await openSeat(page, 2);
		await expect(seat).toContainText(/Beast · Evil · Seat 2[\s\S]*Outlaw/);
	}
);

// No Henchmen are dealt; on the first night the
// Recruiter makes players into evil Henchmen, one at a time, up to the usual number (one at 8).
test(
	"the Recruiter's first night step makes the usual number of Henchmen",
	{ tag: '@rule-check' },
	async ({ page }) => {
		test.slow();
		await startGame(page);
		for (const [seat, name] of [
			[1, 'Recruiter'],
			[2, 'Card Counter'],
			[3, 'Piano Player']
		] as const) {
			const sheet = await openSeat(page, seat);
			await sheet.getByRole('button', { name: 'Choose' }).first().tap();
			const picker = page.getByRole('dialog', { name: `Character for Seat ${seat}` });
			const button = picker.getByRole('button', { name, exact: true });
			if (!(await button.count()))
				await picker.getByText('Include characters not on the script').tap();
			await button.tap();
			await closeSheet(page);
		}
		await walkTo(page, 'Recruiter');
		await openWalkStep(page);
		const step = nightStep(page, 'Recruiter');
		const change = step.getByTestId('change-character');
		await expect(change).toContainText('None');
		await change.getByRole('button', { name: 'Choose' }).tap();
		const seats = page.getByRole('dialog', { name: 'Changes character' });
		await expect(seats.getByRole('button', { name: /Seat 1/ })).toHaveCount(0);
		await seats.getByRole('button', { name: /Seat 2/ }).tap();
		await page
			.getByRole('dialog', { name: 'Choose a character' })
			.getByRole('button', { name: 'Apothecary', exact: true })
			.tap();
		await expect(change).toContainText('Apothecary');
		// One Henchman is the usual number for 8 players, so no more are made.
		await expect(change.getByRole('button', { name: 'Choose' })).toHaveCount(0);
		await closePane(page);
		await expect(await openSeat(page, 2)).toContainText(
			/Henchman · Evil · Seat 2[\s\S]*Apothecary/
		);
	}
);

test("the night strip's text scrolls below the step's row, never behind it", async ({ page }) => {
	phoneStrip();
	// Trevor, 2026-11-08: "Can read text behind this when we shouldnt" (the Outlaw's long text
	// scrolled up under its band).
	await startGame(page);
	const sheet = await openSeat(page, 1);
	await sheet.getByRole('button', { name: 'Choose' }).first().tap();
	await page
		.getByRole('dialog', { name: 'Character for Seat 1' })
		.getByRole('button', { name: 'Apothecary', exact: true })
		.tap();
	await closeSheet(page);
	const strip = await walkTo(page, 'Apothecary');
	const [row, body] = await Promise.all([
		strip.locator('.row').boundingBox(),
		strip.locator('.body').boundingBox()
	]);
	expect(body!.y).toBeGreaterThanOrEqual(row!.y + row!.height - 1);
});
