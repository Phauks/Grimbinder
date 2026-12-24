import { expect, test, type Page } from '@playwright/test';
import { workshopChecksum } from '../src/lib/core/workshop/workshop.ts';
import { openSoundSettings } from './board-menu.ts';
import { signedIn } from './friends.ts';
import { recording, silence } from './recordings.ts';

// Sound packs (Trevor, 2026-12-18: "Make sounds its own workshop item"; he picked A, a "Use for
// game moments" button): recordings made into a pack in Settings > Sound, and a pack on the
// Workshop heard on its page, then put on the moments its sounds name.

async function momentChoice(page: Page, moment: string) {
	return page.getByRole('dialog').getByRole('combobox', { name: moment, exact: true });
}

test('recordings become a pack whose sounds every moment can play', async ({ page }) => {
	await page.goto('/');
	const settings = await openSoundSettings(page);
	const packs = settings.getByTestId('sound-packs');
	await expect(packs.getByText('No sound packs')).toBeVisible();

	await packs.getByRole('button', { name: 'Add sound pack' }).tap();
	const add = page.getByRole('dialog', { name: 'Add sound pack' });
	await add
		.getByTestId('sound-pack-files')
		.setInputFiles([recording('dusk-bell.wav'), recording('creak.wav')]);
	await expect(add.getByText('2 recordings')).toBeVisible();
	await add.getByRole('textbox', { name: 'Name' }).fill('Harbour');
	await add.getByRole('button', { name: 'Confirm' }).tap();
	await expect(add).toBeHidden();

	await expect(packs.getByText('Harbour')).toBeVisible();
	await expect(packs.getByText('2 sounds')).toBeVisible();
	// Its sounds are offered to every moment, under the pack's name.
	const dusk = await momentChoice(page, 'Dusk');
	await expect(dusk).toContainText('Temple bell');
	await packs.getByRole('button', { name: 'Use Harbour for game moments' }).tap();
	await expect(dusk).toContainText('Harbour · Dusk bell');
	// A moment no sound in the pack names keeps its own.
	await expect(await momentChoice(page, 'Dawn')).not.toContainText('Harbour');

	// Deleting the pack asks first, then takes it away.
	await packs.getByRole('button', { name: 'Delete Harbour' }).tap();
	const confirm = page.getByRole('alertdialog', { name: 'Delete Harbour?' });
	await confirm.getByRole('button', { name: 'Confirm' }).tap();
	await expect(packs.getByText('No sound packs')).toBeVisible();
});

