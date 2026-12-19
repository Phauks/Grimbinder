import { expect, test, type Page } from '@playwright/test';
import { workshopChecksum } from '../src/lib/core/workshop/workshop.ts';
import { openSoundSettings } from './board-menu.ts';
import { signedIn } from './friends.ts';

// Sound packs (Trevor, 2026-12-18: "Make sounds its own workshop item"; he picked A, a "Use for
// game moments" button): recordings made into a pack in Settings > Sound, and a pack on the
// Workshop heard on its page, then put on the moments its sounds name.

/** A tenth of a second of silence as a WAV file: what the sound is doesn't matter here. */
function silence(): Buffer {
	const rate = 8000;
	const samples = rate / 10;
	const wav = Buffer.alloc(44 + samples);
	wav.write('RIFF', 0);
	wav.writeUInt32LE(36 + samples, 4);
	wav.write('WAVE', 8);
	wav.write('fmt ', 12);
	wav.writeUInt32LE(16, 16);
	wav.writeUInt16LE(1, 20); // PCM
	wav.writeUInt16LE(1, 22); // mono
	wav.writeUInt32LE(rate, 24);
	wav.writeUInt32LE(rate, 28);
	wav.writeUInt16LE(1, 32);
	wav.writeUInt16LE(8, 34);
	wav.write('data', 36);
	wav.writeUInt32LE(samples, 40);
	wav.fill(128, 44);
	return wav;
}
const recording = (name: string) => ({ name, mimeType: 'audio/wav', buffer: silence() });

async function momentChoice(page: Page, moment: string) {
	return page.getByRole('dialog').getByRole('combobox', { name: moment, exact: true });
}

test('recordings become a pack whose sounds every moment can play', async ({ page }) => {
	await page.goto('/');
	const settings = await openSoundSettings(page);
	const packs = settings.getByTestId('sound-packs');
	await expect(packs.getByText('None')).toBeVisible();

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
	await expect(packs.getByText('None')).toBeVisible();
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
		notes: 'First version.',
		listed: true,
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
	await expect(page.getByText('Its sounds now play at the game moments they name')).toBeVisible();

	const settings = await openSoundSettings(page);
	await expect(settings.getByTestId('sound-packs').getByText(file.name)).toBeVisible();
	await expect(await momentChoice(page, 'Dusk')).toContainText(`${file.name} · Low bell`);
	await expect(await momentChoice(page, 'Game end')).toContainText(`${file.name} · Gong`);
});
