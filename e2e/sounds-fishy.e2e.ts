import { expect, test, type Page } from '@playwright/test';
import { addPlayers, createGame } from './new-game.ts';
import { expectSeatsApart } from './seats-apart.ts';
import { hostRoom, phoneJoins } from './table-rooms.ts';

/**
 * Sounds Fishy (Trevor, 2026-12-22, "Build as mocked"): everyone but the Guesser answers a
 * strange question, one of them with the truth, on one phone passed round or on each player's own
 * device, where the Guesser is never shown the real answer.
 */
const field = (page: Page) => page.getByTestId('sounds-fishy-answer');

/** Holds the card and reads it: the Kipper, or a Red Herring, and the real answer on both. */
async function look(page: Page): Promise<{ kipper: boolean; real: string }> {
	await expect(field(page)).toBeDisabled();
	const card = page.getByTestId('word-game-card');
	await card.dispatchEvent('pointerdown', { pointerId: 1, isPrimary: true });
	const text = (await page.getByTestId('word-game-secret').textContent())!;
	await card.dispatchEvent('pointerup', { pointerId: 1, isPrimary: true });
	await expect(page.getByTestId('word-game-secret')).toHaveCount(0);
	return { kipper: text.includes('True Blue Kipper'), real: text.split(': ').slice(1).join(': ') };
}

/** Answers as the card says, a fake for a Red Herring; true when it was the Kipper's. */
async function answer(page: Page, fake: string, button: string): Promise<boolean> {
	const { kipper, real } = await look(page);
	if (kipper) await expect(field(page)).toHaveValue(real);
	else await field(page).fill(fake);
	await page.getByRole('button', { name: button, exact: true }).tap();
	return kipper;
}

test('one phone passed round: a fake from each Red Herring, then the Guesser picks them out', async ({
	page
}) => {
	await createGame(page, 'Sounds Fishy (Beta)', /\/sounds-fishy$/);
	await expect(page.getByText('Sounds Fishy needs 4 to 10 players.')).toBeVisible();
	await addPlayers(page, ['Alex', 'Bea', 'Cal', 'Dee']);
	await page.getByRole('button', { name: 'Start', exact: true }).tap();
	const game = page.getByTestId('sounds-fishy');
	await expect(game).toHaveAttribute('data-phase', 'answer');
	await expect(page.getByTestId('sounds-fishy-status')).toHaveText(
		'Alex is the Guesser · Turn 1 of 8'
	);
	await expectSeatsApart(page, 'table-seat', 4);

	// A question that won't do is changed for another.
	const question = page.getByTestId('sounds-fishy-question');
	const first = (await question.textContent())!;
	await page.getByRole('button', { name: 'Another question' }).tap();
	await expect(question).not.toHaveText(first);

	const names = ['Bea', 'Cal', 'Dee'];
	let kipper = '';
	for (const [at, name] of names.entries()) {
		await expect(page.getByTestId('sounds-fishy-pass')).toHaveText(`Pass the device to ${name}`);
		await expect(page.getByTestId('sounds-fishy-progress')).toHaveText(`${at} of 3 have answered.`);
		if (await answer(page, `Fake from ${name}`, 'Done, pass it on')) kipper = name;
	}
	expect(kipper).not.toBe('');

	await expect(game).toHaveAttribute('data-phase', 'guess');
	const list = page.getByTestId('sounds-fishy-answers');
	await expect(list.getByRole('button')).toHaveCount(3);
	const fake = page.getByRole('button', { name: 'It’s a fake' });
	await expect(fake).toBeDisabled();
	// A seat round the table picks its answer, as the list does.
	const [one, two] = names.filter((name) => name !== kipper);
	await page.getByTestId('table-seat-' + ['Alex', ...names].indexOf(one)).tap();
	await expect(list.getByRole('button', { name: one })).toHaveAttribute('aria-pressed', 'true');
	await fake.tap();
	await expect(list.getByRole('button', { name: one })).toBeDisabled();
	await expect(page.getByRole('button', { name: 'Stop, keep 1' })).toBeVisible();
	await list.getByRole('button', { name: two }).tap();
	await fake.tap();

	await expect(page.getByTestId('sounds-fishy-outcome')).toHaveText('Alex found every fake.');
	await expect(list.getByRole('button', { name: kipper })).toContainText('Real');
	const sources = page.getByTestId('sounds-fishy-sources').getByRole('link');
	await expect(sources.first()).toHaveAttribute('href', /^https:\/\/en\.wikipedia\.org\/wiki\/./);
	await expect(sources.last()).toHaveAttribute(
		'href',
		/^https:\/\/www\.wikidata\.org\/wiki\/Q\d+$/
	);

	await page.getByRole('button', { name: 'Next, Bea' }).tap();
	await expect(page.getByTestId('sounds-fishy-pass')).toHaveText('Pass the device to Alex');
	await page.reload();
	await expect(page.getByTestId('sounds-fishy-status')).toHaveText(
		'Bea is the Guesser · Turn 2 of 8'
	);
});

test('each player on their own device: the Guesser never sees the real answer', async ({
	page,
	browser
}, testInfo) => {
	test.setTimeout(150_000);
	const code = await hostRoom(page, 'Sounds Fishy (Beta)', 'sounds-fishy');
	const phones: Page[] = [];
	for (const name of ['Bea', 'Cal', 'Dee'])
		phones.push(await phoneJoins(browser, testInfo, 'sounds-fishy', code, name));
	await page.getByRole('button', { name: 'Start', exact: true }).tap();

	const cards = await Promise.all(phones.map(look));
	const { real } = cards[0];
	expect(cards.filter((c) => c.kipper)).toHaveLength(1);
	expect(cards.every((c) => c.real === real)).toBe(true);
	await expect(page.getByText('You are the Guesser')).toBeVisible();
	await expect(page.locator('body')).not.toContainText(real);

	const at = cards.findIndex((c) => c.kipper);
	const [first, second] = phones.filter((_, seat) => seat !== at);
	// A Red Herring can't send the truth.
	await field(first).fill(real);
	await expect(first.getByTestId('sounds-fishy-progress')).toHaveText(
		'That is the real answer. Make one up.'
	);
	await expect(first.getByRole('button', { name: 'Send' })).toBeDisabled();
	await field(first).fill('a plausible fib');
	await first.getByRole('button', { name: 'Send' }).tap();
	await expect(page.getByTestId('sounds-fishy-progress')).toHaveText('1 of 3 have answered.');
	await expect(page.locator('body')).not.toContainText('plausible');
	await phones[at].getByRole('button', { name: 'Send' }).tap();
	await expect(page.getByTestId('sounds-fishy-progress')).toHaveText('2 of 3 have answered.');

	// The last one has left: the host goes on without them.
	await second.close();
	await page.getByRole('button', { name: 'Go on without them' }).tap();
	const list = page.getByTestId('sounds-fishy-answers');
	await expect(list.getByRole('button')).toHaveCount(2);
	await expect(
		first.getByTestId('sounds-fishy-answers').getByRole('button').first()
	).toBeDisabled();
	await list.getByRole('button', { name: ['Bea', 'Cal', 'Dee'][at] }).tap();
	await page.getByRole('button', { name: 'It’s a fake' }).tap();
	for (const phone of [page, first])
		await expect(phone.getByTestId('sounds-fishy-outcome')).toHaveText(
			'Alex called the real answer a fake.'
		);
	await first.getByRole('button', { name: 'Next, Bea' }).tap();
	await expect(page.getByTestId('sounds-fishy-status')).toHaveText(
		'Bea is the Guesser · Turn 2 of 8'
	);
});
