import { expect, test, type Page } from '@playwright/test';
import { chooseCollection, chooseGame, chooseScript } from './new-game.ts';
import { pickNumber } from './number-select.ts';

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

test('the app reads a Werewolf night aloud, and Blood on the Clocktower needs a Storyteller', async ({
	page
}) => {
	await fakeVoice(page);
	await page.clock.install();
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
	const create = page.getByRole('button', { name: 'Create game' });
	await chooseGame(page, 'Werewolf');
	await chooseCollection(page, 'Werewolf');
	await chooseScript(page, 'Classic Werewolf');
	await host.tap();
	await theApp.tap();
	await expect(page.getByTestId('host-hint')).toContainText('reads each night step aloud');
	await create.tap();

	// Setup as ever: the characters, then the bag, dealt at random.
	await expect(page).toHaveURL(/\/game\/[\w-]+\/setup$/);
	const board = new URL(page.url()).pathname.replace(/\/setup$/, '');
	await pickNumber(page, 'Players', 6);
	for (const name of [
		'Werewolf',
		'Add another Werewolf',
		'Seer',
		'Villager',
		'Add another Villager',
		'Add another Villager'
	])
		await page.getByRole('button', { name, exact: true }).tap();
	await page.getByRole('button', { name: 'Build bag' }).tap();
	await expect(page).toHaveURL(`${board}/draw`);
	await page.getByRole('button', { name: 'Deal' }).tap();
	await page
		.getByRole('alertdialog', { name: 'Deal at random?' })
		.getByRole('button', { name: 'Confirm' })
		.tap();
	await expect(page.getByRole('button', { name: 'Deal' })).toBeDisabled();

	// Its board is the narrator: no seat, no character.
	await page.goto(board);
	const narrator = page.getByTestId('narrator');
	await expect(narrator).toBeVisible();
	await expect(page.getByRole('button', { name: /^Seat 1:/ })).toHaveCount(0);
	await expect(narrator.getByRole('heading', { name: 'Night 1' })).toBeVisible();
	await narrator.getByRole('button', { name: 'Start' }).tap();

	// Everyone closes their eyes, then the Werewolves wake and have time to choose.
	const line = page.getByTestId('narrator-line');
	await expect(line)
		.toHaveText('Werewolf, open your eyes.', { timeout: 10_000 })
		.catch(() => {});
	await expect(page.getByTestId('narrator-timer')).toBeVisible();
	await expect(narrator).toHaveAttribute('data-part', 'act');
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
	await expect(narrator).toHaveAttribute('data-part', 'done');
	await expect(line).toHaveText('The night is over.');
	expect((await said(page)).at(-1)).toBe('Morning comes. Everyone, open your eyes.');
	await narrator.getByRole('button', { name: 'Start the day' }).tap();
	await expect(narrator.getByRole('heading', { name: 'Day 1' })).toBeVisible();
	await narrator.getByRole('button', { name: 'Start the night' }).tap();
	await expect(narrator.getByRole('heading', { name: 'Night 2' })).toBeVisible();
});
