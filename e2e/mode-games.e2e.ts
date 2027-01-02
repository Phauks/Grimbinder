import { expect, test, type Page } from '@playwright/test';
import { addGameFiles, WEREWOLF_FILE } from './game-files.ts';
import { pickNumber } from './number-select.ts';
import {
	chooseCollection,
	chooseGame,
	chooseGameCategory,
	chooseScript,
	modesAndRules,
	openModesAndRules,
	toBoard,
	openGameTab,
	showGames
} from './new-game.ts';
import { chooseExecution, startExecution } from './execution.ts';
import { closePane, openPane } from './players.ts';
import { tapStartGame } from './start-game.ts';
import { GAME_VERSION, mainGame, partsOf } from './shell.ts';
import { addGameModes } from './game-mode-files.ts';

/**
 * Modes and special rules name the games they are written for, each at a version of its rules
 * (Trevor, 2026-12-17: "modes will need to be verified against a version number of the game,
 * in case there are updates"). New game offers only the chosen game's modes, and marks one
 * written for other rules; Inspect says which games and versions.
 */
const panel = (page: Page) => page.getByRole('main');

// The app's game modes are in the Workshop (Trevor, 2026-12-25); these play them.
test.beforeEach(({ page }) => addGameModes(page));

test('New game offers only the chosen game’s modes', async ({ page }) => {
	await addGameFiles(page, 'werewolf');
	await page.goto('/new-game');
	let picks = await openModesAndRules(page);
	await expect(
		picks.getByRole('checkbox', { name: 'Sushi Buffet (Beta)', includeHidden: true })
	).toHaveCount(1);
	await picks.getByRole('button', { name: 'Close' }).tap();
	// Werewolf has no modes of its own yet: none is offered, and Standard changes nothing.
	await chooseGame(page, 'Werewolf');
	await chooseCollection(page, 'Werewolf');
	await chooseScript(page, 'Classic Werewolf');
	picks = await openModesAndRules(page);
	await expect(picks.getByTestId('game-modes')).toHaveText('No modes');
	await picks.getByRole('button', { name: 'Close' }).tap();
	// Standard is the chosen game's own normal rules (Trevor, 2026-12-17: it "still reads as
	// blood on the clocktower when werewolf game is selected").
	const about = panel(page).getByTestId('mode-about');
	await expect(about.getByTestId('inspect-about')).toHaveText('Normal rules for Werewolf');
	await expect(about.getByTestId('inspect-authors')).toHaveText('None');
	await expect(about.locator('a[href="https://www.eblong.com/zarf/werewolf.html"]')).toHaveCount(1);
	await expect(about).not.toContainText('Clocktower');
});

test(
	'a mode written for newer rules is marked, and Inspect names its games',
	{ tag: '@rule-check' },
	async ({ page }) => {
		await page.goto('/new-game');
		const picks = await openModesAndRules(page);
		await picks.getByRole('button', { name: 'Import', exact: true }).tap();
		const dialog = page.getByRole('dialog', { name: 'Import', exact: true });
		await dialog.getByTestId('import-text').fill(
			JSON.stringify({
				format: 2,
				id: 'later-buffet',
				name: 'Later Buffet',
				games: [{ id: 'wildheart-last-orders', version: GAME_VERSION + 1 }],
				sources: [],
				setup: { assignment: { kind: 'bag' } }
			})
		);
		await dialog.getByRole('button', { name: 'Confirm' }).tap();
		await expect(dialog).toHaveCount(0);
		await expect(
			picks.getByRole('checkbox', {
				name: 'Later Buffet (Beta, for newer rules)',
				includeHidden: true
			})
		).toBeChecked();
		await picks.getByRole('button', { name: 'Inspect Later Buffet' }).tap();
		const inspect = page.getByRole('dialog', { name: 'Later Buffet' });
		await expect(inspect.getByTestId('inspect-games')).toHaveText(
			`Last Orders, version ${GAME_VERSION + 1} (this app plays version ${GAME_VERSION})`
		);
		await inspect.getByRole('button', { name: 'Close' }).first().tap();
		await picks.getByRole('button', { name: 'Close' }).tap();
		await expect(modesAndRules(page)).toContainText('Later Buffet');
	}
);

