import { expect, test } from '@playwright/test';
import { addGameFiles } from './game-files.ts';
import { addChoice, setChoice } from './vote-choice.ts';
import { addSpecialRules } from './special-rules.ts';
import { addGameModes } from './game-mode-files.ts';

// The app's special rules and game modes are in the Workshop (Trevor, 2026-12-23 and
// 2026-12-25); these play them.
test.beforeEach(async ({ page }) => {
	await addSpecialRules(page);
	await addGameModes(page);
});

/**
 * The room vote chooses the game too (Trevor, 2026-12-17: "allow room vote to also vote on the
 * kind of game, not just the specifics of a clocktower game"): each choice starts with New
 * game's Game drop-down, the script, game mode and special rules follow that game, and Play
 * opens New game on the game that won.
 */
test('the room votes between games, and Play opens New game on the winner', async ({
	page,
	browser
}, testInfo) => {
	await addGameFiles(page, 'werewolf', 'mafia', 'imposter');
	// One vote, ended with its 15-second final call (Trevor, 2026-10-26).
	test.setTimeout(90_000);
	await page.goto('/new-game');
	await page.getByRole('link', { name: 'Room vote' }).tap();
	await expect(page).toHaveURL(/\/room-vote$/);
	const sheet = page.getByRole('main');
	const joinCode = sheet.getByTestId('share-code');
	await expect(joinCode).toHaveText(/^\d{3} \d{3}$/);
	const code = (await joinCode.textContent())!.replace(/\s/g, '');
	const phoneContext = await browser.newContext({ ...testInfo.project.use });
	const phone = await phoneContext.newPage();
	await phone.goto(`/join/${code}`);
	await expect(phone.getByTestId('join-status')).toHaveText(
		'The Storyteller is choosing a script.'
	);

	const slots = sheet.getByTestId('script-vote-slots').getByRole('listitem');
	await addChoice(page, { rules: ['+1'] });
	await addChoice(page, { mode: 'Sushi Buffet' });
	await addChoice(page, { script: null, mode: 'Sushi Buffet' });
	// A ballot of one game reads as before.
	await expect(slots).toHaveText([
		/^1\s*First Round · \+1\s*$/,
		/^2\s*Sushi Buffet \(Beta\) · First Round\s*$/,
		/^3\s*Sushi Buffet \(Beta\)\s*$/
	]);
	await slots
		.nth(1)
		.getByRole('button', { name: /^Remove/ })
		.tap();

	// Another game: it picks that game's first script, and its own modes and rules only.
	await sheet.getByTestId('vote-new-choice').tap();
	const werewolf = page.getByRole('dialog', { name: 'Choice 3' });
	await setChoice(page, werewolf, { game: 'Werewolf' });
	await expect(werewolf.getByTestId('vote-choice-label')).toHaveText(/Classic Werewolf/);
	await werewolf.getByRole('button', { name: 'Confirm', exact: true }).tap();
	// The game alone, with no script.
	await addChoice(page, { game: 'Mafia', script: null });
	// Imposter has no script, game mode or special rules: they stay in place, off.
	await sheet.getByTestId('vote-new-choice').tap();
	const imposter = page.getByRole('dialog', { name: 'Choice 5' });
	await setChoice(page, imposter, { game: 'Imposter' });
	await expect(
		imposter.getByRole('checkbox', { name: 'Script', includeHidden: true })
	).toBeDisabled();
	await expect(imposter.getByRole('combobox', { name: 'Game mode' })).toBeDisabled();
	await expect(imposter.getByRole('group', { name: 'Special rules' })).toHaveText(
		/Special rules\s*No special rules/
	);
	await expect(imposter.getByTestId('vote-choice-label')).toHaveText(/Imposter/);
	await imposter.getByRole('button', { name: 'Confirm', exact: true }).tap();
	// The game is named where no script or game mode says it.
	await expect(slots).toHaveText([
		/^1\s*First Round · \+1\s*$/,
		/^2\s*Sushi Buffet \(Beta\)\s*$/,
		/^3\s*Classic Werewolf\s*$/,
		/^4\s*Mafia\s*$/,
		/^5\s*Imposter\s*$/
	]);

	await sheet.getByRole('button', { name: 'Open vote' }).tap();
	const ballot = phone.getByTestId('ballot-screen');
	await expect(ballot.getByRole('heading', { name: 'Vote on the next game' })).toBeVisible();
	await expect(ballot.getByTestId('script-ballot').getByRole('listitem')).toHaveCount(5);
	await ballot.locator('[aria-pressed]').filter({ hasText: 'Imposter' }).tap();
	await ballot.getByRole('button', { name: 'Vote', exact: true }).tap();
	const results = sheet.getByTestId('script-vote-results').getByRole('listitem');
	await expect(results.filter({ hasText: 'Imposter' })).toContainText('Votes: 1');
	await sheet.getByRole('button', { name: 'End vote' }).tap();
	await expect(sheet.getByRole('button', { name: 'New vote' })).toBeVisible({ timeout: 20_000 });
	await results.filter({ hasText: 'Imposter' }).getByRole('button', { name: 'Play' }).tap();
	await expect(ballot).toHaveCount(0);
	// New game opens on Imposter, with only Create in place of the script: Imposter's own screen
	// sets it up (Trevor, 2026-12-18).
	await expect(page).toHaveURL(/\/new-game$/);
	await expect(page.getByTestId('new-game-game')).toHaveText('Imposter');
	await expect(page.getByTestId('script-collection')).toHaveCount(0);
	await expect(page.getByRole('button', { name: 'Create game' })).toBeVisible();
	await phoneContext.close();
});
