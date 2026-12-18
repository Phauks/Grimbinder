/**
 * Audio plumbing for transcription: the Realtime SFU's WebSocket adapter sends each audio frame
 * as a protobuf `Packet { uint32 sequenceNumber = 1; uint32 timestamp = 2; bytes payload = 5; }`
 * whose payload is 48 kHz stereo signed 16-bit little-endian PCM, left and right interleaved
 * (developers.cloudflare.com/realtime/sfu/media-transport-adapters/websocket-adapter/). Models
 * want 16 kHz mono, and Workers AI Whisper takes a whole audio file, so clips become WAV.
 */

const ADAPTER_RATE = 48_000;
export const MODEL_RATE = 16_000;
/** Stereo frames per model sample: 3. A 20 ms adapter frame (960 frames) divides evenly. */
const STEP = ADAPTER_RATE / MODEL_RATE;

/** One adapter frame. */
export interface Packet {
	sequenceNumber: number;
	timestamp: number;
	payload: Uint8Array;
}

function varint(bytes: Uint8Array, at: number): { value: number; next: number } | null {
	let value = 0;
	let shift = 0;
	for (let i = at; i < bytes.length && i < at + 10; i++) {
		const byte = bytes[i];
		value += (byte & 0x7f) * 2 ** shift;
		shift += 7;
		if (!(byte & 0x80)) return { value, next: i + 1 };
	}
	return null;
}

/** Reads an adapter frame; `null` when it isn't one. Unknown fields are skipped. */
export function decodePacket(bytes: Uint8Array): Packet | null {
	const packet: Packet = { sequenceNumber: 0, timestamp: 0, payload: new Uint8Array(0) };
	let at = 0;
	while (at < bytes.length) {
		const key = varint(bytes, at);
		if (!key) return null;
		at = key.next;
		const field = Math.floor(key.value / 8);
		const wire = key.value % 8;
		if (wire === 0) {
			const v = varint(bytes, at);
			if (!v) return null;
			at = v.next;
			if (field === 1) packet.sequenceNumber = v.value;
			if (field === 2) packet.timestamp = v.value;
		} else if (wire === 2) {
			const length = varint(bytes, at);
			if (!length || length.next + length.value > bytes.length) return null;
			if (field === 5) packet.payload = bytes.subarray(length.next, length.next + length.value);
			at = length.next + length.value;
		} else if (wire === 5) {
			at += 4;
		} else if (wire === 1) {
			at += 8;
		} else {
			return null;
		}
	}
	return at === bytes.length ? packet : null;
}

/**
 * 48 kHz stereo to 16 kHz mono: each output sample is the mean of three stereo frames, which
 * is also a plain low-pass before dropping two in three. Good enough for speech.
 */
export function toModelRate(payload: Uint8Array): Int16Array {
	const view = new DataView(payload.buffer, payload.byteOffset, payload.byteLength);
	const frames = Math.floor(payload.byteLength / 4);
	const out = new Int16Array(Math.floor(frames / STEP));
	for (let i = 0; i < out.length; i++) {
		let sum = 0;
		for (let f = i * STEP; f < (i + 1) * STEP; f++) {
			sum += view.getInt16(f * 4, true) + view.getInt16(f * 4 + 2, true);
		}
		out[i] = Math.round(sum / (STEP * 2));
	}
	return out;
}

/** A 16-bit mono WAV file of `pcm` at `rate`. */
export function wavFile(pcm: Int16Array, rate = MODEL_RATE): Uint8Array {
	const bytes = new Uint8Array(44 + pcm.length * 2);
	const view = new DataView(bytes.buffer);
	const text = (at: number, s: string) => {
		for (let i = 0; i < s.length; i++) bytes[at + i] = s.charCodeAt(i);
	};
	text(0, 'RIFF');
	view.setUint32(4, 36 + pcm.length * 2, true);
	text(8, 'WAVE');
	text(12, 'fmt ');
	view.setUint32(16, 16, true);
	view.setUint16(20, 1, true); // PCM
	view.setUint16(22, 1, true); // mono
	view.setUint32(24, rate, true);
	view.setUint32(28, rate * 2, true);
	view.setUint16(32, 2, true);
	view.setUint16(34, 16, true);
	text(36, 'data');
	view.setUint32(40, pcm.length * 2, true);
	for (let i = 0; i < pcm.length; i++) view.setInt16(44 + i * 2, pcm[i], true);
	return bytes;
}

/** Base64 of `bytes`, in pieces so a long clip doesn't overflow the call stack. */
export function base64(bytes: Uint8Array): string {
	let binary = '';
	for (let i = 0; i < bytes.length; i += 0x8000) {
		binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
	}
	return btoa(binary);
}
