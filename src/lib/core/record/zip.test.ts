import { describe, expect, it } from 'vitest';
import { crc32, zipStored } from './zip.ts';

const text = (s: string) => new TextEncoder().encode(s);

/** Reads a stored zip back by its central directory, as a zip reader does. */
function unzip(bytes: Uint8Array): { name: string; data: string; crcOk: boolean }[] {
	const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
	const end = bytes.length - 22;
	expect(view.getUint32(end, true)).toBe(0x0605_4b50);
	const count = view.getUint16(end + 10, true);
	let at = view.getUint32(end + 16, true);
	const files = [];
	for (let i = 0; i < count; i++) {
		expect(view.getUint32(at, true)).toBe(0x0201_4b50);
		const crc = view.getUint32(at + 16, true);
		const size = view.getUint32(at + 24, true);
		const nameLength = view.getUint16(at + 28, true);
		const local = view.getUint32(at + 42, true);
		const name = new TextDecoder().decode(bytes.subarray(at + 46, at + 46 + nameLength));
		expect(view.getUint32(local, true)).toBe(0x0403_4b50);
		const start = local + 30 + view.getUint16(local + 26, true);
		const data = bytes.subarray(start, start + size);
		files.push({ name, data: new TextDecoder().decode(data), crcOk: crc32(data) === crc });
		at += 46 + nameLength;
	}
	return files;
}

describe('a zip of a recording', () => {
	it('keeps the CRC-32 a zip reader checks', () => {
		expect(crc32(text('hello'))).toBe(0x3610_a686);
		expect(crc32(new Uint8Array())).toBe(0);
	});

	it('is read back whole by its directory', () => {
		const at = new Date(2026, 11, 23, 9, 30, 12);
		const parts = zipStored([
			{ name: 'voices/Ada 0-05.webm', data: text('first'), modified: at },
			{ name: 'timeline.json', data: text('{"a":1}'), modified: at }
		]);
		const bytes = new Uint8Array(parts.reduce((n, p) => n + p.length, 0));
		let offset = 0;
		for (const part of parts) {
			bytes.set(part, offset);
			offset += part.length;
		}
		expect(unzip(bytes)).toEqual([
			{ name: 'voices/Ada 0-05.webm', data: 'first', crcOk: true },
			{ name: 'timeline.json', data: '{"a":1}', crcOk: true }
		]);
	});
});
