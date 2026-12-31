import { describe, expect, it } from 'vitest';
import { WAVE_BARS, type WorkshopCloseUp } from '../src/lib/core/workshop/close-up-kinds.ts';
import { itemPath } from '../src/lib/core/workshop/workshop.ts';
import { waveOfRecording } from './sound-wave.ts';
import { Device, signedIn, testEnv } from './testing/client.ts';
import { published } from './testing/publish.ts';
import { TONE } from './testing/tone.ts';

const closeUp = (id: string, version?: number, device = new Device()) =>
	device.get(itemPath(id, 'close-up', version));

const pack = {
	kind: 'sound-pack',
	format: 1,
	id: 'tones',
	name: 'Tones',
	sounds: [
		{ id: 'swell', name: 'Swell', moment: 'dusk', audio: TONE },
		{ id: 'odd', name: 'Odd', loop: true, audio: 'data:audio/ogg;base64,T2dnUw==' }
	]
};

describe('a recording’s wave', () => {
	it('is as loud as the recording: quiet, then loud', async () => {
		const wave = await waveOfRecording(TONE);

		expect(wave).toHaveLength(WAVE_BARS);
		const half = WAVE_BARS / 2;
		expect(Math.max(...wave!.slice(4, half - 4))).toBeLessThan(20);
		expect(Math.min(...wave!.slice(half + 4, -6))).toBeGreaterThan(80);
	});

	it('is the same shape for a long recording, of which only moments are read', async () => {
		const [type, tone] = TONE.split(',');
		const bytes = atob(tone);
		const quiet = bytes.slice(0, bytes.length / 2);
		const loud = bytes.slice(bytes.length / 2);
		const wave = await waveOfRecording(`${type},${btoa(quiet.repeat(12) + loud.repeat(12))}`);

		expect(wave).toHaveLength(WAVE_BARS);
		const half = WAVE_BARS / 2;
		expect(Math.max(...wave!.slice(2, half - 4))).toBeLessThan(40);
		expect(Math.min(...wave!.slice(half + 4, -4))).toBeGreaterThan(50);
	});

	it('is missing for what isn’t an MP3', async () => {
		expect(await waveOfRecording('data:audio/ogg;base64,T2dnUw==')).toBeUndefined();
		expect(await waveOfRecording('data:audio/mpeg;base64,SUQz')).toBeUndefined();
	});
});

describe('an item’s close-up', () => {
	it('shows a sound pack’s recordings without the recordings', async () => {
		const author = await signedIn('close-up@example.com', 'CloseUp');
		const { id, version } = await published(author, {
			kind: 'sound-pack',
			game: undefined,
			file: pack
		});
		const first = await closeUp(id, version);
		expect(first.headers.get('Cache-Control')).toBe('private, max-age=86400');
		const shown = (await first.json()) as WorkshopCloseUp;
		expect(shown.closeUp).toMatchObject({
			show: 'sounds',
			sounds: [
				{ name: 'Swell', moment: 'dusk', wave: expect.any(Array) },
				{ name: 'Odd', loop: true }
			]
		});
		expect(JSON.stringify(shown)).not.toContain('base64');
		// Kept: the same again, and without a version the newest, asked for more often.
		const again = await closeUp(id);
		expect(again.headers.get('Cache-Control')).toBe('private, max-age=3600');
		expect(await again.json()).toEqual(shown);

		const quiet = { ...pack, sounds: pack.sounds.slice(1) };
		await published(author, {
			kind: 'sound-pack',
			game: undefined,
			id,
			file: quiet,
			update: 'everyone'
		});
		const newer = (await (await closeUp(id)).json()) as WorkshopCloseUp;
		expect(newer.closeUp).toMatchObject({ sounds: [{ name: 'Odd' }] });
	});

	it('reads a sound pack’s file once, and not in the one object everybody waits for', async () => {
		const author = await signedIn('close-up-once@example.com', 'CloseUpOnce');
		const { id, version } = await published(author, {
			kind: 'sound-pack',
			game: undefined,
			file: pack
		});
		const store = testEnv.WORKSHOPS.get(testEnv.WORKSHOPS.idFromName('all'));
		expect(await store.closeUpVersion(id, version)).toEqual({ kind: 'sound-pack', version });

		const shown = await (await closeUp(id, version)).json();

		expect(await store.closeUpVersion(id, version)).toEqual({
			kind: 'sound-pack',
			version,
			kept: shown
		});
	});

	it('is none for a kind with nothing to see in use', async () => {
		const author = await signedIn('close-up-none@example.com', 'CloseUpNone');
		const { id } = await published(author, { kind: 'script' });
		expect(await (await closeUp(id)).json()).toEqual({ closeUp: null });
	});

	it('is only for who may open the item', async () => {
		const author = await signedIn('close-up-kept@example.com', 'CloseUpKept');
		const { id } = await published(author, {
			kind: 'sound-pack',
			game: undefined,
			access: 'people',
			file: pack
		});
		expect((await closeUp(id)).status).toBe(404);
		expect((await closeUp(id, undefined, author)).status).toBe(200);
	});
});
