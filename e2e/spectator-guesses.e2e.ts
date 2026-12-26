import { expect, test } from '@playwright/test';
import { demoRoom, join } from './demo-room.ts';
import { firstNight } from './first-night.ts';
import { sitInSeat } from './player-name.ts';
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
	await guess.getByRole('combobox', { name: 'Which is the Beast?' }).tap();
	await mina.getByRole('option', { name: 'Gus' }).tap();
	// The room keeps it.
	await mina.reload();
	await openTab(mina, 'Guesses');
	await expect(pick('Fay')).toHaveAttribute('aria-pressed', 'true');
	await expect(guess.getByRole('combobox', { name: 'Which is the Beast?' })).toHaveText('Gus');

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
		/^Mina\s*2 of 2 and the Beast, since Day 2$/,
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
	const final = theo.getByRole('dialog', { name: 'Final binder' });
	await final.getByRole('button', { name: 'Close' }).first().tap();
	await openTab(theo, 'Guesses');
	await expect(results.getByTestId('guess-best').getByRole('listitem')).toHaveText([
		/^Mina\s*2 of 2 and the Beast/,
		/^You\s*1 of 2/
	]);
	await expect(results.getByTestId('guess-share').first()).toContainText('Outlaw');
});

test('someone watching who takes a seat stops guessing, and their other tabs still open', async ({
	page,
	browser
}, testInfo) => {
	// Guesses goes while another tab is open; the pane once stopped answering then.
	test.setTimeout(90_000);
	await firstNight(page);
	await closePane(page);
	const board = new URL(page.url()).pathname;
	await page.goto(`${board}/room`);
	await expect(page.getByTestId('share-code')).toHaveText(/^\d{3} \d{3}$/);
	const code = (await page.getByTestId('share-code').textContent())!.replace(/\s/g, '');
	await page.goto(board);
	const mina = await join(browser, testInfo.project.use, code, 'Mina');
	await openTab(mina, 'Guesses');
	await expect(mina.getByTestId('guess-count')).toBeVisible();
	await openTab(mina, 'Theme');
	await openTab(mina, 'Grim');
	await sitInSeat(mina, 1);
	await openTab(mina, 'Script');
	await expect(mina.getByRole('tab', { name: 'Script', exact: true })).toHaveAttribute(
		'aria-selected',
		'true'
	);
	await expect(mina.getByRole('tab', { name: 'Guesses' })).toHaveCount(0);
	for (const name of ['History', 'Script']) {
		await openTab(mina, name);
		await expect(mina.getByRole('tab', { name, exact: true })).toHaveAttribute(
			'aria-selected',
			'true'
		);
		await expect(mina.getByRole('tabpanel', { name, exact: true })).toBeVisible();
	}
});
