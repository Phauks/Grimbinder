import { describe, expect, it } from 'vitest';
import { base64, decodePacket, toModelRate, wavFile } from './pcm.ts';

function varint(n: number): number[] {
	const out: number[] = [];
	do {
		let byte = n & 0x7f;
		n = Math.floor(n / 128);
		if (n) byte |= 0x80;
		out.push(byte);
	} while (n);
	return out;
}

/** A Packet as the SFU's WebSocket adapter writes it (fields 1, 2 and 5). */
function packet(sequenceNumber: number, timestamp: number, payload: Uint8Array): Uint8Array {
	return new Uint8Array([
		0x08,
		...varint(sequenceNumber),
		0x10,
		...varint(timestamp),
		0x2a,
		...varint(payload.length),
		...payload
	]);
}

describe('adapter packets', () => {
	it('reads the sequence number, timestamp and payload', () => {
		const payload = new Uint8Array([1, 2, 3, 4]);
		const read = decodePacket(packet(300, 4_000_000_000, payload));
		expect(read?.sequenceNumber).toBe(300);
		expect(read?.timestamp).toBe(4_000_000_000);
		expect([...(read?.payload ?? [])]).toEqual([1, 2, 3, 4]);
	});

	it('refuses a payload longer than the bytes', () => {
		expect(decodePacket(new Uint8Array([0x2a, 10, 1, 2]))).toBeNull();
	});
});

describe('audio for models', () => {
	it('turns 48 kHz stereo into 16 kHz mono by averaging', () => {
		const frames = new Int16Array([100, 300, 100, 300, 100, 300, -50, -50, -50, -50, -50, -50]);
		const mono = toModelRate(new Uint8Array(frames.buffer));
		expect([...mono]).toEqual([200, -50]);
	});

	it('writes a 16-bit mono WAV header', () => {
		const wav = wavFile(new Int16Array([1, -1]), 16_000);
		const view = new DataView(wav.buffer);
		expect(String.fromCharCode(...wav.subarray(0, 4))).toBe('RIFF');
		expect(view.getUint32(24, true)).toBe(16_000);
		expect(view.getUint16(22, true)).toBe(1);
		expect(view.getUint32(40, true)).toBe(4);
		expect(view.getInt16(46, true)).toBe(-1);
	});

	it('base64-encodes long clips without overflowing', () => {
		const long = new Uint8Array(200_000).fill(65);
		expect(base64(long).slice(0, 4)).toBe('QUFB');
		expect(base64(new Uint8Array([104, 105]))).toBe('aGk=');
	});
});
