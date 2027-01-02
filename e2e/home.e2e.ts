import { expect, test, type Page } from '@playwright/test';
import { APP_NAME } from '../src/lib/core/brand.ts';
import { addGameFiles } from './game-files.ts';
import { addPlayers, chooseScript, createGame } from './new-game.ts';
import { openMenu } from './shell.ts';

// Home (plan M69, Trevor 2026-11-06: option A, with the room code typed on Home itself).
test('Home starts a game and takes a room code', async ({ page }) => {
	await page.goto('/');
	const main = page.getByRole('main');

	// Create room is a link, and no Daily puzzle button (Trevor, 2026-11-06).
	await expect(main.getByRole('link', { name: 'Create room' })).toHaveAttribute('href', /\/room$/);
	await expect(main.getByRole('button', { name: 'Daily puzzle' })).toHaveCount(0);

	// Join game's own code form: a code is looked up before anyone joins, as on Join game.
	const join = main.getByRole('button', { name: 'Join as player' });
	await expect(join).toBeDisabled();
	await main.getByRole('textbox', { name: 'Room Code' }).fill('000 001');
	await expect(main.getByTestId('room-preview')).toHaveText('There’s no open game with this code.');
	await expect(join).toBeDisabled();

	// The menu's own places are in the menu alone (Trevor, 2026-12-24, picked "B: Games lead").
	await expect(main.getByRole('link', { name: 'Script builder' })).toHaveCount(0);
});

// The app's logo is Home's title on a phone; beside the sidebar, whose top is the logo, the title
// is plain "Home", so the name never shows twice side by side (Trevor, 2026-12-23).
test('the logo heads Home, the menu and the sidebar once each', async ({ page }) => {
	await page.goto('/');
	const title = page.getByRole('heading', { level: 1 });
	await expect(title).toHaveText(APP_NAME);
	const row = (await title.boundingBox())!;
	const logo = (await title.locator('svg').boundingBox())!;
	expect(logo.height).toBeLessThanOrEqual(row.height);
	expect(logo.x + logo.width).toBeLessThanOrEqual(row.x + row.width);
	const drawer = await openMenu(page);
	await expect(drawer.getByRole('heading', { name: APP_NAME }).locator('svg')).toBeVisible();

	await page.setViewportSize({ width: 1366, height: 768 });
	await page.goto('/');
	await expect(title).toHaveText('Home');
	await expect(page.getByRole('link', { name: APP_NAME }).locator('svg')).toBeVisible();
});

test('Home leads with the last game, one tap back into it', async ({ page }) => {
	await page.goto('/');
	// No game yet: no row.
	await expect(page.getByRole('main').getByTestId('last-game')).toHaveCount(0);
	await page.goto('/new-game');
	await chooseScript(page, 'First Round');
	await page.getByRole('button', { name: 'Create game' }).tap();
	await expect(page).toHaveURL(/\/game\/[\w-]+\/setup$/);
	const game = new URL(page.url()).pathname.replace(/\/setup$/, '');
	await page.goto('/');
	const last = page.getByRole('main').getByTestId('last-game');
	await expect(last).toHaveAccessibleName('Last game: First Round');
	await last.tap();
	await expect(page).toHaveURL(new RegExp(game));
});

// A game played without a board comes back the same way (Trevor, 2026-12-18, from the
// Clocktower-only audit): the word games, one night games and the election games were missing.
test('a word game still going is the last game, and in Join game', async ({ page }) => {
	await addGameFiles(page, 'imposter');
	await createGame(page, 'Imposter', /\/word-games\/wildheart-imposter$/);
	await addPlayers(page, ['Alex', 'Bea', 'Cal']);
	await page.getByRole('button', { name: 'Start', exact: true }).tap();
	await expect(page.getByTestId('wildheart-imposter')).toBeVisible();

	await page.goto('/');
	const last = page.getByRole('main').getByTestId('last-game');
	await expect(last).toHaveAccessibleName('Last game: Imposter');
	await expect(last).toContainText('3 players');
	await last.tap();
	await expect(page).toHaveURL(/\/word-games\/wildheart-imposter$/);
	await expect(page.getByTestId('wildheart-imposter')).toBeVisible();

	// Join game lists it with the towns kept with no Storyteller.
	await page.goto('/join-game');
	const row = page.getByTestId('players-only-games').getByRole('link');
	await expect(row).toContainText('Imposter');
	await expect(row).toContainText('3 players');

	// Deleting it from Last game's ⋯ ends it on this device.
	await page.goto('/');
	await page.getByRole('main').getByRole('button', { name: 'Last game options' }).tap();
	await page.getByRole('menuitem', { name: 'Delete game' }).tap();
	await page
		.getByRole('alertdialog', { name: 'Delete this game?' })
		.getByRole('button', { name: 'Confirm' })
		.tap();
	await expect(page.getByRole('main').getByTestId('last-game')).toHaveCount(0);
	await page.goto('/word-games/wildheart-imposter');
	await expect(page.getByTestId('word-game-add-player')).toBeVisible();
});

