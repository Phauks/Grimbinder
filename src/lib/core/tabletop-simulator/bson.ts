/**
 * Reads the file Steam keeps of a Tabletop Simulator game: the same fields as its save file, in
 * BSON (https://bsonspec.org/spec.html) instead of JSON. Only the kinds of value such a file can
 * hold are kept; the rest read as nothing. The file is anyone's, so every length in it is checked.
 */
import type { Json } from './save-json.ts';

/** The bytes aren't such a file: cut short, damaged, or from before Steam's games were BSON. */
export class BsonError extends Error {}

/** Bags inside bags; the deepest game read while building this is 29. */
const MAX_DEPTH = 400;

export function readBson(bytes: Uint8Array): Json {
	const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
	const words = new TextDecoder();
	let at = 0;

	/** Where the next `length` bytes start, having stepped past them. */
	function take(length: number): number {
		const start = at;
		if (length < 0 || start + length > bytes.length) throw new BsonError('Cut short');
		at += length;
		return start;
	}
	const int = () => view.getInt32(take(4), true);
	function name(): string {
		const end = bytes.indexOf(0, at);
		if (end < 0) throw new BsonError('Cut short');
		const start = take(end - at + 1);
		return words.decode(bytes.subarray(start, end));
	}
	function string(): string {
		const length = int();
		if (length < 1) throw new BsonError('A text with no end');
		const start = take(length);
		return words.decode(bytes.subarray(start, start + length - 1));
	}

	function value(kind: number, depth: number): unknown {
		switch (kind) {
			case 0x01: {
				const number = view.getFloat64(take(8), true);
				return Number.isFinite(number) ? number : null;
			}
			case 0x02:
				return string();
			case 0x03:
				return fields(depth + 1);
			case 0x04:
				return Object.values(fields(depth + 1));
			case 0x05:
				take(int() + 1);
				return null;
			case 0x07:
				take(12);
				return null;
			case 0x08:
				return bytes[take(1)] === 1;
			case 0x0a:
				return null;
			case 0x10:
				return int();
			case 0x09:
			case 0x11:
			case 0x12:
				return Number(view.getBigInt64(take(8), true));
			default:
				throw new BsonError(`An unknown kind of value, ${kind}`);
		}
	}

	function fields(depth: number): Json {
		if (depth > MAX_DEPTH) throw new BsonError('Too deep');
		const start = at;
		const end = start + int();
		if (end > bytes.length) throw new BsonError('Cut short');
		const read: [string, unknown][] = [];
		for (let kind = bytes[take(1)]; kind !== 0; kind = bytes[take(1)]) {
			const key = name();
			read.push([key, value(kind, depth)]);
		}
		if (at !== end) throw new BsonError('A length that is wrong');
		// Not assigned one by one: a field named `__proto__` would change the object itself.
		return Object.fromEntries(read);
	}

	return fields(0);
}
