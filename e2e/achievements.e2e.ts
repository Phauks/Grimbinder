import { expect, test, type Page } from '@playwright/test';
import { startGame } from './night-two.ts';
import { paneButton } from './players.ts';
import { openSettingsDialog } from './shell.ts';

// Trevor (2026-12-18): "move achievements into their own workshop item class", and
// "achievements from the workshop don't unlock anything, they just give you the achievement and
// let you display that achievement on your profile if you wanted to".

const SET = {
	kind: 'achievements',
	format: 1,
	id: 'storyteller-firsts',
	name: 'Storyteller firsts',
	author: 'Wildheart',
	game: 'botc',
	achievements: [
		{
			id: 'first',
			name: 'First night',
			check: { kind: 'gamesPlayed', count: 1, as: 'storyteller' }
		},
		{ id: 'third', name: 'Regular', check: { kind: 'gamesPlayed', count: 3, as: 'storyteller' } },
		{ id: 'imp', name: 'Imp', character: 'imp', check: { kind: 'playedAs', character: 'imp' } }
	]
};

const pane = (page: Page, name: string) =>
	page.getByRole('dialog', { name }).or(page.getByRole('region', { name }));

async function openProfile(page: Page) {
	const settings = await openSettingsDialog(page);
	await settings.getByRole('button', { name: 'Profile', exact: true }).tap();
	const profile = page.getByRole('dialog', { name: 'Profile', exact: true });
	await expect(profile).toBeVisible();
	return profile;
}

test('an achievements set added to the Library is earned from games and shown on the profile', async ({
	page
}) => {
	await page.goto('/library');
	await page.getByLabel('Script file').setInputFiles({
		name: 'firsts.json',
		mimeType: 'application/json',
		buffer: Buffer.from(JSON.stringify(SET))
	});
	// Its pane lists each achievement with how it is earned, in the app's own words.
	const set = pane(page, 'Storyteller firsts');
	await expect(set.getByTestId('library-achievements')).toBeVisible();
	const listed = set.getByTestId('achievement');
	await expect(listed).toHaveCount(3);
	await expect(listed.nth(0)).toContainText('Run 1 game as the Storyteller');
	await expect(listed.nth(2)).toContainText('Play a game as the Imp');

	// Nothing is earned before a game ends.
	await startGame(page);
	let profile = await openProfile(page);
	const section = profile.getByTestId('profile-achievements');
	await expect(section).toContainText('Storyteller firsts');
	await expect(section.locator('[data-testid="achievement"][data-earned]')).toHaveCount(0);
	await page.keyboard.press('Escape');
	await expect(profile).toBeHidden();

	await paneButton(page, 'Session', 'End game');
	const end = page.getByRole('alertdialog', { name: 'End game?' });
	await end.getByRole('combobox', { name: 'Winner' }).tap();
	await page.getByRole('option', { name: 'Evil', exact: true }).tap();
	await end.getByRole('button', { name: 'Confirm', exact: true }).tap();
	await expect(page.getByTestId('game-over')).toBeVisible();

	// One game run: the first is earned, the next part way, the Imp still locked.
	profile = await openProfile(page);
	const rows = profile.getByTestId('profile-achievements').getByTestId('achievement');
	await expect(rows.nth(0)).toHaveAttribute('data-earned', '');
	await expect(rows.nth(0)).toContainText(/Earned/);
	await expect(rows.nth(1)).not.toHaveAttribute('data-earned');
	await expect(rows.nth(1)).toContainText(/1\s*of\s*3|1\s*\/\s*3/);
	await expect(rows.nth(2).getByTitle('Not earned yet')).toBeVisible();

	// The eye shows an earned one on this player's profile, and hides it again.
	const show = rows.nth(0).getByRole('button', { name: 'Show on your profile' });
	await show.tap();
	const shown = rows.nth(0).getByRole('button', { name: 'Shown on your profile' });
	await expect(shown).toHaveAttribute('aria-pressed', 'true');
	await shown.tap();
	await expect(show).toHaveAttribute('aria-pressed', 'false');
});
