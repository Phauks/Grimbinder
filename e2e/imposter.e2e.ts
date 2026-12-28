import { expect, test, type Page } from '@playwright/test';
import imposter from '../src/lib/core/testing/games/imposter.game.json' with { type: 'json' };
import { addGameFiles } from './game-files.ts';
import { addPlayers, createGame } from './new-game.ts';
import { expectSeatsApart } from './seats-apart.ts';
import { openChat } from './storyteller-chat.ts';
import {
	closesForEveryone,
	hostRoom,
	lookAtCards,
	openTableSession,
	phoneJoins,
	toCall,
	toTable
} from './table-rooms.ts';

/**
 * Imposter, the secret word game (Trevor, 2026-12-17: "Let's start with easy games like the
 * secret word games"), on one phone passed round the table ("Each phone, plus pass one round"):
 * chosen from New game's Game drop-down, each player holds to see their card, the clues go
 * round, the table's vote is recorded, and a caught Imposter gets a last guess. The players
 * sit round the table (Trevor, 2026-12-22, "A Seats round the table"), and a tap on a seat votes.
 */
const PLAYERS = ['Alex', 'Bea', 'Cal'];

async function startImposter(page: Page, grid = false): Promise<void> {
	// Imposter has no script or game mode: its own screen sets up the players, words and rounds.
	await createGame(page, 'Imposter', /\/word-games\/wildheart-imposter$/);
	await expect(page.getByTestId('script-collection')).toHaveCount(0);
	const start = page.getByRole('button', { name: 'Start', exact: true });
	await expect(start).toBeDisabled();
	await expect(page.getByTestId('word-game-problem')).toHaveText('Imposter needs 3 to 20 players.');
	await addPlayers(page, PLAYERS);
	await expect(page.getByTestId('word-game-problem')).toHaveText('');
	if (grid) await page.getByText('Word grid', { exact: true }).tap();
	await start.tap();
}

const seat = (page: Page, index: number) => page.getByTestId(`table-seat-${index}`);

/** The points are a tab of their own on a phone, and a view of the pane beside a wide table. */
async function openPoints(page: Page): Promise<void> {
	await page.getByRole('tab', { name: 'Points', exact: true }).tap();
}

/** Back to the table on a phone, or to the turn in the pane beside it. */
async function openTurn(page: Page): Promise<void> {
	await page.getByRole('tab', { name: /^(Table|Turn)$/ }).tap();
}

/** The game as this device keeps it, to know who the Imposter is. */
async function saved(
	page: Page
): Promise<{ round: { imposter: number; word: string; first: number } }> {
	const { round } = await page.evaluate(() =>
		JSON.parse(localStorage.getItem('grim-games:wildheart-imposter-game:v1')!)
	);
	return { round: { ...round, imposter: round.roles.indexOf('imposter') } };
}

/** Each player sees their card in turn, then every clue round goes by. */
async function dealAndClues(page: Page, duringClues?: () => Promise<void>): Promise<void> {
	const { round } = await saved(page);
	const game = page.getByTestId('wildheart-imposter');
	for (const [seat, name] of PLAYERS.entries()) {
		await expect(game).toContainText(new RegExp(`Pass the device to\\s*${name}`));
		const hold = page.getByTestId('word-game-card');
		await hold.dispatchEvent('pointerdown', { pointerId: 1, isPrimary: true });
		await expect(page.getByTestId('word-game-secret')).toHaveText(
			seat === round.imposter ? /You are\s*the Imposter\s*Places/ : new RegExp(round.word)
		);
		await hold.dispatchEvent('pointerup', { pointerId: 1, isPrimary: true });
		await page
			.getByRole('button', {
				name: seat === 2 ? 'I’ve seen it, start the clues' : 'I’ve seen it, pass it on'
			})
			.tap();
	}
	await expect(game).toHaveAttribute('data-phase', 'clues');
	await expect(page.locator('[data-testid^="table-seat-"]')).toHaveCount(3);
	await expect(page.getByTestId('wildheart-imposter-now')).toHaveText(PLAYERS[round.first]);
	await duringClues?.();
	for (let clue = 0; clue < 5; clue++)
		await page.getByRole('button', { name: 'Next player' }).tap();
	// The seats say who has given their clue this time round, and whose turn it is.
	const last = (round.first + 2) % 3;
	for (const index of [0, 1, 2]) {
		if (index === last) await expect(seat(page, index)).toHaveAttribute('data-acting', 'true');
		else await expect(seat(page, index)).toContainText('Said');
	}
	await page.getByRole('button', { name: 'Last clue, on to the vote' }).tap();
	await expect(game).toHaveAttribute('data-phase', 'vote');
}

