import { addBackgrounds } from './backgrounds.ts';
import { expect, test, type Page } from '@playwright/test';
import { pickScript, toBoard } from './new-game.ts';
import { firstNight } from './first-night.ts';
import { closePane } from './players.ts';
import { openTab } from './tabs.ts';
import { openBoardTheme } from './theme.ts';

// These tests are about animations, so the device starts with Reduce motion off.
// Drawn at one dot a pixel: a test machine draws them on its processor.
test.use({ reducedMotion: 'no-preference', deviceScaleFactor: 1 });

/**
 * Moving backgrounds (M43, Trevor 2026-11-03: "let's implement this"), from the Library since the
 * app has none of its own (Trevor, 2026-12-25): chosen among the background tiles in the game's
 * Theme (Trevor, 2026-11-18: changes show on the real board), customised in their own dialog with
 * a preview, held still while animations are off (Trevor, 2026-11-16).
 */

// A new game, then the Theme: longer than a test's usual 30 seconds.
test.describe.configure({ timeout: 90_000 });

async function startGame(page: Page) {
	await addBackgrounds(page);
	await page.goto('/new-game');
	await pickScript(page, 'First Round');
	await page.getByRole('button', { name: 'Create game' }).tap();
	await toBoard(page);
}

test('a moving background is picked, customised and shown on the board', async ({ page }) => {
	await startGame(page);
	const dialog = await openBoardTheme(page, 'Background');
	const preview = page.getByTestId('board-background');
	const customise = dialog.getByRole('button', { name: /^Customise/ });
	const thirty = dialog.getByRole('checkbox', {
		name: 'Animated background at 30 frames a second'
	});
	// The game's own wallpaper can be customised too; None can't.
	await expect(customise).toHaveAccessibleName('Customise Saloon wallpaper');
	await dialog.getByRole('button', { name: 'None', exact: true }).first().tap();
	// Held in place until a moving background is chosen, so nothing moves when one is.
	await expect(customise).toBeDisabled();
	await expect(thirty).toBeDisabled();

	// A still one can be customised, and has no frame rate to choose.
	await dialog.getByRole('button', { name: 'Green cloth' }).tap();
	await expect(preview).toHaveAttribute('data-layers', '1');
	await expect(customise).toHaveAccessibleName('Customise Green cloth');
	await expect(thirty).toBeDisabled();

	await dialog.getByRole('button', { name: 'Night snow' }).tap();
	await expect(preview).toHaveAttribute('data-layers', '2');
	await expect(customise).toHaveAccessibleName('Customise Night snow');
	await expect(thirty).toBeEnabled();

	await customise.tap();
	const editor = page.getByRole('dialog', { name: 'Customise Night snow' });
	const shown = editor.getByTestId('background-preview').getByTestId('preview-background');
	await expect(shown).toHaveAttribute('data-layers', '2');
	const count = editor.getByRole('slider', { name: 'How many', exact: true });
	await count.fill('500');
	await editor.getByRole('button', { name: 'Confirm' }).tap();
	await expect(editor).toBeHidden();

	// Kept: opening it again shows the change.
	await customise.tap();
	await expect(count).toHaveValue('500');
	await editor.getByRole('button', { name: 'Cancel' }).tap();
	await expect(editor).toBeHidden();

	// The Storyteller's own Player view has it too, with no room to load it from.
	await closePane(page);
	await page.getByRole('button', { name: 'Script', exact: true }).tap();
	const script = page.getByRole('dialog', { name: 'First Round' });
	await openTab(script, 'Grim');
	await expect(script.getByTestId('player-grim').getByTestId('preview-background')).toHaveAttribute(
		'data-layers',
		'2'
	);
});

