import { expect, test, type Page } from '@playwright/test';
import { addPlayers, createGame, pickOption } from './new-game.ts';
import { addGameFiles } from './game-files.ts';
import { expectSeatsApart } from './seats-apart.ts';
import { hostRoom, lookAtCards, phoneJoins } from './table-rooms.ts';

/**
 * Sketchy Character (Trevor, 2026-12-18), on one device passed round the table:
 * a Patron writes the word, each artist holds to see their card, each draws one line
 * a turn on the shared drawing, then the table points at the Phony.
 */
const PLAYERS = ['Alex', 'Bea', 'Cal', 'Dee', 'Eli'];
const KEY = 'grim-games:wildheart-sketchy-character-game:v1';

interface Saved {
	round: { fake: number; master?: number; first: number; strokes: unknown[]; word: string };
}

async function saved(page: Page): Promise<Saved> {
	const { round } = await page.evaluate((key) => JSON.parse(localStorage.getItem(key)!), KEY);
	return { round: { ...round, fake: round.roles.indexOf('phony') } };
}

async function create(page: Page, master: boolean): Promise<void> {
	await createGame(page, 'Sketchy Character', /\/word-games\/wildheart-sketchy-character$/);
	await addPlayers(page, PLAYERS);
	if (master) {
		await pickOption(page, page.getByTestId('word-game-list'), 'A Patron writes it');
	}
	await page.getByRole('button', { name: 'Start', exact: true }).tap();
}

/**
 * Draws one short line across the middle of the drawing with a finger; `during` runs before the
 * finger lifts.
 */
async function drawLine(page: Page, at: number, during?: () => Promise<void>): Promise<void> {
	const canvas = page.getByTestId('scratch-canvas');
	// The pad draws once it has measured itself, a moment after it shows.
	await expect(canvas).toHaveAttribute('width');
	const box = (await canvas.boundingBox())!;
	const y = box.y + box.height * (0.2 + at * 0.06);
	const event = { pointerId: 7, pointerType: 'touch', isPrimary: true, bubbles: true };
	await canvas.dispatchEvent('pointerdown', { ...event, clientX: box.x + 20, clientY: y });
	for (const step of [0.3, 0.5, 0.7])
		await canvas.dispatchEvent('pointermove', {
			...event,
			clientX: box.x + box.width * step,
			clientY: y
		});
	await during?.();
	await canvas.dispatchEvent('pointerup', {
		...event,
		clientX: box.x + box.width * 0.7,
		clientY: y
	});
}

/** What a device's drawing shows, to tell when it changes. */
const drawing = (page: Page) =>
	page.getByTestId('scratch-canvas').evaluate((el) => (el as HTMLCanvasElement).toDataURL());

async function deal(page: Page): Promise<Saved['round']> {
	const { round } = await saved(page);
	const artists = PLAYERS.map((_, seat) => seat).filter((seat) => seat !== round.master);
	for (const [i, seat] of artists.entries()) {
		await expect(page.getByTestId('wildheart-sketchy-character')).toContainText(
			new RegExp(`Pass the device to\\s*${PLAYERS[seat]}`)
		);
		const hold = page.getByTestId('word-game-card');
		await hold.dispatchEvent('pointerdown', { pointerId: 1, isPrimary: true });
		const secret = page.getByTestId('word-game-secret');
		if (seat === round.fake) {
			await expect(secret).toContainText('Phony');
			await expect(secret).not.toContainText(round.word);
		} else await expect(secret).toContainText(round.word);
		await hold.dispatchEvent('pointerup', { pointerId: 1, isPrimary: true });
		const last = i === artists.length - 1;
		await page
			.getByRole('button', {
				name: last ? 'I’ve seen it, start drawing' : 'I’ve seen it, pass it on'
			})
			.tap();
	}
	await expect(page.getByTestId('wildheart-sketchy-character')).toHaveAttribute(
		'data-phase',
		'clues'
	);
	return round;
}

test.beforeEach(({ page }) => addGameFiles(page, 'sketchy-character'));

test('a Patron writes the word, the artists draw two laps, and a tie lets the Phony go', async ({
	page
}) => {
	await create(page, true);
	const { round: before } = await saved(page);
	await expect(page.getByTestId('wildheart-sketchy-character')).toContainText(
		new RegExp(`Pass the device to\\s*${PLAYERS[before.master!]}`)
	);
	await page.getByTestId('wildheart-sketchy-character-category').fill('Food');
	await page.getByTestId('wildheart-sketchy-character-word').fill('Pizza');
	await page.getByRole('button', { name: 'Done, pass it on' }).tap();
	const round = await deal(page);
	expect(round.word).toBe('Pizza');

	// Redraw replaces this turn's line; Done keeps it and the next artist draws.
	const done = page.getByRole('button', { name: 'Done', exact: true });
	await expect(done).toBeDisabled();
	for (let line = 0; line < 8; line++) {
		await drawLine(page, line);
		if (line === 0) {
			await page.getByRole('button', { name: 'Redraw' }).tap();
			await expect(done).toBeDisabled();
			await drawLine(page, line);
		}
		await done.tap();
	}
	expect((await saved(page)).round.strokes).toHaveLength(8);
	await expect(page.getByTestId('wildheart-sketchy-character')).toHaveAttribute(
		'data-phase',
		'vote'
	);
	await page.getByRole('button', { name: 'No one, the vote tied' }).tap();
	await page.getByRole('button', { name: 'Reveal the Phony' }).tap();
	await expect(page.getByTestId('wildheart-sketchy-character-outcome')).toHaveText(
		`${PLAYERS[round.fake]} was the Phony and got away.`
	);
	await page.getByRole('button', { name: 'Next round' }).tap();
	expect((await saved(page)).round.master).toBe((before.master! + 1) % PLAYERS.length);
});

