/**
 * A recorded line as a WebM file holding Opus voice, which phones and computers play in an
 * audio element (Safari since 15; Ogg Opus there is still unreliable). Written from the
 * Matroska and WebM specifications: an EBML header, then one Segment with Info, one Opus track
 * and the frames in Clusters.
 */
import { OPUS_FRAME, OPUS_INPUT_RATE, type EncodedVoice } from '#lib/core/record/opus.ts';

export const WEBM_TYPE = 'audio/webm';
/** Opus always counts time at 48 kHz, whatever the input rate. */
const OPUS_RATE = 48_000;
const FRAME_MS = (OPUS_FRAME / OPUS_INPUT_RATE) * 1000;
/** A Cluster's frames sit within ±32 s of its own time (a signed 16-bit offset in ms). */
const CLUSTER_MS = 30_000;

type Part = Uint8Array | number[];

/** An EBML variable-size number for an element's data size. */
function size(n: number): number[] {
	for (let bytes = 1; bytes <= 4; bytes++) {
		if (n < 2 ** (7 * bytes) - 1) {
			const out: number[] = [];
			for (let i = bytes - 1; i >= 0; i--) out.push(Math.floor(n / 2 ** (8 * i)) & 0xff);
			out[0] |= 0x80 >> (bytes - 1);
			return out;
		}
	}
	const out = [0x01];
	for (let i = 6; i >= 0; i--) out.push(Math.floor(n / 2 ** (8 * i)) & 0xff);
	return out;
}

function concat(parts: Part[]): Uint8Array {
	const length = parts.reduce((sum, part) => sum + part.length, 0);
	const out = new Uint8Array(length);
	let at = 0;
	for (const part of parts) {
		out.set(part, at);
		at += part.length;
	}
	return out;
}

/** One element: its ID bytes, its size, its data. */
function element(id: number[], ...data: Part[]): Uint8Array {
	const body = concat(data);
	return concat([id, size(body.length), body]);
}

function uint(id: number[], value: number): Uint8Array {
	const bytes: number[] = [];
	do {
		bytes.unshift(value % 256);
		value = Math.floor(value / 256);
	} while (value > 0);
	return element(id, bytes);
}

function float(id: number[], value: number): Uint8Array {
	const bytes = new Uint8Array(8);
	new DataView(bytes.buffer).setFloat64(0, value);
	return element(id, bytes);
}

function text(id: number[], value: string): Uint8Array {
	return element(
		id,
		[...value].map((c) => c.charCodeAt(0))
	);
}

/** Opus's own header (RFC 7845 section 5.1), which WebM carries as the track's CodecPrivate. */
export function opusHead(preSkip: number): Uint8Array {
	const head = new Uint8Array(19);
	head.set([...'OpusHead'].map((c) => c.charCodeAt(0)));
	const view = new DataView(head.buffer);
	view.setUint8(8, 1); // version
	view.setUint8(9, 1); // one channel
	view.setUint16(10, preSkip, true);
	view.setUint32(12, OPUS_INPUT_RATE, true);
	view.setInt16(16, 0, true); // no gain
	view.setUint8(18, 0); // mono or stereo mapping
	return head;
}

/** The WebM file for one line of `samples` 16 kHz samples, encoded as `voice`. */
export function webmOf(voice: EncodedVoice, samples: number): Uint8Array {
	const preSkip = voice.lookahead * (OPUS_RATE / OPUS_INPUT_RATE);
	const header = element(
		[0x1a, 0x45, 0xdf, 0xa3],
		uint([0x42, 0x86], 1),
		uint([0x42, 0xf7], 1),
		uint([0x42, 0xf2], 4),
		uint([0x42, 0xf3], 8),
		text([0x42, 0x82], 'webm'),
		uint([0x42, 0x87], 4),
		uint([0x42, 0x85], 2)
	);
	const info = element(
		[0x15, 0x49, 0xa9, 0x66],
		uint([0x2a, 0xd7, 0xb1], 1_000_000),
		text([0x4d, 0x80], 'recorder'),
		text([0x57, 0x41], 'recorder'),
		float([0x44, 0x89], (samples / OPUS_INPUT_RATE) * 1000)
	);
	const tracks = element(
		[0x16, 0x54, 0xae, 0x6b],
		element(
			[0xae],
			uint([0xd7], 1),
			uint([0x73, 0xc5], 1),
			uint([0x83], 2),
			text([0x86], 'A_OPUS'),
			uint([0x56, 0xaa], Math.round((preSkip / OPUS_RATE) * 1e9)),
			uint([0x56, 0xbb], 80_000_000),
			element([0x63, 0xa2], opusHead(preSkip)),
			element([0xe1], float([0xb5], OPUS_RATE), uint([0x9f], 1))
		)
	);
	const clusters: Uint8Array[] = [];
	const perCluster = CLUSTER_MS / FRAME_MS;
	for (let first = 0; first < voice.packets.length; first += perCluster) {
		const blocks = voice.packets.slice(first, first + perCluster).map((packet, i) => {
			const offset = i * FRAME_MS;
			// Track 1, the frame's time after the Cluster's, a keyframe.
			return element([0xa3], [0x81, (offset >> 8) & 0xff, offset & 0xff, 0x80], packet);
		});
		clusters.push(element([0x1f, 0x43, 0xb6, 0x75], uint([0xe7], first * FRAME_MS), ...blocks));
	}
	return concat([header, element([0x18, 0x53, 0x80, 0x67], info, tracks, ...clusters)]);
}
