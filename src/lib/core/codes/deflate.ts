/**
 * JSON made small enough to put in a link, a code or an account document: deflated, then in
 * base64url. Unpacking stops at `maxBytes`, so a small payload can't grow without end.
 */
import { fromBase64Url, toBase64Url } from './base64url.ts';

/** Thrown when the result would be larger than the caller allows. */
export class TooLargeError extends Error {
	override name = 'TooLargeError';
}

async function pipe(
	bytes: Uint8Array,
	stream: CompressionStream | DecompressionStream,
	maxBytes: number
): Promise<Uint8Array> {
	const output = new Blob([bytes as Uint8Array<ArrayBuffer>]).stream().pipeThrough(stream);
	const reader = output.getReader();
	const chunks: Uint8Array[] = [];
	let total = 0;
	for (;;) {
		const { done, value } = await reader.read();
		if (done) break;
		total += value.length;
		if (total > maxBytes) {
			await reader.cancel();
			throw new TooLargeError(`Larger than ${maxBytes} bytes`);
		}
		chunks.push(value);
	}
	const out = new Uint8Array(total);
	let offset = 0;
	for (const chunk of chunks) {
		out.set(chunk, offset);
		offset += chunk.length;
	}
	return out;
}

/** A value's JSON, deflated. */
export function deflateJson(json: unknown, maxBytes: number): Promise<Uint8Array> {
	const bytes = new TextEncoder().encode(JSON.stringify(json));
	return pipe(bytes, new CompressionStream('deflate-raw'), maxBytes);
}

/** The value `deflateJson` made; throws on anything else. */
export async function inflateJson(bytes: Uint8Array, maxBytes: number): Promise<unknown> {
	const text = await pipe(bytes, new DecompressionStream('deflate-raw'), maxBytes);
	return JSON.parse(new TextDecoder().decode(text));
}

/** A value as text: its JSON, deflated, in base64url. */
export async function packJson(json: unknown, maxBytes: number): Promise<string> {
	return toBase64Url(await deflateJson(json, maxBytes));
}

/** The value `packJson` made; throws on anything else. */
export async function unpackJson(text: string, maxBytes: number): Promise<unknown> {
	return inflateJson(fromBase64Url(text), maxBytes);
}