// A mode that changes parts of its game plays them over the game's own (Trevor, 2026-12-17:
// games and modes "are the same"), and Inspect lists each changed part with the rest.
test('a mode that changes a part of its game shows the part in Inspect', async ({ page }) => {
	await addGameFiles(page, 'werewolf');
	await page.goto('/new-game');
	await chooseGame(page, 'Werewolf');
	await chooseCollection(page, 'Werewolf');
	await chooseScript(page, 'Classic Werewolf');
	const picks = await openModesAndRules(page);
	await picks.getByRole('button', { name: 'Import', exact: true }).tap();
	const dialog = page.getByRole('dialog', { name: 'Import', exact: true });
	await dialog.getByTestId('import-text').fill(
		JSON.stringify({
			format: 2,
			id: 'werewolf-on-the-block',
			name: 'Werewolf on the block',
			// Written while the app brought Werewolf, under the id it had then.
			games: [{ id: 'werewolf', version: 5 }],
			sources: [],
			setup: {},
			game: { day: { kind: 'block', votes: 'sequence' } }
		})
	);
	await dialog.getByRole('button', { name: 'Confirm' }).tap();
	await expect(dialog).toHaveCount(0);
	await picks.getByRole('button', { name: 'Inspect Werewolf on the block' }).tap();
	const inspect = page.getByRole('dialog', { name: 'Werewolf on the block' });
	const day = inspect.locator('[data-part="game.day"]');
	await expect(day).toContainText('How the day votes');
	await expect(day).toContainText('block');
});

/** Last Orders' parts, to make a game of one's own from. */
const mainParts = partsOf(mainGame);

// A game made in the Game designer is in New game's Game drop-down (Trevor, 2026-12-17: one
// builder makes games and modes), and the game started in it plays its parts.
test('a game of one’s own is in the Game drop-down and plays its own counts', async ({ page }) => {
	const minion = { kind: 'steps', start: 0, from: 6 };
	const setup = { ...mainGame.setup, counts: { ...mainGame.setup.counts, minion } };
	const game = {
		kind: 'game',
		format: 2,
		id: 'no-minions',
		name: 'No Henchmen',
		version: 1,
		categories: ['Execution games', 'Homebrew games'],
		about: 'Five players and no Henchman.',
		authors: [{ title: 'Ann', url: 'https://example.com/ann' }],
		sources: [],
		setup: {},
		game: { ...mainParts, setup }
	};
	await page.addInitScript(
		(games) => localStorage.setItem('grim-games:custom-games:v1', JSON.stringify(games)),
		[game, WEREWOLF_FILE]
	);
	await page.goto('/new-game');
	// Listed under each of its categories, which load the Game drop-down (Trevor, 2026-12-17:
	// "allow games to be categorized"; 2026-12-18: a drop-down for the category).
	const listed = async (category: string) => {
		await chooseGameCategory(page, category);
		return (
			await page.getByTestId('new-game-games').locator('[data-game-name]').allTextContents()
		).map((o) => o.trim());
	};
	expect(await listed('Homebrew games')).toEqual(['No Henchmen (Custom)']);
	expect(await listed('Execution games')).toContain('No Henchmen (Custom)');
	// One from the Workshop is named as the app's own games are.
	expect(await listed('Execution games')).toContain('Werewolf');
	await chooseGame(page, 'No Henchmen (Custom)');
	// The Game card says what its file does; the mode's card is still the mode's.
	const about = page.getByTestId('game-about');
	await expect(about.getByTestId('inspect-about')).toHaveText('Five players and no Henchman.');
	await expect(about.getByTestId('inspect-authors')).toHaveText('Ann · example.com');
	await openGameTab(page, 'Modes and rules');
	await expect(panel(page).getByTestId('mode-about').getByTestId('inspect-about')).toHaveText(
		'Normal rules for No Henchmen'
	);
	await page.getByRole('button', { name: 'Create game' }).tap();
	await expect(page).toHaveURL(/\/game\/[\w-]+\/setup$/);
	await pickNumber(page, 'Players', 5);
	const table = page.getByTestId('setup-table');
	await expect(table.locator('tbody [data-current]')).toHaveText(['4', '0', '0', '1']);
});