test("a Last Orders board has the game's own wallpaper, blue at night, until another is chosen", async ({
	page
}) => {
	// Trevor, 2026-12-31, picked "Last Orders' own, changes at night".
	await firstNight(page);
	await closePane(page);
	const wall = page.getByTestId('board-background');
	// The day's wall fades out behind the night's.
	await expect(wall).toHaveCount(1);
	await expect(wall).toHaveAttribute('data-layers', '4');
	await expect(wall).toHaveCSS('background-image', /rgb\(48, 80, 138\)/);
	// Nothing in it moves, so it is drawn once and then costs nothing.
	await expect(wall).toHaveAttribute('data-still', '');
	await page.goto('/new-game');
	await pickScript(page, 'First Round');
	await page.getByRole('button', { name: 'Create game' }).tap();
	await toBoard(page);
	await expect(wall).toHaveCSS('background-image', /rgb\(110, 40, 48\)/);
	const dialog = await openBoardTheme(page, 'Background');
	const tiles = dialog.getByRole('group', { name: 'Background', exact: true });
	await expect(tiles.getByTestId('background-game-own')).toHaveAttribute('aria-pressed', 'true');
	await tiles.getByRole('button', { name: 'None', exact: true }).tap();
	await expect(wall).toHaveCount(0);
});

test('in a light theme, the script name on the board turns light over a background', async ({
	page
}) => {
	await page.goto('/');
	await page.evaluate(() =>
		localStorage.setItem('grim-games:preferences:v1', JSON.stringify({ themeId: 'daylight' }))
	);
	await page.goto('/new-game');
	await pickScript(page, 'First Round');
	await page.getByRole('button', { name: 'Create game' }).tap();
	await toBoard(page);
	await expect(page.locator('html')).toHaveAttribute('data-theme', 'daylight');
	const name = page.locator('.board').getByTestId('board-name').locator('.text');
	const logo = page.getByTestId('game-logo').locator('svg').first();
	// Daylight's light gold over a picture, and its dark brown on its own pale board.
	await expect(name).toHaveCSS('color', 'rgb(231, 200, 115)');
	// The logo is on the top bar's leather, in its gold whatever the board has (2027-01-01).
	await expect(logo).toHaveCSS('color', 'rgb(242, 217, 160)');
	const dialog = await openBoardTheme(page, 'Background');
	const tiles = dialog.getByRole('group', { name: 'Background', exact: true });
	await tiles.getByRole('button', { name: 'None', exact: true }).tap();
	await expect(name).toHaveCSS('color', 'rgb(106, 61, 16)');
	await expect(logo).toHaveCSS('color', 'rgb(242, 217, 160)');
});

test('more backgrounds come from the Workshop', async ({ page }) => {
	// The app has none built in (Trevor, 2026-12-25: "Workshop only, like the laurels").
	await page.goto('/new-game');
	await pickScript(page, 'First Round');
	await page.getByRole('button', { name: 'Create game' }).tap();
	await toBoard(page);
	const dialog = await openBoardTheme(page, 'Background');
	const tiles = dialog.getByRole('group', { name: 'Background', exact: true });
	await expect(tiles.locator('.preset')).toHaveCount(2);
	await dialog.getByRole('button', { name: 'Find backgrounds in the Workshop' }).tap();
	await page
		.getByRole('alertdialog', { name: 'Leave the game?' })
		.or(page.getByRole('dialog', { name: 'Leave the game?' }))
		.getByRole('button', { name: 'Confirm' })
		.tap();
	await expect(page).toHaveURL(/\/workshop\/search#kind=background/);
});

test('a moving background holds still while animations are off', async ({ page }) => {
	// Off by the device's Reduce motion (Match device), then by the app's own Animations
	// setting (Trevor, 2026-11-16: one switch for every role).
	await page.emulateMedia({ reducedMotion: 'reduce' });
	await startGame(page);
	let dialog = await openBoardTheme(page, 'Background');
	const preview = page.getByTestId('board-background');
	const thirty = dialog.getByRole('checkbox', {
		name: 'Animated background at 30 frames a second'
	});
	await dialog.getByRole('button', { name: 'Night snow' }).tap();
	await expect(preview).toHaveAttribute('data-still', '');
	await expect(thirty).toBeDisabled();

	// Animations On moves it whatever the device says. It is beside the colours in Theme, as in
	// Settings > Theme.
	const colours = await openBoardTheme(page, 'Colours');
	await colours.getByRole('combobox', { name: 'Animations' }).tap();
	await page.getByRole('option', { name: 'On', exact: true }).tap();
	dialog = await openBoardTheme(page, 'Background');
	await expect(thirty).toBeEnabled();
	await expect(dialog.getByText('Hold animated backgrounds still', { exact: true })).toHaveCount(0);
	// A phone's pane is a sheet over the board, which pauses it while open.
	await closePane(page);
	await expect(preview).not.toHaveAttribute('data-still', '');
});
