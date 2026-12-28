import { addDataPacks } from './game-files.ts';
import { expect, test, type Page } from '@playwright/test';
import underYourHat from '../src/lib/core/testing/games/under-your-hat.game.json' with { type: 'json' };
import foolsGoldFile from '../src/lib/core/testing/games/fools-gold.game.json' with { type: 'json' };
import { addPlayers, chooseGame } from './new-game.ts';
import { hostRoom, phoneJoins } from './table-rooms.ts';

/**
 * Quick guessing games and games of made-up answers someone made (Trevor, 2026-12-22, the plan
 * for every game in one format): the file goes in the Library, New game lists it, and it is
 * played on its own screen, on one phone or on phones that have no copy of the file.
 */
const whole = (id: string, name: string, game: object) => ({
	kind: 'game',
	format: 2,
	id,
	name,
	version: 1,
	sources: [],
	game
});
const QUICK_QUICK = whole('quick-quick', 'Quick Quick', {
	setup: underYourHat.game.setup,
	words: underYourHat.game.words,
	turns: { seconds: 30 }
});
/** One turn each and roles under names of its own. */
const TALL_TALES = whole('tall-tales', 'Tall Tales', {
	types: [
		{ id: 'witness', one: 'Witness', many: 'Witnesses', called: 'the Witness' },
		{ id: 'liar', one: 'Liar', many: 'Liars', called: 'a Liar', rest: true }
	],
	setup: { ...foolsGoldFile.game.setup, min: 3 },
	answers: { guesser: { one: 'Circuit Judge' } },
	turns: { most: 2, first: 1 },
	points: foolsGoldFile.game.points
});

async function addToLibrary(page: Page, file: typeof QUICK_QUICK): Promise<void> {
	await addDataPacks(page);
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

async function create(page: Page, file: typeof QUICK_QUICK, route: string): Promise<void> {
	await addToLibrary(page, file);
	await page.goto('/new-game');
	await chooseGame(page, `${file.name} (Custom)`);
	await page.getByTestId('create-game').tap();
	await expect(page).toHaveURL(new RegExp(`/${route}/${file.id}$`));
}

/** Holds the card and reads it, then answers as it says; true when it holds the real answer. */
async function answer(page: Page, id: string, fake: string, button: string): Promise<boolean> {
	const field = page.getByTestId(`${id}-answer`);
	await expect(field).toBeDisabled();
	const card = page.getByTestId('word-game-card');
	await card.dispatchEvent('pointerdown', { pointerId: 1, isPrimary: true });
	const text = (await page.getByTestId('word-game-secret').textContent())!;
	await card.dispatchEvent('pointerup', { pointerId: 1, isPrimary: true });
	const honest = text.includes('Witness');
	if (!honest) {
		expect(text).toContain('Liar');
		await field.fill(fake);
	}
	await page.getByRole('button', { name: button, exact: true }).tap();
	return honest;
}

test('a quick guessing game added to the Library is played on one phone', async ({ page }) => {
	await create(page, QUICK_QUICK, 'quick-games');
	await addPlayers(page, ['Alex', 'Bea']);
	await page.getByRole('button', { name: 'Start', exact: true }).tap();
	const game = page.getByTestId('quick-quick');
	await expect(game).toHaveAttribute('data-phase', 'ready');

	// Deleted from the Library, the game in play keeps the file it started with.
	await page.evaluate(() => localStorage.removeItem('grim-games:custom-games:v1'));
	await page.reload();
	await page.getByRole('button', { name: 'Start the turn' }).tap();
	const face = page.getByTestId('quick-quick-face');
	await expect(page.getByTestId('quick-quick-word')).toBeVisible();
	await face.getByRole('button', { name: 'Got it' }).tap();
	await expect(page.getByTestId('quick-quick-got')).toContainText('1');
	await expect(page.getByTestId('quick-quick-word')).toBeVisible();
	await face.getByRole('button', { name: 'End turn' }).tap();
	await expect(page.getByTestId('quick-quick-result')).toHaveText('Alex got 1.');
	await page.getByRole('button', { name: 'Pass to Bea' }).tap();
	await expect(page.getByTestId('quick-quick-next')).toHaveText('Pass the device to Bea');
});

test('a game of made-up answers added to the Library is played on one phone', async ({ page }) => {
	await create(page, TALL_TALES, 'bluff-games');
	await addPlayers(page, ['Alex', 'Bea', 'Cal']);
	await page.getByRole('button', { name: 'Start', exact: true }).tap();
	await expect(page.getByTestId('tall-tales-status')).toHaveText(
		'Alex is the Circuit Judge · Turn 1 of 3'
	);
	const honest = [
		await answer(page, 'tall-tales', 'A fib from Bea', 'Done, pass it on'),
		await answer(page, 'tall-tales', 'A fib from Cal', 'Done, pass it on')
	];
	expect(honest.filter(Boolean)).toHaveLength(1);

	const liar = honest[0] ? 'Cal' : 'Bea';
	await page.getByTestId('tall-tales-answers').getByRole('button', { name: liar }).tap();
	await page.getByRole('button', { name: 'It’s a fake' }).tap();
	await expect(page.getByTestId('tall-tales-outcome')).toHaveText('Alex found every fake.');
	await page.getByRole('button', { name: 'Next, Bea' }).tap();
	await expect(page.getByTestId('tall-tales-status')).toHaveText(
		'Bea is the Circuit Judge · Turn 2 of 3'
	);
});

test('phones with no copy of a quick guessing game play it in a room', async ({
	page,
	browser
}, testInfo) => {
	test.slow();
	await addToLibrary(page, QUICK_QUICK);
	const code = await hostRoom(page, 'Quick Quick (Custom)', 'quick-quick');
	const bea = await phoneJoins(browser, testInfo, 'quick-quick', code, 'Bea');
	await expect(bea.getByRole('heading', { name: 'Quick Quick' })).toBeVisible();
	await page.getByRole('button', { name: 'Start', exact: true }).tap();
	await page.getByRole('button', { name: 'Start the turn' }).tap();
	const word = (await bea.getByTestId('quick-quick-card').textContent())!.trim();
	await expect(page.locator('body')).not.toContainText(word);
	await bea.getByRole('button', { name: 'Got it' }).tap();
	await expect(page.getByTestId('quick-quick-count')).toHaveText('Got 1, passed 0');
});

test('phones with no copy of a game of made-up answers play it in a room', async ({
	page,
	browser
}, testInfo) => {
	test.slow();
	await addToLibrary(page, TALL_TALES);
	const code = await hostRoom(page, 'Tall Tales (Custom)', 'tall-tales');
	const phones: Page[] = [];
	for (const name of ['Bea', 'Cal'])
		phones.push(await phoneJoins(browser, testInfo, 'tall-tales', code, name));
	await expect(phones[0].getByRole('heading', { name: 'Tall Tales' })).toBeVisible();
	await page.getByRole('button', { name: 'Start', exact: true }).tap();
	await expect(page.getByText('You are the Circuit Judge')).toBeVisible();
	const honest: boolean[] = [];
	for (const phone of phones) honest.push(await answer(phone, 'tall-tales', 'A fib', 'Send'));
	expect(honest.filter(Boolean)).toHaveLength(1);
	for (const phone of [page, ...phones])
		await expect(phone.getByTestId('tall-tales')).toHaveAttribute('data-phase', 'guess');
});

test('a game this device has no file for says so', async ({ page }) => {
	for (const kind of ['quick-games', 'bluff-games']) {
		await page.goto(`/${kind}/lost-game`);
		await expect(page.getByTestId('word-game-missing')).toBeVisible();
	}
});
