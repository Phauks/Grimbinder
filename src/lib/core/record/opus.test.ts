import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { encodeVoice, OPUS_BITRATE, OPUS_FRAME, OPUS_INPUT_RATE } from './opus.ts';
import { opusHead, webmOf } from './webm.ts';

const module = new WebAssembly.Module(readFileSync('node_modules/@evan/opus/wasm/opus.wasm'));

/** Speech-like test sound: a wavering tone, `seconds` long. */
function tone(seconds: number): Int16Array {
	const pcm = new Int16Array(Math.round(seconds * OPUS_INPUT_RATE));
	for (let i = 0; i < pcm.length; i++) {
		const t = i / OPUS_INPUT_RATE;
		pcm[i] = Math.round(8000 * Math.sin(2 * Math.PI * (180 + 40 * Math.sin(3 * t)) * t));
	}
	return pcm;
}

const has = (bytes: Uint8Array, text: string) =>
	Buffer.from(bytes).includes(Buffer.from(text, 'latin1'));

describe('recorded voice is compressed to Opus in WebM', () => {
	it('encodes one packet per 20 ms frame, near the chosen bitrate', async () => {
		const pcm = tone(3.01);
		const voice = await encodeVoice(module, pcm);
		expect(voice.packets).toHaveLength(Math.ceil(pcm.length / OPUS_FRAME));
		expect(voice.lookahead).toBeGreaterThan(0);
		const bytes = voice.packets.reduce((sum, packet) => sum + packet.length, 0);
		// Within half and double the target: the encoder's own rate control decides.
		expect(bytes).toBeGreaterThan((OPUS_BITRATE / 8) * 3 * 0.5);
		expect(bytes).toBeLessThan((OPUS_BITRATE / 8) * 3 * 2);
	});

	it('writes a WebM file a tenth the size of the same line as WAV', async () => {
		const pcm = tone(4);
		const file = webmOf(await encodeVoice(module, pcm), pcm.length);
		expect([...file.slice(0, 4)]).toEqual([0x1a, 0x45, 0xdf, 0xa3]);
		for (const part of ['webm', 'A_OPUS', 'OpusHead']) expect(has(file, part)).toBe(true);
		const wav = 44 + pcm.length * 2;
		expect(file.length).toBeLessThan(wav / 8);
	});

	it('starts a new Cluster every 30 seconds, so frame times fit their 16-bit offsets', async () => {
		const pcm = tone(65);
		const file = webmOf(await encodeVoice(module, pcm), pcm.length);
		const clusters = Buffer.from(file).toString('latin1').split('\x1f\x43\xb6\x75').length - 1;
		expect(clusters).toBe(3);
	});

	it("carries Opus's own header with the encoder's delay at 48 kHz", () => {
		const head = opusHead(312);
		const view = new DataView(head.buffer);
		expect(Buffer.from(head.slice(0, 8)).toString()).toBe('OpusHead');
		expect(view.getUint8(9)).toBe(1);
		expect(view.getUint16(10, true)).toBe(312);
		expect(view.getUint32(12, true)).toBe(OPUS_INPUT_RATE);
	});
});