// The pack editor (Trevor, 2026-12-22, "Build both"), with a sound designer's own file names.
test('a pack’s editor shows what is missing, takes recordings, and tries them in a game', async ({
	page
}) => {
	// Counts what plays, as a page can't hear itself.
	await page.addInitScript(() => {
		const start = AudioBufferSourceNode.prototype.start;
		AudioBufferSourceNode.prototype.start = function (...args) {
			document.documentElement.dataset.played = `${Number(document.documentElement.dataset.played ?? 0) + 1}`;
			return start.apply(this, args);
		};
	});
	await page.goto('/');
	const settings = await openSoundSettings(page);
	const packs = settings.getByTestId('sound-packs');
	await packs.getByRole('button', { name: 'Add sound pack' }).tap();
	const add = page.getByRole('dialog', { name: 'Add sound pack' });
	await add
		.getByTestId('sound-pack-files')
		.setInputFiles([recording('Lobby_Death_01.wav'), recording('Lobby_Death_02.wav')]);
	await add.getByRole('textbox', { name: 'Name' }).fill('Midnight');
	await add.getByRole('button', { name: 'Confirm' }).tap();
	await expect(add).toBeHidden();

	const edit = packs.getByRole('button', { name: 'Edit Midnight' });
	const editor = page.getByRole('dialog', { name: 'Midnight', exact: true });
	const row = (slot: string) => editor.locator(`[data-slot="${slot}"]`);
	const files = editor.getByTestId('pack-editor-files');
	await edit.tap();
	await expect(editor.getByTestId('pack-filled')).toHaveText(/^1 of \d+$/);
	await expect(row('playerDies')).toContainText('2 recordings · 0.1 s');
	await expect(row('youWin')).toContainText('None');
	await expect(row('youWin').getByRole('button', { name: 'Play You win' })).toBeDisabled();

	// Add files goes by the names; a row's own takes any file.
	await files.setInputFiles([recording('Player_Victory.wav'), recording('Lobby_TimerStart.wav')]);
	await expect(row('youWin')).toContainText('1 recording · 0.1 s');
	await expect(row('timerStart')).toContainText('1 recording');
	const chooser = page.waitForEvent('filechooser');
	await row('button').getByRole('button', { name: 'Add files for Button' }).tap();
	await (await chooser).setFiles([recording('tick.wav')]);
	await expect(row('button')).toContainText('1 recording');
	await expect(editor.getByTestId('pack-filled')).toHaveText(/^4 of \d+$/);
	// Music has rows of its own, which don't count as events to fill.
	await files.setInputFiles([recording('Music_Theme_1.wav')]);
	await expect(row('music-any')).toContainText('1 recording');
	await expect(editor.getByTestId('pack-filled')).toHaveText(/^4 of \d+$/);
	await row('playerDies')
		.getByRole('button', { name: 'Remove recordings from A player dies' })
		.tap();
	await expect(row('playerDies')).toContainText('None');

	// Cancel keeps the pack as it was; Confirm keeps the edits.
	await editor.getByRole('button', { name: 'Cancel' }).tap();
	await expect(editor).toBeHidden();
	await edit.tap();
	await expect(editor.getByTestId('pack-filled')).toHaveText(/^1 of \d+$/);
	await files.setInputFiles([recording('Lobby_TimerStart.wav')]);
	await expect(row('timerStart')).toContainText('1 recording');
	await editor.getByRole('button', { name: 'Confirm' }).tap();
	await expect(editor).toBeHidden();
	await expect(packs.getByText('3 sounds')).toBeVisible();

	// Demo game: the pack plays there, on this device, though no moment here is set to it.
	await edit.tap();
	await editor.getByRole('button', { name: 'Demo game' }).tap();
	await expect(page).toHaveURL(/\/game\/[\w-]+/);
	await expect(page.getByTestId('seat').first()).toBeVisible();
	await expect(page.locator('html')).not.toHaveAttribute('data-played');
	await page.getByTestId('day-timer').getByRole('button', { name: 'Start' }).first().tap();
	await expect(page.locator('html')).toHaveAttribute('data-played', /\d/);
});

test("a pack on the Workshop is heard on its page, then used for the game's moments", async ({
	browser
}) => {
	const author = await signedIn(browser, 'bellringer');
	const mark = `${Date.now() % 100000}`;
	const audio = `data:audio/wav;base64,${silence().toString('base64')}`;
	const file = {
		kind: 'sound-pack',
		format: 1,
		id: `chimes-${mark}`,
		name: `Chimes ${mark}`,
		sounds: [
			{ id: 'low-bell', name: 'Low bell', audio, moment: 'dusk', licence: 'CC0' },
			{ id: 'gong', name: 'Gong', audio, moment: 'gameEnd' }
		]
	};
	const data = {
		kind: 'sound-pack',
		name: file.name,
		about: 'Bells for the evening.',
		tags: [],
		ai: [],
		notes: 'First version.',
		access: 'everyone',
		needs: [],
		file,
		checksum: await workshopChecksum(file)
	};
	const origin = new URL(author.page.url()).origin;
	const published = await (
		await author.page.request.post('/api/workshop/publish', { data, headers: { Origin: origin } })
	).json();
	expect(published.ok).toBe(true);

	const { page } = await signedIn(browser, 'listener');
	await page.goto(`/workshop/${published.id}`);
	const sounds = page.getByTestId('sound-pack-sounds');
	await expect(sounds.getByText('Low bell')).toBeVisible();
	await expect(sounds.getByText('Gong')).toBeVisible();
	await expect(sounds.getByText('CC0')).toBeVisible();
	// Each sound plays here, before the pack is downloaded.
	await sounds.getByRole('button', { name: 'Play Low bell' }).tap();
	await expect(sounds.getByRole('button', { name: /^(Stop|Play) Low bell$/ })).toBeVisible();

	await page.getByRole('button', { name: 'Use for game moments' }).tap();
	await expect(
		page.getByText('Its sounds will now play at the game moments they’re named after')
	).toBeVisible();

	const settings = await openSoundSettings(page);
	await expect(settings.getByTestId('sound-packs').getByText(file.name)).toBeVisible();
	await expect(await momentChoice(page, 'Dusk')).toContainText(`${file.name} · Low bell`);
	await expect(await momentChoice(page, 'Game end')).toContainText(`${file.name} · Gong`);
});
