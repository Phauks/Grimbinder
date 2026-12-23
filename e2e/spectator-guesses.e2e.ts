import { expect, test } from '@playwright/test';
import { demoRoom, join } from './demo-room.ts';
import { closePane, openPane, paneButton } from './players.ts';
import { openTab } from './tabs.ts';

// Plan M174 (Trevor, 2026-12-23, picked from the mockups): people watching guess who is evil.
// Nobody else hears of it until the game is over, then everyone sees who guessed what.

test('someone watching guesses who is evil, and everyone sees it once the game is over', async ({
	page,
	browser
}, testInfo) => {
	// Three devices through a game's end.
	test.setTimeout(90_000);
	const code = await demoRoom(page);
	const mina = await join(browser, testInfo.project.use, code, 'Mina');
	const theo = await join(browser, testInfo.project.use, code, 'Theo');

	await openTab(mina, 'Guesses');
	const guess = mina.getByTestId('spectator-guess');
	await expect(guess.getByRole('heading', { name: 'Who is evil?' })).toBeVisible();
	const pick = (name: string) => guess.getByRole('button', { name });
	await pick('Dev').tap();
	await pick('Gus').tap();
	await expect(mina.getByTestId('guess-count')).toHaveText('2 of 2');
	// As many as the table has: another waits for one to be taken back.
	await expect(pick('Fay')).toBeDisabled();
	await pick('Dev').tap();
	await pick('Fay').tap();
	await expect(pick('Fay')).toHaveAttribute('aria-pressed', 'true');
	await guess.getByRole('combobox', { name: 'Which is the Demon?' }).tap();
	await mina.getByRole('option', { name: 'Gus' }).tap();
	// The room keeps it.
	await mina.reload();
	await openTab(mina, 'Guesses');
	await expect(pick('Fay')).toHaveAttribute('aria-pressed', 'true');
	await expect(guess.getByRole('combobox', { name: 'Which is the Demon?' })).toHaveText('Gus');

	// Another spectator sees only their own.
	await openTab(theo, 'Guesses');
	await expect(theo.getByTestId('guess-count')).toHaveText('0 of 2');
	await theo.getByTestId('spectator-guess').getByRole('button', { name: 'Gus' }).tap();
	await expect(theo.getByTestId('guess-count')).toHaveText('1 of 2');

	await paneButton(page, 'Session', 'End game');
	const end = page.getByRole('alertdialog', { name: 'End game?' });
	await end.getByRole('combobox', { name: 'Winner' }).tap();
	await page.getByRole('option', { name: 'Good', exact: true }).tap();
	await end.getByRole('button', { name: 'Confirm', exact: true }).tap();
	await expect(page.getByTestId('game-over')).toBeVisible();

	// The Storyteller sees them at once, with who was right.
	const session = await openPane(page, 'Session');
	const best = session.getByTestId('spectator-guesses').getByTestId('guess-best');
	await expect(best.getByRole('listitem')).toHaveText([
		/^Mina\s*2 of 2 and the Demon, since Day 2$/,
		/^Theo\s*1 of 2, since Day 2$/
	]);

	// A spectator sees who was picked, but not who was evil until the grimoire is shared.
	const results = theo.getByTestId('guess-results');
	await expect(results.getByTestId('guess-share')).toHaveText([
		/^Gus\s*2 of 2\s*$/,
		/^Fay\s*1 of 2\s*$/
	]);
	await expect(results.getByTestId('guess-best')).toHaveCount(0);
	await closePane(page);
	await page.getByTestId('game-over').tap();
	await page.getByRole('menuitem', { name: 'Share grim' }).tap();
	await page
		.getByRole('alertdialog', { name: 'Share the grimoire?' })
		.getByRole('button', { name: 'Confirm', exact: true })
		.tap();
	const final = theo.getByRole('dialog', { name: 'Final grimoire' });
	await final.getByRole('button', { name: 'Close' }).first().tap();
	await openTab(theo, 'Guesses');
	await expect(results.getByTestId('guess-best').getByRole('listitem')).toHaveText([
		/^Mina\s*2 of 2 and the Demon/,
		/^You\s*1 of 2/
	]);
	await expect(results.getByTestId('guess-share').first()).toContainText('Imp');
});
