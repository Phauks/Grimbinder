/**
 * One sound or picture of a call, locked so that what carries it can't hear or see it (plan M197):
 * AES-GCM with the key the room gave to whoever may receive it (call-locks.ts). A locked frame is
 *
 *   the frame, encrypted | 8 bytes that show it wasn't changed | stream | counter (4) | key id
 *
 * 14 bytes more than the frame. The stream (which of the device's senders) and the counter never
 * come twice under one key, as AES-GCM needs; a new connection always gets a new key.
 */

const TAG_BYTES = 8;
const TRAILER = 6;
export const LOCK_BYTES = TAG_BYTES + TRAILER;

/** The trailer without the key's id, padded to the 12 bytes AES-GCM takes. */
function nonce(trailer: Uint8Array): Uint8Array<ArrayBuffer> {
	const iv = new Uint8Array(12);
	iv.set(trailer.subarray(0, TRAILER - 1));
	return iv;
}

const gcm = (trailer: Uint8Array) => ({
	name: 'AES-GCM',
	iv: nonce(trailer),
	tagLength: TAG_BYTES * 8
});

/** A key as the room sends it (hex), ready to use. */
export function frameKey(hex: string): Promise<CryptoKey> {
	const bytes = Uint8Array.from(hex.match(/../g) ?? [], (byte) => parseInt(byte, 16));
	return crypto.subtle.importKey('raw', bytes, 'AES-GCM', false, ['encrypt', 'decrypt']);
}

/** Locks `frame`, the `counter`th from the device's sender number `stream`. */
export async function lockFrame(
	frame: ArrayBuffer,
	{ id, key }: { id: number; key: CryptoKey },
	stream: number,
	counter: number
): Promise<ArrayBuffer> {
	const trailer = new Uint8Array(TRAILER);
	trailer[0] = stream;
	new DataView(trailer.buffer).setUint32(1, counter);
	trailer[TRAILER - 1] = id;
	const sealed = await crypto.subtle.encrypt(gcm(trailer), key, frame);
	const locked = new Uint8Array(sealed.byteLength + TRAILER);
	locked.set(new Uint8Array(sealed));
	locked.set(trailer, sealed.byteLength);
	return locked.buffer;
}

/** The id of the key `locked` needs; undefined when it is too short to be a locked frame. */
export function keyIdOf(locked: ArrayBuffer): number | undefined {
	return locked.byteLength < LOCK_BYTES ? undefined : new Uint8Array(locked).at(-1);
}

/** The frame inside `locked`; undefined when `key` doesn't open it. */
export async function unlockFrame(
	locked: ArrayBuffer,
	key: CryptoKey
): Promise<ArrayBuffer | undefined> {
	const at = locked.byteLength - TRAILER;
	const trailer = new Uint8Array(locked, at);
	try {
		return await crypto.subtle.decrypt(gcm(trailer), key, new Uint8Array(locked, 0, at));
	} catch {
		return undefined;
	}
}
