import { expect, test, type Page } from '@playwright/test';
import { addGameFiles } from './game-files.ts';
import { encodeSharedScript } from '../src/lib/features/scripts/share.ts';

/**
 * Games are Workshop items (Trevor, 2026-12-23: "Werewolf and Mafia should not be built into the
 * app. All should be workshop items"): New game leads to them, and a script made while the app
 * brought its game says which one it needs, then plays the Workshop's.
 */
test('New game leads to the Workshop’s games', async ({ page }) => {
	await page.goto('/new-game');
	const games = page.getByTestId('new-game-games');
	await expect(games.getByText('Last Orders', { exact: true })).toBeVisible();
	await expect(games.getByText('Werewolf', { exact: true })).toHaveCount(0);
	await expect(games.getByText('Mafia', { exact: true })).toHaveCount(0);
	await page.getByRole('button', { name: 'Find in Workshop' }).tap();
	await expect(page).toHaveURL(/\/workshop\/search#kind=game$/);
	await expect(page.getByRole('combobox', { name: 'Kind' })).toHaveText('Games');
});

const wolf = { id: 'fang', name: 'Fang', team: 'werewolf', ability: 'Each night, bite a player.' };
const farmer = { id: 'homesteader', name: 'Homesteader', team: 'villager', ability: 'You farm.' };
/** A script as the app wrote one while it brought Werewolf, naming the game by its old id. */
async function openOldScript(page: Page) {
	const script = [{ id: '_meta', name: 'Old hunt', ruleset: 'werewolf' }, wolf, farmer];
	await page.goto(`/play#s=${await encodeSharedScript(script)}`);
}

test('a script from when the app brought Werewolf says that it needs the game', async ({
	page
}) => {
	await openOldScript(page);
	await expect(page.getByText(/Add Werewolf to your Library from the Workshop/)).toBeVisible();
	await expect(page.getByRole('heading', { name: 'Old hunt' })).toHaveCount(0);
});

test('that script plays Werewolf once the Library has it', async ({ page }) => {
	await addGameFiles(page, 'werewolf');
	await openOldScript(page);
	await expect(page.getByRole('heading', { name: 'Old hunt', level: 1 })).toBeVisible();
	await expect(page.getByText('Werewolves', { exact: true }).first()).toBeVisible();
});
