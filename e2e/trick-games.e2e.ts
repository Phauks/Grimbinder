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

/** The same two hands, a suit of each shown, a pot, a swap, and a power over another's card. */
const ODD_TRICKS = {
	...SHORT_TRICKS,
	id: 'odd-tricks',
	name: 'Odd Tricks',
	game: {
		...SHORT_TRICKS.game,
		deck: { ...SHORT_TRICKS.game.deck, deal: 4 },
		pass: undefined,
		play: { show: true, pot: 1, trade: true },
		twists: undefined,
		powers: {
			offer: 1,
			cards: ['One', 'Two'].map((name) => ({
				id: name.toLowerCase(),
				name,
				about: 'Shares out a card from everyone.',
				does: { kind: 'gather' }
			}))
		}
	}
};

async function addToLibrary(
	page: Page,
	file: typeof SHORT_TRICKS | typeof ODD_TRICKS | typeof hearts
): Promise<void> {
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

test('a suit is shown, a pot filled, cards shared out and one swapped', async ({ page }) => {
	await addToLibrary(page, ODD_TRICKS);
	await page.goto('/trick-games/odd-tricks');
	await addPlayers(page, ['Alex', 'Bea']);
	await page.getByRole('button', { name: 'Start', exact: true }).tap();
	const show = page.getByTestId('trick-show');
	const label = page.getByTestId('trick-label');
	const strip = page.getByTestId('trick-hand');
	const height = async () => Math.round((await strip.boundingBox())!.height);
	await expect(show).toBeVisible();
	const tall = await height();
	/** Each player in turn chooses their first card, and says so with this button. */
	async function eachChooses(asked: string, button: RegExp) {
		for (let i = 0; i < 2; i++) {
			await expect(show.or(label.getByText(asked))).toBeVisible();
			if (await show.isVisible()) await show.tap();
			await expect(label).toContainText(asked);
			expect(await height()).toBe(tall);
			await cardsOf(page).first().tap();
			await strip.getByRole('button', { name: button }).tap();
		}
	}
	await eachChooses('Choose a suit to show everyone.', /^Show .*(Suns|Moons)/);
	await eachChooses('Choose a card for the pot.', /^Put in the pot/);
	await expect(page.getByTestId('trick-note')).toContainText('2 cards in the pot');

	// The power takes a card from everyone, and goes back to whoever used it to share them out.
	if (await page.getByRole('button', { name: 'Powers' }).first().isVisible())
		await page.getByRole('button', { name: 'Powers' }).first().tap();
	await page.getByTestId('trick-use-0').filter({ visible: true }).tap();
	for (let i = 0; i < 3; i++) {
		await expect(show.or(cardsOf(page).first())).toBeVisible();
		if (await show.isVisible()) await show.tap();
		await cardsOf(page).first().tap();
		await strip.getByRole('button', { name: /^Pass 1 card/ }).tap();
	}
	for (let i = 0; i < 2; i++) {
		await expect(show.or(cardsOf(page).first())).toBeVisible();
		if (await show.isVisible()) await show.tap();
		await expect(cardsOf(page)).toHaveCount(3);
		await plays(page);
	}

	// Whoever took the trick may have the other card in it for one of theirs, once.
	await page.getByRole('button', { name: 'Swap a card' }).or(cardsOf(page).first()).tap();
	if (!(await page.getByRole('button', { name: /^Swap the / }).isVisible()))
		await cardsOf(page).first().tap();
	await page.getByRole('button', { name: /^Swap the / }).tap();
	const wanted = page.locator('[data-testid^="trick-wanted-"]');
	const card = (await wanted.getAttribute('data-testid'))!.replace('wanted', 'card');
	await wanted.tap();
	await expect(page.getByTestId(card)).toBeVisible();
	expect(await height()).toBe(tall);
	await page.getByRole('button', { name: 'Next trick' }).tap();
	await expect(page.getByTestId('odd-tricks')).toContainText('Trick 2');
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
	// The 2 of Clubs leads, and whoever holds it can play nothing else. Whoever passed it on may
	// still show it, chosen, until their new hand comes.
	const lead = '[data-testid="trick-card-clubs-2"][aria-pressed="false"]:not(:disabled)';
	const holds = () => Promise.all(phones.map((phone) => phone.locator(lead).count()));
	await expect.poll(async () => (await holds()).filter(Boolean)).toHaveLength(1);
	const first = (await holds()).indexOf(1);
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

	await page.getByTestId('trick-new-powers').fill('Told You');
	await page.getByTestId('trick-new-powers').press('Enter');
	await page.getByTestId('trick-power-does').tap();
	await page.getByRole('option', { name: 'Makes the leader lead a suit' }).tap();
	// And the game's own: half of each hand set aside, for the player on the right.
	await screens.nth(1).tap();
	const aside = page.locator('[data-path="game.play.aside"]');
	await aside.getByRole('switch').or(aside.getByRole('checkbox')).first().tap({ force: true });
	await aside.getByTestId('trick-play-aside-to').tap();
	await page.getByRole('option', { name: 'To the right' }).tap();

	const { game } = JSON.parse(await readJson(page)) as { game: Record<string, unknown> };
	expect(game.points).toMatchObject({ trick: 3 });
	expect((game.twists as object[]).at(-1)).toMatchObject({
		name: 'High Moon',
		pass: [{ count: 2, to: 'left' }]
	});
	expect(game.play).toMatchObject({ aside: { to: 'right' } });
	expect((game.powers as { cards: object[] }).cards.slice(-2)).toMatchObject([
		{ name: 'Long Shot', does: { kind: 'above', rank: 7 } },
		{ name: 'Told You', does: { kind: 'lead-suit' } }
	]);
});
