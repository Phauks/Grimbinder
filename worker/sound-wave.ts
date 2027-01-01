/**
 * The look of a recording: how loud each part of it is, for a sound pack's picture. Workers can't
 * play audio, so its MP3 is read by minimp3 (CC0), built to WebAssembly by the minimp3-wasm
 * package (Apache-2.0). Other kinds of recording have no wave yet.
 */
import { fromBase64 } from '../src/lib/core/codes/base64.ts';
import { waveOf } from '../src/lib/core/workshop/close-up.ts';
import { WAVE_BARS } from '../src/lib/core/workshop/close-up-kinds.ts';
import decoderWasm from 'minimp3-wasm/dist/decoder.opt.wasm';

/** The most of a long recording that is read. */
const MOST_SECONDS = 120;
/** How much of a short one is read at a time. */
const CHUNK_SECONDS = 2;
/** How much is read of each bar of a long one. */
const HEARD_SECONDS = 0.25;
const MP3 = /^data:audio\/(?:mpeg|mp3);base64,/;

/** What the build exports (`minimp3-wasm.js` wraps the same calls, but fetches its own file). */
interface Decoder {
	memory: WebAssembly.Memory;
	decoder_init(): void;
	decoder_set_mp3_data_size(bytes: number): void;
	decoder_mp3_data_offset(): number;
	/** Goes to a time in seconds; -1 is the end. */
	decoder_seek(seconds: number): void;
	decoder_current_time(): number;
	/** Reads on for this many seconds. */
	decoder_decode(seconds: number): void;
	decoder_pcm_data_offset(): number;
	decoder_pcm_data_size(): number;
	decode_results_sampling_rate(): number;
	decode_results_num_channels(): number;
}

/** The next `seconds` of it, until the next call. */
function decoded(decoder: Decoder, seconds: number): Int16Array {
	decoder.decoder_decode(seconds);
	const count = decoder.decoder_pcm_data_size() / 2;
	return new Int16Array(decoder.memory.buffer, decoder.decoder_pcm_data_offset(), count);
}

/** Every sample of a short recording, straight through: a jump loses the sound right after it. */
function allLevels(decoder: Decoder, seconds: number): number[] {
	decoder.decoder_seek(0);
	let heard = 0;
	// A bar is seldom a whole number of the recording's frames, so each sample finds its own.
	const sums = new Float64Array(WAVE_BARS);
	for (let at = 0, each = 0; at < WAVE_BARS;) {
		const samples = decoded(decoder, CHUNK_SECONDS);
		if (!samples.length) break;
		each ||=
			(decoder.decode_results_sampling_rate() * decoder.decode_results_num_channels() * seconds) /
			WAVE_BARS;
		for (const sample of samples) {
			if (at >= WAVE_BARS) break;
			sums[at] += sample * sample;
			at = Math.floor(++heard / each);
		}
	}
	return [...sums].map(Math.sqrt);
}

/** A moment from the middle of each bar of a long one: all of it takes the server too long. */
function sampledLevels(decoder: Decoder, seconds: number): number[] {
	const bar = seconds / WAVE_BARS;
	return Array.from({ length: WAVE_BARS }, (_, i) => {
		decoder.decoder_seek(i * bar + (bar - HEARD_SECONDS) / 2);
		const samples = decoded(decoder, HEARD_SECONDS);
		let sum = 0;
		for (const sample of samples) sum += sample * sample;
		return samples.length ? Math.sqrt(sum / samples.length) : 0;
	});
}

/** Each bar's loudness, 0 to 100; undefined for a recording that isn't MP3 or can't be read. */
export async function waveOfRecording(audio: string): Promise<number[] | undefined> {
	const type = MP3.exec(audio);
	if (!type) return undefined;
	try {
		const bytes = fromBase64(audio.slice(type[0].length));
		// One of its own, so one recording never leaves anything for the next.
		const instance = await WebAssembly.instantiate(decoderWasm, {});
		const decoder = instance.exports as unknown as Decoder;
		decoder.decoder_init();
		decoder.decoder_set_mp3_data_size(bytes.length);
		const at = decoder.decoder_mp3_data_offset();
		new Uint8Array(decoder.memory.buffer, at, bytes.length).set(bytes);
		decoder.decoder_seek(-1);
		const seconds = Math.min(decoder.decoder_current_time(), MOST_SECONDS);
		if (!(seconds > 0)) return undefined;
		const long = seconds > WAVE_BARS * HEARD_SECONDS;
		const levels = (long ? sampledLevels : allLevels)(decoder, seconds);
		return levels.some(Boolean) ? waveOf(levels) : undefined;
	} catch (error) {
		console.warn('sound wave: not read', String(error));
		return undefined;
	}
}
