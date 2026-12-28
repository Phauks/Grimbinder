import { expect, type Locator, type Page } from '@playwright/test';

/** Silence as a WAV file, a tenth of a second or as long as asked: what it is doesn't matter. */
export function silence(seconds = 0.1): Buffer {
	const rate = 8000;
	const samples = Math.round(rate * seconds);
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

/** That silence as a picked file, for a sound pack made from recordings. */
export const recording = (name: string, seconds?: number) => ({
	name,
	mimeType: 'audio/wav',
	buffer: silence(seconds)
});

/** Notes on the page the size of each recording it unpacks to play, on `<html data-decoded>`. */
export async function noteRecordings(page: Page): Promise<void> {
	await page.evaluate(() => {
		const decode = BaseAudioContext.prototype.decodeAudioData;
		BaseAudioContext.prototype.decodeAudioData = function (...args) {
			const noted = document.documentElement.dataset;
			noted.decoded = `${noted.decoded ?? ''} ${args[0].byteLength} `;
			return decode.apply(this, args);
		};
	});
}

/** That a page unpacked this recording to play, as `noteRecordings` notes it. */
export const played = (file: { buffer: Buffer }) => new RegExp(` ${file.buffer.length} `);

/**
 * Notes on the page which of the app's made sounds it plays, on `<html data-made>`: each is
 * known by a note no other has.
 */
export async function noteMadeSounds(page: Page): Promise<void> {
	await page.evaluate(() => {
		const notes: Record<number, string> = {
			880: 'bell',
			1047: 'chime',
			220: 'buzzer',
			165: 'clocktower'
		};
		const start = OscillatorNode.prototype.start;
		OscillatorNode.prototype.start = function (when?: number) {
			const name = notes[Math.round(this.frequency.value)];
			const noted = document.documentElement.dataset;
			if (name && !noted.made?.includes(name)) noted.made = `${noted.made ?? ''} ${name}`;
			start.call(this, when);
		};
	});
}

/** In Settings > Sound, already open, adds a sound pack made from these recordings. */
export async function addSoundPack(
	page: Page,
	settings: Locator,
	name: string,
	files: ReturnType<typeof recording>[]
): Promise<void> {
	await settings.getByTestId('sound-packs').getByRole('button', { name: 'Add sound pack' }).tap();
	const add = page.getByRole('dialog', { name: 'Add sound pack' });
	await add.getByTestId('sound-pack-files').setInputFiles(files);
	await add.getByRole('textbox', { name: 'Name' }).fill(name);
	await add.getByRole('button', { name: 'Confirm' }).tap();
	await expect(add).toBeHidden();
}

/** A player says yes to loading the Storyteller's own sound pack. */
export async function trustPack(phone: Page): Promise<void> {
	const ask = phone.getByRole('dialog', { name: 'This game uses' });
	await ask.getByText('I trust these files from the Storyteller').tap();
	await ask.getByRole('button', { name: 'Add for this Session' }).tap();
	await expect(ask).toBeHidden();
}