// First-time walkthrough (Trevor, 2026-12-23), and the tour in its place (plan M223, 2026-12-31).
test('Home offers the tour until this device has a name', async ({ page }) => {
	await page.goto('/');
	const main = page.getByRole('main');
	const card = main.getByTestId('tour-card');
	await expect(card.getByRole('button', { name: 'Take the tour' })).toBeVisible();
	await expect(card.getByRole('link', { name: 'FAQ' })).toHaveAttribute('href', /\/faq$/);
	await expect(main.getByRole('heading', { name: 'On now' })).toBeVisible();
	await expect(main.getByRole('heading', { name: 'Your games' })).toHaveCount(0);
	await page.evaluate(() => localStorage.setItem('grim-games-room-name', JSON.stringify('Ann')));
	await page.reload();
	await expect(main.getByRole('heading', { name: 'Your games' })).toBeVisible();
	await expect(card).toHaveCount(0);
	// Remembered from then on, so Home doesn't open on the tour while it looks.
	await page.evaluate(() => localStorage.removeItem('grim-games-room-name'));
	await page.reload();
	await expect(main.getByRole('heading', { name: 'Your games' })).toBeVisible();
	await expect(card).toHaveCount(0);
});

/** Home with a signed-in account's invite and group game, and a public game. */
async function gamesOn(page: Page) {
	const account = (id: string, username: string) => ({ id, username, icon: null, at: 0 });
	const answers: Record<string, unknown> = {
		'/api/auth/session': {
			user: {
				id: 'me',
				email: 'me@example.com',
				username: 'Alex',
				icon: null,
				hasPassword: true,
				createdAt: 0
			},
			delivery: 'email',
			others: 0
		},
		'/api/friends': {
			friends: [account('m', 'Maya')],
			incoming: [],
			outgoing: [],
			blocked: [],
			findable: true,
			invites: [{ id: 1, from: account('m', 'Maya'), code: '222222', title: 'Saturday', at: 0 }]
		},
		'/api/friends/groups': {
			groups: [
				{
					code: 'ABCDEFGH',
					name: 'Tuesday Table',
					owner: false,
					members: 4,
					games: [{ room: '333333', title: 'Weekly', storyteller: account('j', 'Jonas'), at: 0 }]
				}
			]
		},
		'/api/public-games/now': {
			games: [
				{
					code: '444444',
					listing: {
						name: 'New players welcome',
						description: '',
						tags: [],
						players: 'everyone',
						language: 'en',
						talk: 'video'
					},
					game: { id: 'imposter', name: 'Imposter', host: 'Host' },
					host: 'Ines',
					seats: ['Ines', null, null]
				}
			]
		}
	};
	for (const [path, json] of Object.entries(answers))
		await page.route(`**${path}`, (route) => route.fulfill({ json }));
}

// Plan M191 (Trevor, 2026-12-24, picked "B: Games lead").
test("Home's games open New game with that game chosen", async ({ page }) => {
	await page.goto('/');
	const games = page.getByTestId('home-games');
	await expect(games.getByRole('button').first()).toBeVisible();
	// Two columns of two on a narrow screen, three of three with room for them.
	expect([4, 9]).toContain(await games.locator('.tile').filter({ visible: true }).count());
	// One the app no longer brings opens its Workshop page.
	await expect(games.getByRole('link', { name: 'Werewolf' })).toHaveAttribute(
		'href',
		/\/workshop\/\w+$/
	);
	const tile = games.getByRole('button').filter({ visible: true }).last();
	const name = (await tile.locator('.words .name').textContent())!;
	await expect(tile).toContainText(/\d+ to \d+ players/);
	await tile.tap();
	await expect(page).toHaveURL(/\/new-game/);
	await expect(page.getByTestId('new-game-game')).toContainText(name);
});

