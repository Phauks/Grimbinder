import { expect, test, type Page } from '@playwright/test';
import { chooseGame, pickOption } from './new-game.ts';

/**
 * A Fake Artist Goes to New York (Trevor, 2026-12-18), on one device passed round the table:
 * a Question Master writes the word, each artist holds to see their card, each draws one line
 * a turn on the shared drawing, then the table points at the Fake Artist.
 */
const PLAYERS = ['Alex', 'Bea', 'Cal', 'Dee', 'Eli'];
const KEY = 'grim-games:fake-artist-game:v1';

interface Saved {
	laps: number;
	round: { fake: number; master?: number; first: number; strokes: unknown[]; word: string };
}

async function saved(page: Page): Promise<Saved> {
	return page.evaluate((key) => JSON.parse(localStorage.getItem(key)!), KEY);
}

async function create(page: Page, master: boolean): Promise<void> {
	await page.goto('/new');
	await chooseGame(page, 'A Fake Artist Goes to New York (Beta)');
	const names = page.getByTestId('word-game-players').getByRole('textbox');
	for (const [i, name] of PLAYERS.entries()) await names.nth(i).fill(name);
	if (master) {
		await pickOption(page, page.getByTestId('word-game-list'), 'A Question Master writes it');
	}
	await page.getByRole('button', { name: 'Create game' }).tap();
	await expect(page).toHaveURL(/\/fake-artist$/);
}

/** Draws one short line across the middle of the drawing with a finger. */
async function drawLine(page: Page, at: number): Promise<void> {
	const canvas = page.getByTestId('scratch-canvas');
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
	await canvas.dispatchEvent('pointerup', {
		...event,
		clientX: box.x + box.width * 0.7,
		clientY: y
	});
}

async function deal(page: Page): Promise<Saved['round']> {
	const { round } = await saved(page);
	const artists = PLAYERS.map((_, seat) => seat).filter((seat) => seat !== round.master);
	for (const [i, seat] of artists.entries()) {
		await expect(page.getByTestId('fake-artist')).toContainText(
			new RegExp(`Pass the phone to\\s*${PLAYERS[seat]}`)
		);
		const hold = page.getByTestId('word-game-card');
		await hold.dispatchEvent('pointerdown', { pointerId: 1, isPrimary: true });
		const secret = page.getByTestId('word-game-secret');
		if (seat === round.fake) {
			await expect(secret).toContainText('Fake Artist');
			await expect(secret).not.toContainText(round.word);
		} else await expect(secret).toContainText(round.word);
		await hold.dispatchEvent('pointerup', { pointerId: 1, isPrimary: true });
		const last = i === artists.length - 1;
		await page
			.getByRole('button', { name: last ? 'Seen, start drawing' : 'Seen, pass it on' })
			.tap();
	}
	await expect(page.getByTestId('fake-artist')).toHaveAttribute('data-phase', 'draw');
	return round;
}

test('a Question Master writes the word, the artists draw two laps, and a tie lets the Fake Artist go', async ({
	page
}) => {
	await create(page, true);
	const { round: before } = await saved(page);
	await expect(page.getByTestId('fake-artist')).toContainText(
		new RegExp(`Pass the phone to\\s*${PLAYERS[before.master!]}`)
	);
	await page.getByTestId('fake-artist-category').fill('Food');
	await page.getByTestId('fake-artist-word').fill('Pizza');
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
	await expect(page.getByTestId('fake-artist')).toHaveAttribute('data-phase', 'vote');
	await page.getByRole('radiogroup').getByText('No one, the vote tied').tap();
	await page.getByRole('button', { name: 'Reveal the Fake Artist' }).tap();
	await expect(page.getByTestId('fake-artist-outcome')).toHaveText(
		`${PLAYERS[round.fake]} was the Fake Artist and got away.`
	);
	await page.getByRole('button', { name: 'Next round' }).tap();
	expect((await saved(page)).round.master).toBe((before.master! + 1) % PLAYERS.length);
});

test('a caught Fake Artist names the drawing aloud, then the word shows', async ({ page }) => {
	await create(page, false);
	const round = await deal(page);
	await page.evaluate((key) => {
		const game = JSON.parse(localStorage.getItem(key)!);
		game.laps = 1;
		localStorage.setItem(key, JSON.stringify(game));
	}, KEY);
	await page.reload();
	for (let line = 0; line < PLAYERS.length; line++) {
		await drawLine(page, line);
		await page.getByRole('button', { name: 'Done', exact: true }).tap();
	}
	const fake = PLAYERS[round.fake];
	await page.getByRole('radiogroup').getByText(fake, { exact: true }).tap();
	await page.getByRole('button', { name: 'Reveal the Fake Artist' }).tap();
	await expect(page.getByText(`${fake} was the Fake Artist.`)).toBeVisible();
	await expect(page.getByTestId('fake-artist-word-shown')).toHaveText('');
	await page.getByRole('button', { name: 'Show the word' }).tap();
	await expect(page.getByTestId('fake-artist-word-shown')).toHaveText(
		`The word was ${round.word}.`
	);
	await page.getByRole('button', { name: 'Wrong guess' }).tap();
	await expect(page.getByTestId('fake-artist-outcome')).toHaveText(
		`${fake} was caught. The artists win.`
	);
});
