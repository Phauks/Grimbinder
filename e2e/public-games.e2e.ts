import { expect, test } from '@playwright/test';
import { liveRoom, signedIn } from './friends.ts';
import { openPane } from './players.ts';

// Public games (online play, lobbies step 1; Trevor 2026-12-17): a signed-in Storyteller lists
// their game from the game's Session, and anyone finds it in Public games and on its own page
// (option B), with the seats as the game has them (Trevor: "seats should be able to change
// whenever from within the app"). Joining needs an account.

test('a listed game shows in Public games and on its own page', async ({ browser, page }) => {
	test.slow();
	const host = await signedIn(browser, 'lister');
	const { board, code } = await liveRoom(host.page);
	await host.page.goto(board);
	const session = (await openPane(host.page, 'Session')).getByTestId('pane-session');
	await session.getByRole('button', { name: 'Public listing' }).tap();
	const dialog = host.page.getByRole('dialog', { name: 'Public listing' });
	// Off until listed: nothing to fill in yet.
	await expect(dialog.getByLabel('Name')).toBeDisabled();
	await dialog.getByText('Listed in Public games', { exact: true }).tap();
	const name = `Town ${code}`;
	await dialog.getByLabel('Name').fill(name);
	await dialog.getByRole('button', { name: 'Beginners welcome' }).tap();
	await dialog.getByRole('button', { name: 'Save' }).tap();
	await expect(dialog).toBeHidden();

	// A stranger, not signed in, finds it.
	await page.goto('/public-games');
	const row = page.getByTestId('public-games').getByRole('row').filter({ hasText: name });
	await expect(row).toBeVisible();
	await expect(row).toContainText('0 of 8');
	await row
		.getByRole('link', { name: new RegExp(name) })
		.first()
		.tap();
	await expect(page).toHaveURL(new RegExp(`/public-games/${code}$`));
	await expect(page.getByRole('heading', { level: 1 })).toHaveText(name);
	await expect(page.getByTestId('public-game-code')).toHaveText(
		`${code.slice(0, 3)} ${code.slice(3)}`
	);
	await expect(page.getByText('Beginners welcome')).toBeVisible();
	// Joining asks for an account first.
	await page.getByTestId('public-game-join').tap();
	await expect(page.getByRole('dialog', { name: 'Sign in to play' })).toBeVisible();

	// Taken off the list, its page says so.
	await (
		await openPane(host.page, 'Session')
	)
		.getByTestId('pane-session')
		.getByRole('button', { name: 'Public listing' })
		.tap();
	await dialog.getByText('Listed in Public games', { exact: true }).tap();
	await dialog.getByRole('button', { name: 'Save' }).tap();
	await expect(dialog).toBeHidden();
	await page.goto(`/public-games/${code}`);
	await expect(page.getByText('This game is no longer listed.')).toBeVisible();
});
