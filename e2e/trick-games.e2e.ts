import { hearts } from './game-files.ts';
import { expect, test, type Page } from '@playwright/test';
import { addPlayers, chooseGame, pickOption } from './new-game.ts';
import { hostRoom, phoneJoins } from './table-rooms.ts';
import { openDesigner, readJson } from './table-designer.ts';

/**
 * Trick-taking card games someone made (Trevor, 2027-01-01: "See if you can have the
 * functionality for trick taking games"): each hand along the foot of the board, which he picked.
 */
const ROUTE = 'trick-games';
/** Two players and two short suits, passing one card, with a round card and a power. */
const SHORT_TRICKS = {
	kind: 'game',
	format: 2,
	id: 'short-tricks',
	name: 'Short Tricks',
	version: 1,
	sources: [],
	game: {
		setup: { min: 2, max: 2 },
		deck: {
			suits: [
				{ id: 'suns', one: 'Sun', many: 'Suns', icon: '☀️', colour: 'gold' },
				{ id: 'moons', one: 'Moon', many: 'Moons', icon: '🌙', colour: 'blue' }
			],
			low: 1,
			high: 6,
			deal: 3
		},
		pass: [[{ count: 1, to: 'left' }]],
		lead: { by: 'dealer' },
		play: {},
		points: { trick: 1 },
		end: { rounds: 1, wins: 'most' },
		twists: [
			{ id: 'moonrise', name: 'Moonrise', about: 'Moons are trumps.', play: { trump: 'moons' } }
		],
		powers: {
			offer: 1,
			cards: [
				{ id: 'flip', name: 'Flip', about: 'The lowest card wins.', does: { kind: 'reverse' } },
				{ id: 'turn', name: 'Turn', about: 'The lowest card wins.', does: { kind: 'reverse' } }
			]
		}
	}
};

async function addToLibrary(page: Page, file: typeof SHORT_TRICKS | typeof hearts): Promise<void> {
	await page.goto('/library');
	await page.getByLabel('Script file').setInputFiles({
		name: `${file.id}.json`,
		mimeType: 'application/json',
		buffer: Buffer.from(JSON.stringify(file))
	});
	const pane = page.getByRole('dialog', { name: file.name });
	await expect(pane.getByTestId('library-mode')).toBeVisible();
	await expect(pane.getByRole('button', { name: 'Edit', exact: true })).toBeEnabled();
}

const cardsOf = (page: Page) => page.locator('[data-testid^="trick-card-"]');
/** Chooses the first card that may be played, and plays it. */
async function plays(page: Page): Promise<void> {
	await page.locator('[data-testid^="trick-card-"]:not(:disabled)').first().tap();
	await page.getByRole('button', { name: /^Play the / }).tap();
}

test('a game of tricks added to the Library is played to its end on one device', async ({
	page
}) => {
	await addToLibrary(page, SHORT_TRICKS);
	await page.goto('/new-game');
	await chooseGame(page, 'Short Tricks (Custom)');
	await page.getByTestId('create-game').tap();
	await expect(page).toHaveURL(new RegExp(`/${ROUTE}/short-tricks$`));
	await addPlayers(page, ['Alex', 'Bea']);
	await page.getByRole('button', { name: 'Start', exact: true }).tap();

	// No hand shows until the device is with its player.
	const show = page.getByTestId('trick-show');
	await expect(show).toBeVisible();
	await expect(cardsOf(page)).toHaveCount(0);

	// The game in play keeps the file it started with.
	await page.evaluate(() => localStorage.removeItem('grim-games:custom-games:v1'));
	await page.reload();
	for (let i = 0; i < 2; i++) {
		await show.tap();
		await expect(cardsOf(page)).toHaveCount(3);
		await cardsOf(page).first().tap();
		await page.getByRole('button', { name: /^Pass 1 card/ }).tap();
	}
	await expect(page.getByTestId('short-tricks')).toHaveAttribute('data-phase', 'play');
	for (let trick = 0; trick < 3; trick++) {
		for (let i = 0; i < 2; i++) {
			// Whoever took the last trick has the device already when they lead.
			await expect(show.or(cardsOf(page).first())).toBeVisible();
			if (await show.isVisible()) await show.tap();
			await plays(page);
		}
		await expect(page.getByTestId('trick-label')).toContainText('takes the trick');
		await page.getByRole('button', { name: 'Next trick' }).tap();
	}
	await expect(page.getByTestId('short-tricks')).toHaveAttribute('data-phase', /^over/);
	await expect(page.getByTestId('trick-winner')).toContainText('won the game');
});