test.beforeEach(({ page }) => addGameFiles(page, 'imposter'));

test('a tied vote lets the Imposter get away with 2 points, and the next round starts', async ({
	page
}) => {
	await startImposter(page);
	await dealAndClues(page);
	const { round } = await saved(page);
	await page.getByText('No one, the vote tied', { exact: true }).tap();
	await page.getByRole('button', { name: 'Reveal the Imposter' }).tap();
	await expect(page.getByTestId('wildheart-imposter-outcome')).toHaveText(
		`${PLAYERS[round.imposter]} was the Imposter and got away.`
	);
	await expect(seat(page, round.imposter)).toContainText('+2');
	await openPoints(page);
	const rows = page.getByTestId('wildheart-imposter-points').locator('tr');
	await expect(rows.nth(round.imposter).locator('.total')).toHaveText('2');
	await openTurn(page);
	await page.getByRole('button', { name: 'Next round' }).tap();
	await expect(page.getByTestId('wildheart-imposter')).toHaveAttribute('data-phase', 'deal');
});

test('a word grid shows the table 16 words while the clues go round and at the last guess', async ({
	page
}) => {
	await startImposter(page, true);
	const { round } = await saved(page);
	await expect(page.getByTestId('wildheart-imposter-grid')).toHaveCount(0);
	await dealAndClues(page, async () => {
		const cells = page.getByTestId('wildheart-imposter-grid').locator('li');
		await expect(cells).toHaveCount(16);
		await expect(page.getByTestId('wildheart-imposter-grid')).toContainText(round.word);
	});
	await seat(page, round.imposter).tap();
	await expect(seat(page, round.imposter)).toHaveAttribute('aria-pressed', 'true');
	await page.getByRole('button', { name: 'Reveal the Imposter' }).tap();
	await expect(page.getByTestId('wildheart-imposter-grid').locator('li')).toHaveCount(16);
});

test('a caught Imposter guesses aloud, then the word shows; a wrong guess scores the rest', async ({
	page
}) => {
	await startImposter(page);
	await dealAndClues(page);
	const { round } = await saved(page);
	const imposter = PLAYERS[round.imposter];
	await seat(page, round.imposter).tap();
	await page.getByRole('button', { name: 'Reveal the Imposter' }).tap();
	await expect(page.getByText(`${imposter} was the Imposter.`)).toBeVisible();
	// The word stays hidden until the guess is said; its line is kept, so nothing moves.
	await expect(page.getByTestId('wildheart-imposter-word-shown')).toHaveText('');
	await page.getByRole('button', { name: 'Show the word' }).tap();
	await expect(page.getByTestId('wildheart-imposter-word-shown')).toHaveText(
		`The word was ${round.word}.`
	);
	await page.getByRole('button', { name: 'Wrong guess' }).tap();
	await expect(page.getByTestId('wildheart-imposter-outcome')).toHaveText(
		`${imposter} was caught.`
	);
	await openPoints(page);
	const totals = page.getByTestId('wildheart-imposter-points').locator('.total');
	await expect(totals).toHaveText(PLAYERS.map((_, seat) => (seat === round.imposter ? '0' : '1')));
	// A reload carries on where the game was.
	await page.reload();
	await expect(page.getByTestId('wildheart-imposter-outcome')).toHaveText(
		`${imposter} was caught.`
	);
});

test('the setup seats each player as a disc, tapped to rename or remove them', async ({ page }) => {
	await createGame(page, 'Imposter', /\/word-games\/wildheart-imposter$/);
	await expect(page.getByTestId('word-game-players')).toContainText('No players');
	await addPlayers(page, ['Alex', 'Bea', 'Cal', 'Dee']);
	const discs = page.getByTestId('word-game-player');

	await discs.nth(1).tap();
	const dialog = page.getByRole('dialog', { name: 'Player 2' });
	await dialog.getByTestId('word-game-player-name').fill('Beatrix');
	await dialog.getByRole('button', { name: 'Confirm' }).tap();
	await expect(dialog).toHaveCount(0);
	await expect(discs.nth(1)).toHaveAccessibleName('Beatrix');

	await discs.nth(0).tap();
	await page.getByRole('button', { name: 'Remove player 1' }).tap();
	await expect(discs).toHaveCount(3);
	await expect(discs.first()).toHaveAccessibleName('Beatrix');

	// The names stay for the next game of Imposter.
	await page.getByRole('button', { name: 'Start', exact: true }).tap();
	await expect(page.getByTestId('wildheart-imposter')).toBeVisible();
});