test('a caught Phony names the drawing aloud, then the word shows', async ({ page }) => {
	await create(page, false);
	const round = await deal(page);
	await page.evaluate((key) => {
		const game = JSON.parse(localStorage.getItem(key)!);
		game.rounds = 1;
		localStorage.setItem(key, JSON.stringify(game));
	}, KEY);
	await page.reload();
	for (let line = 0; line < PLAYERS.length; line++) {
		await drawLine(page, line);
		await page.getByRole('button', { name: 'Done', exact: true }).tap();
	}
	const fake = PLAYERS[round.fake];
	await expectSeatsApart(page, 'table-seat', PLAYERS.length);
	await page.getByTestId(`table-seat-${round.fake}`).tap();
	await page.getByRole('button', { name: 'Reveal the Phony' }).tap();
	await expect(page.getByText(`${fake} was the Phony.`)).toBeVisible();
	await expect(page.getByTestId('wildheart-sketchy-character-word-shown')).toHaveText('');
	await page.getByRole('button', { name: 'Show the word' }).tap();
	await expect(page.getByTestId('wildheart-sketchy-character-word-shown')).toHaveText(
		`The word was ${round.word}.`
	);
	await page.getByRole('button', { name: 'Wrong guess' }).tap();
	await expect(page.getByTestId('wildheart-sketchy-character-outcome')).toHaveText(
		`${fake} was caught. The artists win.`
	);
});

test('each player plays on their own device: the others watch the line, each points, the Phony guesses', async ({
	page,
	browser
}, testInfo) => {
	test.setTimeout(120_000);
	const code = await hostRoom(page, 'Sketchy Character', 'word-games/wildheart-sketchy-character');
	const names = ['Alex', 'Bea', 'Cal'];
	const phones = [page];
	for (const name of names.slice(1))
		phones.push(
			await phoneJoins(browser, testInfo, 'word-games/wildheart-sketchy-character', code, name)
		);
	await page.getByRole('button', { name: 'Start', exact: true }).tap();

	// Each sees their own card: two the word, one that they are the Phony.
	const cards = await lookAtCards(phones);
	const fake = cards.findIndex((card) => card.includes('Phony'));
	expect(cards.filter((card) => card.includes('Your secret word'))).toHaveLength(2);

	// Two laps: only whoever's turn it is can draw, and Done passes it on everywhere.
	const turnOf = async () => {
		await expect(async () => {
			const mine = await Promise.all(
				phones.map((p) => p.getByText('Your turn', { exact: true }).isVisible())
			);
			expect(mine.filter(Boolean)).toHaveLength(1);
		}).toPass();
		for (const [i, phone] of phones.entries())
			if (await phone.getByText('Your turn', { exact: true }).isVisible()) return i;
		return -1;
	};
	let last = -1;
	for (let line = 0; line < 6; line++) {
		await expect.poll(turnOf).not.toBe(last);
		last = await turnOf();
		const watcher = phones[(last + 1) % 3];
		await expect(watcher.getByTestId('wildheart-sketchy-character-turn')).toHaveText(
			`${names[last]} is drawing`
		);
		// The line shows on the others' devices while the finger is still down.
		const before = await drawing(watcher);
		await drawLine(phones[last], line, () => expect.poll(() => drawing(watcher)).not.toBe(before));
		await phones[last].getByRole('button', { name: 'Done', exact: true }).tap();
	}

	// The two artists point at the Phony, who names the drawing wrongly.
	for (const [i, phone] of phones.entries()) {
		await expect(phone.getByTestId('wildheart-sketchy-character')).toHaveAttribute(
			'data-phase',
			'vote'
		);
		// No one can point at themselves.
		await expect(phone.getByTestId(`table-seat-${i}`)).toBeDisabled();
		await phone.getByTestId(`table-seat-${i === fake ? (fake + 1) % 3 : fake}`).tap();
	}
	// The seat each has tapped stays picked while the others' votes come in.
	for (const phone of phones) await phone.getByTestId('vote').tap();
	await phones[fake].getByTestId('wildheart-sketchy-character-my-guess').fill('Submarine sandwich');
	await phones[fake].getByRole('button', { name: 'Guess', exact: true }).tap();
	const artist = phones[(fake + 1) % 3];
	await expect(artist.getByTestId('wildheart-sketchy-character-guess')).toContainText(
		'said Submarine sandwich'
	);
	await expect(phones[fake].getByRole('button', { name: 'Wrong guess' })).toHaveCount(0);
	await artist.getByRole('button', { name: 'Wrong guess' }).tap();
	for (const phone of phones)
		await expect(phone.getByTestId('wildheart-sketchy-character-outcome')).toHaveText(
			`${names[fake]} was caught. The artists win.`
		);
	await page.getByRole('button', { name: 'Next round' }).tap();
	for (const phone of phones)
		await expect(phone.getByTestId('wildheart-sketchy-character')).toHaveAttribute(
			'data-phase',
			'deal'
		);
});