test('each device in a room is sent its own hand, and the host’s goes on for everyone', async ({
	page,
	browser
}, testInfo) => {
	test.slow();
	await addToLibrary(page, hearts);
	const code = await hostRoom(page, 'Hearts (Custom)', hearts.id);
	const phones = [page];
	for (const name of ['Bea', 'Cal'])
		phones.push(await phoneJoins(browser, testInfo, hearts.id, code, name));
	await page.getByRole('button', { name: 'Start', exact: true }).tap();

	const hands: string[][] = [];
	for (const phone of phones) {
		await expect(cardsOf(phone)).toHaveCount(17);
		hands.push(
			await cardsOf(phone).evaluateAll((cards) => cards.map((c) => c.getAttribute('data-testid')!))
		);
	}
	// Every card of the 51 is in one hand alone.
	expect(new Set(hands.flat()).size).toBe(51);

	for (const phone of phones) {
		for (const i of [0, 1, 2]) await cardsOf(phone).nth(i).tap();
		await phone.getByRole('button', { name: /^Pass 3 cards/ }).tap();
	}
	for (const phone of phones)
		await expect(phone.getByTestId(hearts.id)).toHaveAttribute('data-phase', 'play');
	// The 2 of Clubs leads, and whoever holds it can play nothing else.
	const holds = await Promise.all(
		phones.map((phone) => phone.getByTestId('trick-card-clubs-2').count())
	);
	expect(holds.filter(Boolean)).toHaveLength(1);
	const first = holds.indexOf(1);
	for (let i = 0; i < 3; i++) await plays(phones[(first + i) % 3]);
	for (const phone of phones) {
		await expect(cardsOf(phone)).toHaveCount(16);
		// Everyone sees who took it.
		await expect(phone.getByTestId(hearts.id)).toContainText('1 trick');
		expect(
			await phone.evaluate(
				() => document.documentElement.scrollWidth <= document.documentElement.clientWidth
			)
		).toBe(true);
	}
});

test('a game of tricks is made in the Game designer', async ({ page }) => {
	await openDesigner(page, 'Tricks', 'Most tricks');
	const screens = page.getByTestId('round-screens').getByRole('button');
	await expect(screens).toHaveCount(3);
	await screens.nth(2).tap();
	await pickOption(page, page.getByTestId('trick-points-trick'), '3');

	// As few rounds as round cards, and a power for each player.
	await page.locator('[data-path="game.end.rounds"]').getByRole('combobox').tap();
	await page.getByRole('option', { name: '1', exact: true }).tap();
	await page.getByTestId('trick-new-twists').fill('High Moon');
	await page.getByTestId('trick-new-twists').press('Enter');
	await page.getByTestId('trick-card-about').fill('Everyone passes two cards.');
	await pickOption(page, page.getByTestId('trick-twists-pass-left'), '2');

	for (const name of ['One', 'Two', 'Three', 'Four', 'Five', 'Long Shot']) {
		await page.getByTestId('trick-new-powers').fill(name);
		await page.getByTestId('trick-new-powers').press('Enter');
	}
	await page.getByTestId('trick-power-does').tap();
	await page.getByRole('option', { name: 'Others play above a rank' }).tap();
	await pickOption(page, page.getByTestId('trick-power-rank'), '7');

	const { game } = JSON.parse(await readJson(page)) as { game: Record<string, unknown> };
	expect(game.points).toMatchObject({ trick: 3 });
	expect((game.twists as object[]).at(-1)).toMatchObject({
		name: 'High Moon',
		pass: [{ count: 2, to: 'left' }]
	});
	expect((game.powers as { cards: object[] }).cards.at(-1)).toMatchObject({
		name: 'Long Shot',
		does: { kind: 'above', rank: 7 }
	});
});