// A starred game is listed under Favourites (Trevor, 2026-12-18: "add a favorites category and
// a way to delineate a game as a favorite"), kept on the device.
test('a starred game is listed under Favourites, and stays starred', async ({ page }) => {
	await addGameFiles(page, 'werewolf');
	await page.goto('/new-game');
	await chooseGame(page, 'Werewolf');
	// The app can run it (Trevor, 2026-12-22), which its line says under its name.
	await showGames(page);
	await expect(
		page.getByRole('radio', {
			name: 'Werewolf 6 to 15 players Execution games · No host',
			exact: true
		})
	).toBeChecked();
	await openGameTab(page, 'About');
	const star = page.getByRole('button', { name: 'Add Werewolf to Favourites' });
	await star.tap();
	await expect(
		page.getByRole('button', { name: 'Remove Werewolf from Favourites' })
	).toHaveAttribute('aria-pressed', 'true');
	const favourites = async () => {
		await chooseGameCategory(page, 'Favourites');
		await expect(page.getByTestId('new-game-games').locator('[data-game-name]')).toHaveText([
			'Werewolf'
		]);
	};
	await favourites();
	await page.reload();
	await favourites();
});

/** Starts a five-player game of one's own, made of Last Orders' parts and `parts`. */
async function startOwnGame(page: Page, name: string, parts: Record<string, unknown>) {
	const game = {
		kind: 'game',
		format: 2,
		id: name.toLowerCase().replaceAll(' ', '-'),
		name,
		version: 1,
		sources: [],
		setup: {},
		game: { ...mainParts, ...parts }
	};
	await page.addInitScript(
		(g) => localStorage.setItem('grim-games:custom-games:v1', JSON.stringify([g])),
		game
	);
	await page.goto('/new-game');
	await chooseGame(page, `${name} (Custom)`);
	await page.getByRole('button', { name: 'Create game' }).tap();
	await pickNumber(page, 'Players', 5);
	await toBoard(page);
	const bank = page.getByRole('list', { name: 'Reminder bank' }).locator('..');
	const start = bank.getByRole('button', { name: 'Start game', exact: true });
	const setUp = bank.getByRole('button', { name: 'Set up', exact: true });
	await expect(start.or(setUp)).toBeVisible();
	if (await setUp.isVisible()) {
		await page.locator('[data-testid="seat"][aria-label*="no character"]').last().tap();
		const seatSheet = page.locator('[data-scope="drawer"][data-part="content"]');
		await seatSheet.getByRole('button', { name: 'Choose' }).first().tap();
		await page
			.getByRole('dialog', { name: /^Character for Seat \d+$/ })
			.getByRole('button', { name: /^Outlaw(, Recommended)?$/ })
			.tap();
		await page.keyboard.press('Escape');
		await expect(seatSheet).toBeHidden();
	}
	await tapStartGame(page, start);
	return { bank, phase: page.getByTestId('board-phase') };
}

