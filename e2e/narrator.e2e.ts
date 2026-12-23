import { expect, test, type Page } from '@playwright/test';
import { chooseCollection, chooseGame, chooseScript } from './new-game.ts';
import { addGameFiles } from './game-files.ts';
import { buildBag, setPlayers } from './bag-steps.ts';

/**
 * The app runs the game (Trevor, 2026-12-17: "Having it run the game could be interesting as
 * well", Host: The app, mockup B): its board is a narrator that reads each night step aloud and
 * counts down while that step's players act. Classic Werewolf, after Andrew Plotkin's rules
 * (https://www.eblong.com/zarf/werewolf.html).
 */

/** The device's voice, replaced so each line ends at once and the test can hear what was said. */
async function fakeVoice(page: Page) {
	await page.addInitScript(() => {
		const said: string[] = [];
		(window as unknown as { said: string[] }).said = said;
		Object.defineProperty(window, 'speechSynthesis', {
			value: {
				speak(line: SpeechSynthesisUtterance) {
					said.push(line.text);
					setTimeout(() => line.onend?.(new Event('end') as SpeechSynthesisEvent), 10);
				},
				cancel() {},
				pause() {},
				resume() {}
			}
		});
	});
}

const said = (page: Page) => page.evaluate(() => (window as unknown as { said: string[] }).said);

/** A Classic Werewolf game for six that the app runs, from New game to dealt; gives its board. */
async function dealWerewolf(page: Page): Promise<string> {
	const host = page.getByRole('combobox', { name: 'Host' });
	const create = page.getByRole('button', { name: 'Create game' });
	await chooseGame(page, 'Werewolf (Custom)');
	await chooseCollection(page, 'Werewolf');
	await chooseScript(page, 'Classic Werewolf');
	await host.tap();
	await page.getByRole('option', { name: /^The app \(Beta\)/ }).tap();
	await expect(page.getByTestId('host-hint')).toContainText('reads each night step aloud');
	await create.tap();

	// Setup as ever: the characters, then the bag, dealt at random.
	await expect(page).toHaveURL(/\/game\/[\w-]+\/setup$/);
	const board = new URL(page.url()).pathname.replace(/\/setup$/, '');
	await setPlayers(page, 6);
	for (const name of [
		'Werewolf',
		'Add another Werewolf',
		'Seer',
		'Villager',
		'Add another Villager',
		'Add another Villager'
	])
		await page.getByRole('button', { name, exact: true }).tap();
	await buildBag(page);
	await expect(page).toHaveURL(`${board}/draw`);
	// No Storyteller to check the deal, so each player sees theirs on this device straight away.
	await page.getByRole('button', { name: 'Deal to everyone' }).tap();
	await expect(page.getByRole('button', { name: /^Tile .+, held by/ })).toHaveCount(6);
	return board;
}

