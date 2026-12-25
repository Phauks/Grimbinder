import { expect, test, type Page } from '@playwright/test';
import { addPlayers, createGame } from './new-game.ts';
import { addGameFiles } from './game-files.ts';
import { expectSeatsApart } from './seats-apart.ts';
import { hostRoom, phoneJoins } from './table-rooms.ts';

/**
 * Under Your Hat (Trevor, 2026-12-22, "Build both ways to play"): on one phone held to the forehead,
 * by tilt and by tap; and on each player's own device, where the guesser is never shown the word.
 */
async function create(page: Page): Promise<void> {
	await createGame(page, 'Under Your Hat', /\/quick-games\/wildheart-under-your-hat$/);
	await addPlayers(page, ['Alex', 'Bea']);
	await page.getByRole('button', { name: 'Start', exact: true }).tap();
	await expect(page.getByTestId('wildheart-under-your-hat')).toHaveAttribute('data-phase', 'ready');
}

/** Turns the phone as its sensor would report it, held on its long side. */
const turnTo = (page: Page, beta: number, gamma: number) =>
	page.evaluate((at) => window.dispatchEvent(new DeviceOrientationEvent('deviceorientation', at)), {
		beta,
		gamma
	});
const level = (page: Page) => turnTo(page, 0, 90);

test.beforeEach(({ page }) => addGameFiles(page, 'under-your-hat'));

test('one phone on the forehead: tilt or tap for each word, then go over them and pass it on', async ({
	page
}) => {
	await create(page);
	await expect(page.getByTestId('wildheart-under-your-hat-next')).toHaveText(
		'Pass the device to Alex'
	);
	await page.getByRole('button', { name: 'Start the turn' }).tap();
	const face = page.getByTestId('wildheart-under-your-hat-face');
	await expect(face).toContainText('Phone on your forehead, Alex');
	const word = page.getByTestId('wildheart-under-your-hat-word');
	await expect(word).toBeVisible();

	// Down is got, once until the phone is level again.
	const first = await word.textContent();
	await level(page);
	await turnTo(page, 180, 30);
	await expect(face).toHaveAttribute('data-flash', 'got');
	await expect(page.getByTestId('wildheart-under-your-hat-got')).toContainText('1');
	await expect(word).toBeVisible();
	await turnTo(page, 180, 20);
	expect(await word.textContent()).not.toBe(first);
	await expect(page.getByTestId('wildheart-under-your-hat-got')).toContainText('1');
	// Up is pass.
	await level(page);
	await turnTo(page, 0, 30);
	await expect(face).toHaveAttribute('data-flash', 'pass');
	await expect(word).toBeVisible();
	// And the halves of the screen do the same.
	await face.getByRole('button', { name: 'Got it' }).tap();
	await expect(page.getByTestId('wildheart-under-your-hat-got')).toContainText('2');
	await expect(word).toBeVisible();
	await face.getByRole('button', { name: 'End turn' }).tap();

	await expect(page.getByTestId('wildheart-under-your-hat-result')).toHaveText('Alex got 2.');
	const words = page.getByTestId('wildheart-under-your-hat-words').getByRole('button');
	await expect(words).toHaveCount(4);
	await words.last().tap();
	await expect(page.getByTestId('wildheart-under-your-hat-result')).toHaveText('Alex got 3.');
	await page.getByRole('button', { name: 'Pass to Bea' }).tap();
	await expect(page.getByTestId('wildheart-under-your-hat-next')).toHaveText(
		'Pass the device to Bea'
	);

	// Leaving before the count is over starts nothing.
	await page.getByRole('button', { name: 'Start the turn' }).tap();
	await face.getByRole('button', { name: 'Cancel' }).tap();
	await expect(face).toHaveCount(0);
	await expect(page.getByTestId('wildheart-under-your-hat')).toHaveAttribute('data-phase', 'ready');
});

test('the clock ends the turn, and the points follow the last player', async ({ page }) => {
	await create(page);
	await page.evaluate(() => {
		const key = 'grim-games:wildheart-under-your-hat-game:v1';
		const game = JSON.parse(localStorage.getItem(key)!);
		localStorage.setItem(key, JSON.stringify({ ...game, seconds: 1 }));
	});
	await page.reload();
	for (const button of ['Pass to Bea', 'See the points']) {
		await page.getByRole('button', { name: 'Start the turn' }).tap();
		await expect(page.getByTestId('wildheart-under-your-hat')).toHaveAttribute(
			'data-phase',
			'review'
		);
		await page.getByTestId('wildheart-under-your-hat-words').getByRole('button').first().tap();
		await page.getByRole('button', { name: button }).tap();
	}
	await expect(page.getByTestId('wildheart-under-your-hat-leader')).toHaveText(
		'Alex and Bea lead.'
	);
	await page.getByRole('button', { name: 'Next round' }).tap();
	await expect(page.getByTestId('wildheart-under-your-hat')).toHaveAttribute('data-phase', 'ready');
});

test('each player on their own device: everyone but the guesser sees the word', async ({
	page,
	browser
}, testInfo) => {
	test.setTimeout(120_000);
	const code = await hostRoom(page, 'Under Your Hat', 'quick-games/wildheart-under-your-hat');
	const bea = await phoneJoins(
		browser,
		testInfo,
		'quick-games/wildheart-under-your-hat',
		code,
		'Bea'
	);
	const cal = await phoneJoins(
		browser,
		testInfo,
		'quick-games/wildheart-under-your-hat',
		code,
		'Cal'
	);
	await page.getByRole('button', { name: 'Start', exact: true }).tap();

	await expect(bea.getByRole('button', { name: 'Start the turn' })).toBeDisabled();
	await expectSeatsApart(bea, 'table-seat', 3);
	await page.getByRole('button', { name: 'Start the turn' }).tap();
	const card = (phone: Page) => phone.getByTestId('wildheart-under-your-hat-card');
	await expect(card(page)).toContainText('Your turn to guess');
	await expect(card(bea)).toBeVisible();
	const word = (await card(bea).textContent())!.trim();
	await expect(card(cal)).toHaveText(word);
	await expect(page.locator('body')).not.toContainText(word);
	// The guesser may pass; only the others know a guess is right.
	await expect(page.getByRole('button', { name: 'Got it' })).toBeDisabled();
	await bea.getByRole('button', { name: 'Got it' }).tap();
	await expect(page.getByTestId('wildheart-under-your-hat-count')).toHaveText('Got 1, passed 0');
	await expect(card(cal)).not.toHaveText(word);
	await page.getByRole('button', { name: 'Pass', exact: true }).tap();
	await expect(cal.getByTestId('wildheart-under-your-hat-count')).toHaveText('Got 1, passed 1');

	await page.getByRole('button', { name: 'End turn' }).tap();
	for (const phone of [page, bea, cal])
		await expect(phone.getByTestId('wildheart-under-your-hat-result')).toHaveText('Alex got 1.');
	await cal.getByRole('button', { name: 'Next, Bea' }).tap();
	await expect(bea.getByRole('button', { name: 'Start the turn' })).toBeEnabled();
});