test('each player plays on their own device: cards, clues, votes, and the caught Imposter taps the grid', async ({
	page,
	browser
}, testInfo) => {
	test.setTimeout(120_000);
	const code = await hostRoom(page, 'Imposter', 'word-games/wildheart-imposter');
	const phones = [page];
	for (const name of PLAYERS.slice(1))
		phones.push(await phoneJoins(browser, testInfo, 'word-games/wildheart-imposter', code, name));
	// The room's call (Trevor, 2026-12-22: "We want video and Audio for all games"). CI has no
	// call service, so the microphone and camera stay off.
	const calls = await toCall(page);
	await calls.getByText('Voice', { exact: true }).tap();
	await calls.getByText('Video', { exact: true }).tap();
	await calls.getByText('Chat', { exact: true }).tap();
	await expect(phones[1].getByTestId('call-mic')).toBeVisible();
	await toTable(page);
	await page.getByText('Word grid', { exact: true }).tap();
	await page.getByRole('button', { name: 'Start', exact: true }).tap();
	// Everyone has their microphone and camera in reach while the game is played.
	for (const phone of phones) {
		await expect(phone.getByTestId('wildheart-imposter').getByTestId('call-mic')).toBeVisible();
	}
	// The people and the room's chat are beside the game, as on every game screen (Trevor,
	// 2026-12-22: "make all game screens children like storyteller").
	const pane = async (on: Page, view: 'Players' | 'Chat') => {
		const tab = on.getByRole('tab', { name: new RegExp(`^${view}`) });
		await on
			.getByRole('tab', { name: /^Players/ })
			.first()
			.tap();
		if (view === 'Chat') await tab.first().tap();
	};
	for (const phone of phones) {
		await pane(phone, 'Players');
		const people = phone.getByTestId('table-person');
		await expect(people).toHaveCount(3);
		for (const [i, name] of PLAYERS.entries()) await expect(people.nth(i)).toContainText(name);
	}
	// Only the device that opened the room can mute or block someone.
	await expect(page.getByRole('button', { name: 'More for Bea' })).toBeVisible();
	await expect(phones[1].getByRole('button', { name: /^More for/ })).toHaveCount(0);
	// A word game has no Town: the chat is the room's.
	for (const phone of phones.slice(0, 2)) {
		await pane(phone, 'Chat');
		await expect(phone.getByTestId('chat-panel')).not.toContainText('Town');
		await openChat(phone.getByTestId('chat-panel'), 'Room');
	}
	await phones[1].getByTestId('chat-thread').getByRole('textbox').fill('Who starts?');
	await phones[1].getByTestId('chat-thread').getByRole('textbox').press('Enter');
	await expect(page.getByTestId('chat-line-text').filter({ hasText: 'Who starts?' })).toBeVisible();
	// Back to the table: a phone's own tab, or the pane's Turn beside a wide one.
	for (const phone of phones) {
		await phone
			.getByRole('tab', { name: /^(Table|Turn)$/ })
			.first()
			.tap();
	}

	// Each sees their own card: two the word, one that they are the Imposter.
	const cards = await lookAtCards(phones);
	const imposter = cards.findIndex((card) => card.includes('Imposter'));
	expect(cards.filter((card) => card.includes('Your secret word'))).toHaveLength(2);

	// Two clue rounds: only whoever's turn it is can pass it on, and the grid is on every device.
	let last = -1;
	for (let clue = 0; clue < 6; clue++) {
		const said = phones.map((p) => p.getByRole('button', { name: 'I’ve said it' }));
		const turn = async () => (await Promise.all(said.map((b) => b.isEnabled()))).indexOf(true);
		await expect.poll(turn).not.toBe(last);
		await expect.poll(turn).toBeGreaterThanOrEqual(0);
		last = await turn();
		const watcher = phones[(last + 1) % 3];
		await expect(watcher.getByTestId('wildheart-imposter-now')).toHaveText(PLAYERS[last]);
		await expect(watcher.getByTestId('wildheart-imposter-grid').locator('li')).toHaveCount(16);
		await expect(watcher.getByTestId('wildheart-imposter-grid').getByRole('button')).toHaveCount(0);
		await said[last].tap();
	}

	for (const [i, phone] of phones.entries()) {
		await expect(phone.getByTestId('wildheart-imposter')).toHaveAttribute('data-phase', 'vote');
		// No one can vote for themselves.
		await expect(seat(phone, i)).toBeDisabled();
		await seat(phone, i === imposter ? (imposter + 1) % 3 : imposter).tap();
	}
	// The seat each has tapped stays picked while the others' votes come in.
	for (const phone of phones) await phone.getByTestId('vote').tap();
	const other = phones[(imposter + 1) % 3];
	await expect(other.getByText('is guessing the word')).toBeVisible();
	// Its category is on the card too, under the word.
	const [word] = cards[(imposter + 1) % 3].replace('Your secret word', '').trim().split('\n');
	const cells = phones[imposter].getByTestId('wildheart-imposter-grid').getByRole('button');
	await expect(cells).toHaveCount(16);
	await cells.filter({ hasText: new RegExp(`\\d${word}$`) }).tap();
	await phones[imposter].getByRole('button', { name: 'Guess', exact: true }).tap();
	for (const phone of phones)
		await expect(phone.getByTestId('wildheart-imposter-outcome')).toHaveText(
			`${PLAYERS[imposter]} was caught, but guessed the word.`
		);
	await page.getByRole('button', { name: 'Next round' }).tap();
	for (const phone of phones)
		await expect(phone.getByTestId('wildheart-imposter')).toHaveAttribute('data-phase', 'deal');

	// Session closes the room for everyone, on the device that opened it alone.
	await openTableSession(phones[1]);
	await expect(phones[1].getByRole('link', { name: 'New game' })).toBeVisible();
	await expect(phones[1].getByRole('button', { name: 'Close room' })).toHaveCount(0);
	// Theme beside it, with the bands this table shows.
	await phones[1].getByRole('tab', { name: 'Theme', exact: true }).tap();
	await expect(
		phones[1].getByTestId('theme-panel').getByRole('button', { name: 'Text' })
	).toBeVisible();
	await closesForEveryone(page, phones.slice(1));
});