test('the app reads a Werewolf night aloud, and Blood on the Clocktower needs a Storyteller', async ({
	page
}) => {
	await fakeVoice(page);
	await page.clock.install();
	await addGameFiles(page, 'werewolf');
	await page.goto('/new');
	const host = page.getByRole('combobox', { name: 'Host' });
	const theApp = page.getByRole('option', { name: /^The app \(Beta\)/ });
	// Who can run it is each game's own rule (Trevor, 2026-12-22): Blood on the Clocktower needs
	// a Storyteller, so the app is listed but can't be chosen.
	await chooseScript(page, 'Trouble Brewing');
	await host.tap();
	await expect(theApp).toContainText('Blood on the Clocktower needs a Storyteller.');
	await expect(theApp).toHaveAttribute('data-disabled', '');
	await page.keyboard.press('Escape');
	await expect(theApp).toBeHidden();
	const board = await dealWerewolf(page);

	// Its board is the narrator: no seat, no character.
	await page.goto(board);
	const narrator = page.getByTestId('narrator');
	await expect(narrator).toBeVisible();
	await expect(page.getByRole('button', { name: /^Seat 1:/ })).toHaveCount(0);
	const status = page.getByTestId('narrator-status');
	await expect(status).toHaveText('Night 1');
	await expect(page.locator('[data-testid^="table-seat-"]')).toHaveCount(6);
	await narrator.getByRole('button', { name: 'Start' }).tap();

	// Everyone closes their eyes, then the Werewolves wake and have time to choose.
	const line = page.getByTestId('narrator-line');
	await expect(line)
		.toHaveText('Werewolf, open your eyes.', { timeout: 10_000 })
		.catch(() => {});
	await expect(page.getByTestId('narrator-timer')).toBeVisible();
	await expect(narrator).toHaveAttribute('data-phase', 'night');
	await expect(narrator).toContainText('Next: Seer.');
	expect(await said(page)).toEqual([
		'Night falls. Everyone, close your eyes.',
		'Werewolf, open your eyes.',
		'Each night, the Werewolves choose a player together: they die.'
	]);
	await expect(narrator).toContainText('Step 2 of 4');
	// Pause holds the countdown.
	await narrator.getByRole('button', { name: 'Pause' }).tap();
	const left = await page.getByTestId('narrator-timer').getAttribute('aria-label');
	await page.clock.runFor(5000);
	await expect(page.getByTestId('narrator-timer')).toHaveAttribute('aria-label', left!);
	await narrator.getByRole('button', { name: 'Resume' }).tap();
	// Their time runs out and they go back to sleep; then the Seer.
	await page.clock.runFor(21_000);
	await expect(narrator).toContainText('Step 3 of 4');
	await expect.poll(() => said(page)).toContain('Werewolf, close your eyes.');
	await expect.poll(() => said(page)).toContain('Seer, open your eyes.');
	// Skip moves on: morning comes, and the day can start.
	await narrator.getByRole('button', { name: 'Skip' }).tap();
	await expect(narrator).toHaveAttribute('data-phase', 'done');
	await expect(line).toHaveText('The night is over.');
	expect((await said(page)).at(-1)).toBe('Morning comes. Everyone, open your eyes.');
	await narrator.getByRole('button', { name: 'Start the day' }).tap();
	await expect(status).toHaveText('Day 1');
	// By day a tap on a seat says who died, and another takes it back.
	const alex = page.getByTestId('table-seat-0');
	await alex.tap();
	await expect(alex).toHaveAttribute('aria-pressed', 'true');
	await alex.tap();
	await expect(alex).toHaveAttribute('aria-pressed', 'false');
	await alex.tap();
	await narrator.getByRole('button', { name: 'Start the night' }).tap();
	await expect(status).toContainText('Night 2');
	await expect(alex.locator('button')).toHaveCount(0);
});

/** `seconds` of silence as a WAV file, for a recording. */
function silence(seconds: number): Buffer {
	const rate = 8000;
	const data = Buffer.alloc(Math.round(seconds * rate) * 2);
	const head = Buffer.alloc(44);
	head.write('RIFF', 0);
	head.writeUInt32LE(36 + data.length, 4);
	head.write('WAVEfmt ', 8);
	head.writeUInt32LE(16, 16);
	head.writeUInt16LE(1, 20);
	head.writeUInt16LE(1, 22);
	head.writeUInt32LE(rate, 24);
	head.writeUInt32LE(rate * 2, 28);
	head.writeUInt16LE(2, 32);
	head.writeUInt16LE(16, 34);
	head.write('data', 36);
	head.writeUInt32LE(data.length, 40);
	return Buffer.concat([head, data]);
}

// Bella reads it when her recordings are here (Trevor, 2026-12-23: made when needed, on our own
// Cloudflare); the test above has no voice server, so there the device's own voice read it.
test('Bella reads the night from recordings fetched at the deal, offline too', async ({ page }) => {
	await fakeVoice(page);
	const asked: string[] = [];
	await page.route('**/api/narrator-voice', async (route) => {
		asked.push((route.request().postDataJSON() as { text: string }).text);
		await route.fulfill({ contentType: 'audio/mpeg', body: silence(0.1) });
	});
	await addGameFiles(page, 'werewolf');
	await page.goto('/new');
	const board = await dealWerewolf(page);
	// Fetched while the players look at their characters, each phrase once.
	await expect.poll(() => asked).toContain('they die.');
	await page.goto(board);
	const narrator = page.getByTestId('narrator');
	await expect(narrator.getByRole('button', { name: 'Start' })).toBeEnabled();
	expect(asked).toHaveLength(new Set(asked).size);
	expect(asked).toEqual(expect.arrayContaining(['Everyone,', 'close your eyes.', 'Seer,']));

	await page.route('**/api/narrator-voice', (route) => route.abort());
	await narrator.getByRole('button', { name: 'Start' }).tap();
	const line = page.getByTestId('narrator-line');
	await expect(line).toHaveText('Night falls. Everyone, close your eyes.');
	await expect(line).toHaveText('Werewolf, open your eyes.', { timeout: 10_000 });
	await narrator.getByRole('button', { name: 'Skip' }).tap();
	await expect(line).toHaveText('Seer, open your eyes.');
	expect(await said(page)).toEqual([]);
});
