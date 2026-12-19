/**
 * Opus voice encoding for recordings, on libopus compiled to WebAssembly (the `@evan/opus`
 * package's opus.wasm, MIT; libopus itself is BSD). The caller hands in the compiled module:
 * the Worker imports it, tests read it from disk. One encoder per line, 16 kHz mono, 20 ms
 * frames, about 24 kbit/s (Trevor, 2026-12-18: "then let's compress").
 */

import { MODEL_RATE } from '#lib/core/transcribe/pcm.ts';

/** Recorded lines are 16 kHz mono, the Transcriber's own rate. */
export const OPUS_INPUT_RATE = MODEL_RATE;
/** Samples in one 20 ms frame at that rate. */
export const OPUS_FRAME = 320;
/** Voice at about this many bits a second: clear speech for about 11 MB an hour. */
export const OPUS_BITRATE = 24_000;

// libopus's own numbers (opus_defines.h).
const APPLICATION_VOIP = 2048;
const SET_BITRATE = 4002;
const GET_LOOKAHEAD = 4027;
/** The largest packet libopus is asked to write for one frame. */
const MAX_PACKET = 4000;

interface OpusExports {
	memory: WebAssembly.Memory;
	malloc(size: number): number;
	free(ptr: number): void;
	opus_encoder_get_size(channels: number): number;
	opus_encoder_init(ptr: number, rate: number, channels: number, application: number): number;
	opus_encoder_ctl_set(ptr: number, request: number, value: number): number;
	opus_encoder_ctl_get(ptr: number, request: number): number;
	opus_encode(ptr: number, pcm: number, frame: number, out: number, max: number): number;
}

/** A line's Opus packets, one per 20 ms frame, and the encoder's lookahead in input samples. */
export interface EncodedVoice {
	packets: Uint8Array[];
	lookahead: number;
}

let instance: Promise<OpusExports> | undefined;

function exportsOf(module: WebAssembly.Module): Promise<OpusExports> {
	instance ??= WebAssembly.instantiate(module, {
		// The module was built with these imports; libopus calls none of them while encoding.
		wasi_snapshot_preview1: {
			fd_seek: () => 0,
			fd_write: () => 0,
			fd_close: () => 0,
			proc_exit: () => undefined
		},
		env: { emscripten_notify_memory_growth: () => undefined }
	}).then((made) => made.exports as unknown as OpusExports);
	return instance;
}

/** Encodes 16 kHz mono samples; the last frame is padded with silence. */
export async function encodeVoice(
	module: WebAssembly.Module,
	pcm: Int16Array
): Promise<EncodedVoice> {
	const opus = await exportsOf(module);
	const encoder = opus.malloc(opus.opus_encoder_get_size(1));
	const input = opus.malloc(OPUS_FRAME * 2);
	const output = opus.malloc(MAX_PACKET);
	try {
		check(opus.opus_encoder_init(encoder, OPUS_INPUT_RATE, 1, APPLICATION_VOIP));
		check(opus.opus_encoder_ctl_set(encoder, SET_BITRATE, OPUS_BITRATE));
		const lookahead = opus.opus_encoder_ctl_get(encoder, GET_LOOKAHEAD);
		const packets: Uint8Array[] = [];
		for (let start = 0; start < pcm.length; start += OPUS_FRAME) {
			const frame = new Int16Array(OPUS_FRAME);
			frame.set(pcm.subarray(start, start + OPUS_FRAME));
			// Memory can grow while encoding, so views are made fresh each frame.
			new Int16Array(opus.memory.buffer, input, OPUS_FRAME).set(frame);
			const size = check(opus.opus_encode(encoder, input, OPUS_FRAME, output, MAX_PACKET));
			packets.push(new Uint8Array(opus.memory.buffer, output, size).slice());
		}
		return { packets, lookahead };
	} finally {
		opus.free(output);
		opus.free(input);
		opus.free(encoder);
	}
}

function check(code: number): number {
	if (code < 0) throw new Error(`opus error ${code}`);
	return code;
}