test("History counts an ended round in Imposter's own teams and roles", async ({ page }) => {
	await startImposter(page);
	await dealAndClues(page);
	const { round } = await saved(page);
	await page.getByText('No one, the vote tied', { exact: true }).tap();
	await page.getByRole('button', { name: 'Reveal the Imposter' }).tap();
	await expect(page.getByTestId('wildheart-imposter-outcome')).toBeVisible();

	await page.goto('/history');
	const rows = page.getByTestId('table-game');
	await expect(rows).toHaveCount(1);
	await expect(rows).toContainText('Imposter won');
	await page.getByRole('combobox', { name: 'Game', exact: true }).tap();
	await page.getByRole('option', { name: /^Imposter\s*1$/ }).tap();
	await page.getByRole('tab', { name: 'Stats' }).tap();
	const summary = page.getByRole('region', { name: 'Summary' });
	await expect(summary).toContainText(/Imposter won\s*1/);
	await expect(summary).toContainText(/Players won\s*0/);
	// No board: no scripts, no Average days, and roles in place of characters.
	await expect(summary).not.toContainText('Average days');
	await expect(page.getByRole('heading', { name: 'Scripts' })).toHaveCount(0);
	await expect(page.getByRole('heading', { name: 'Roles' })).toBeVisible();
	await expect(page.getByTestId('history-characters')).toContainText('Imposter');
	await expect(page.getByTestId('history-characters')).toContainText('Player');
	await expect(page.getByTestId('history-players')).toContainText(PLAYERS[round.imposter]);
});

test('20 players fit round the table, no seat over another', async ({ page }) => {
	const players = Array.from({ length: 20 }, (_, i) => `Player ${i + 1}`);
	await page.addInitScript(
		(game) => localStorage.setItem('grim-games:wildheart-imposter-game:v1', game),
		JSON.stringify({
			format: 2,
			game: 'wildheart-imposter',
			rules: { ...imposter.game, id: imposter.id, name: imposter.name, version: imposter.version },
			players,
			rounds: 1,
			counts: {},
			list: 'places',
			ownWords: [],
			grid: false,
			used: [],
			points: players.map(() => 0),
			round: {
				category: 'Places',
				word: 'Beach',
				roles: players.map((_, seat) => (seat === 4 ? 'imposter' : 'player')),
				first: 0,
				dealt: 20,
				clues: 7,
				turn: 1,
				strokes: [],
				out: [],
				phase: 'clues'
			}
		})
	);
	await page.goto('/word-games/wildheart-imposter');
	await expectSeatsApart(page, 'table-seat', 20);
	// The next step stays in reach without scrolling.
	await expect(page.getByRole('button', { name: 'Next player' })).toBeInViewport({ ratio: 1 });
});