// A game whose rounds open with a day (Trevor, 2026-12-18: "although this game uses a day night
// cycle, not all games may"): Start game begins Day 1, and the night after it is Night 1.
test('a game whose rounds open with a day starts on Day 1, then plays Night 1', async ({
	page
}) => {
	const { bank, phase } = await startOwnGame(page, 'Day Break', {
		rounds: {
			phases: [
				{ runs: 'day', name: 'Day {number}' },
				{ runs: 'night', name: 'Night {number}' }
			],
			nightOrder: { first: 'First night', other: 'Other nights' }
		}
	});
	// No night before it: the game opens on Day 1, with the day's Execution on the bank.
	await expect(phase).toHaveText('Day 1');
	await expect(bank.getByRole('button', { name: 'End night', exact: true })).toHaveCount(0);
	await startExecution(page);
	await chooseExecution(page);
	// The night after Day 1 is the game's first: Night 1.
	await expect(phase).toHaveText('Night 1');
});

/** Rounds with no night, in a game's own word for them. */
const roundsOnly = {
	phases: [{ runs: 'day', name: 'Round {number}' }],
	nightOrder: { first: 'First night', other: 'Other nights' }
};

// Trevor, 2026-12-22, "Only the tabs the game has": Round and History in the Game pane, and the
// bank's button ends the round and starts the next.
test('a game with no nights shows Round and History, and End Round starts the next', async ({
	page
}) => {
	const { bank, phase } = await startOwnGame(page, 'Round Table', {
		rounds: roundsOnly,
		day: { kind: 'none' },
		nominations: {},
		night: { kind: 'host' }
	});
	await expect(phase).toHaveText('Round 1');
	const pane = page.getByTestId('storyteller-pane');
	await expect(pane.getByTestId('pane-day')).toBeVisible();
	// A phone's bar picks Game itself; beside the board Game is one of the pane's own tabs.
	for (const name of ['Round', 'History'])
		await expect(pane.getByRole('tab', { name, exact: true })).toBeVisible();
	await expect(pane.getByRole('tab', { name: /^(Day|Night|Bluffs|Votes)$/ })).toHaveCount(0);
	// With no Votes, a secret choice starts from the round (Trevor, 2027-01-02).
	await pane.getByRole('button', { name: 'Secret choice', exact: true }).tap();
	const choice = page.getByRole('alertdialog', { name: 'Secret choice' });
	await choice.getByRole('button', { name: 'Cancel' }).tap();
	const endRound = async (round: string) => {
		await closePane(page);
		await bank.getByRole('button', { name: `End ${round}`, exact: true }).tap();
		await page
			.getByRole('alertdialog', { name: `End ${round}?` })
			.getByRole('button', { name: 'Confirm', exact: true })
			.tap();
	};
	await endRound('Round 1');
	await expect(phase).toHaveText('Round 2');
	// With no night, nobody can have died in one.
	await openPane(page);
	await expect(pane.getByTestId('announcements')).toBeAttached();
	await expect(pane).not.toContainText('in the night');
	await endRound('Round 2');
	await expect(phase).toHaveText('Round 3');
	await closePane(page);
	// Kept as it was after a reload.
	await page.reload();
	await expect(phase).toHaveText('Round 3');
	// Its settings name no votes, and offer none.
	const session = await openPane(page, 'Session');
	await expect(session).not.toContainText('Day and votes');
	await session.getByRole('button', { name: 'Round', exact: true }).tap();
	const settings = page.getByRole('dialog', { name: 'Round', exact: true });
	await expect(settings.getByText('Show History to players', { exact: true })).toBeVisible();
	await expect(settings.getByText('Track nominations', { exact: true })).toHaveCount(0);
});

test('a game with no nights whose rounds vote asks who was executed first @rule-check', async ({
	page
}) => {
	const { bank, phase } = await startOwnGame(page, 'Round Vote', { rounds: roundsOnly });
	await expect(phase).toHaveText('Round 1');
	await closePane(page);
	await bank.getByRole('button', { name: 'End Round 1', exact: true }).tap();
	await chooseExecution(page, 'Seat 1');
	await expect(phase).toHaveText('Round 2');
	await closePane(page);
	await expect(page.locator('[data-testid="seat"][aria-label^="Seat 1:"]')).toHaveAttribute(
		'aria-label',
		/dead/i
	);
});