// The tile only names the game, so New game has to put a script of that game in its Script card.
for (const [name, script] of [
	['Last Orders', 'First Round'],
	['Werewolf', 'Classic Werewolf']
])
	test(`${name}'s tile on Home starts a game of it`, async ({ page }) => {
		await addGameFiles(page, 'werewolf');
		await page.goto('/');
		await page.getByTestId('home-games').getByRole('button', { name }).tap();
		await expect(page.getByTestId('new-game-game')).toHaveText(name);
		await expect(page.getByTestId('script-choice')).toHaveText(script);
		await page.getByRole('button', { name: 'Create game' }).tap();
		await expect(page).toHaveURL(/\/game\/[\w-]+\/setup$/);
	});

test('On now lists an invite, a group game and a public game, each one press from joining', async ({
	page
}) => {
	await gamesOn(page);
	await page.goto('/');
	const rows = page.getByTestId('on-now').getByRole('listitem');
	await expect(rows).toHaveText([/Saturday.*Maya invited you/, /Weekly/, /New players welcome/]);
	await expect(rows.nth(1)).toContainText('Tuesday Table · Jonas');
	await expect(rows.nth(2)).toContainText('Public · Imposter · 1 of 3');
	await expect(rows.nth(1).getByRole('link')).toHaveAttribute('href', /\/join\/333333$/);
	await expect(rows.nth(2).getByRole('link')).toHaveAttribute('href', /\/public-games\/444444$/);
	await rows.first().getByRole('link', { name: 'Join Saturday' }).tap();
	await expect(page).toHaveURL(/\/join-game#222222$/);
});

// No layout reflow (Trevor): what is under On now stays where it was as the lists arrive.
test('nothing on Home moves as its games and lists arrive', async ({ page }) => {
	let answer = () => {};
	const held = new Promise<void>((resolve) => (answer = resolve));
	await gamesOn(page);
	await page.route('**/api/public-games/now', async (route) => {
		await held;
		await route.fallback();
	});
	await page.goto('/');
	const heading = page.getByRole('heading', { name: 'Coming up' });
	await expect(page.getByTestId('home-games').getByRole('button').first()).toBeVisible();
	const before = (await heading.boundingBox())!.y;
	answer();
	await expect(page.getByTestId('on-now').getByRole('listitem')).toHaveCount(3);
	expect((await heading.boundingBox())!.y).toBeCloseTo(before, 0);
});

test('Your games is one list of every game but the last, and All opens Join game', async ({
	page
}) => {
	await addGameFiles(page, 'imposter', 'out-of-place');
	await page.addInitScript(() => {
		const now = Date.now();
		localStorage.setItem(
			'grim-games:table-plays:v1',
			JSON.stringify({
				'wildheart-imposter': { at: now, players: 6 },
				'wildheart-out-of-place': { at: now - 60_000, players: 5 }
			})
		);
		localStorage.setItem(
			'grim-games:room-recent',
			JSON.stringify([
				{ code: '222111', script: 'Bad Blood', at: now - 30_000 },
				{ code: '222112', script: 'Closed town', at: now - 90_000 }
			])
		);
	});
	await page.route('**/api/room/222111', (route) =>
		route.fulfill({
			json: { open: true, script: { name: 'Bad Blood' }, storyteller: 'Jonas' }
		})
	);
	await page.route('**/api/room/222112', (route) => route.fulfill({ json: { open: false } }));
	await page.goto('/');
	await expect(page.getByRole('main').getByTestId('last-game')).toContainText('Imposter');
	const rows = page.getByTestId('home-your-games').getByRole('listitem');
	await expect(rows).toHaveText([/Bad Blood.*Player · Storyteller: Jonas/s, /Out of Place/]);
	await page.getByRole('link', { name: 'All your games' }).tap();
	await expect(page).toHaveURL(/\/join-game#private$/);
	await expect(page.getByTestId('players-only-games').getByRole('link')).toHaveCount(2);
});
