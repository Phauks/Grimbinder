/**
 * One-time codes from an authenticator app (RFC 6238, with the choices every app reads: SHA-1,
 * 6 digits, a new code every 30 seconds).
 */
const STEP_MS = 30_000;
const DIGITS = 6;
/** Steps a clock may be off by, either way. */
const DRIFT = 1;
const ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';

/** RFC 4648 base32 without padding, as authenticator apps take a key typed by hand. */
export function base32(bytes: Uint8Array): string {
	let out = '';
	let held = 0;
	let bits = 0;
	for (const byte of bytes) {
		held = (held << 8) | byte;
		bits += 8;
		while (bits >= 5) {
			bits -= 5;
			out += ALPHABET[(held >> bits) & 31];
		}
		held &= (1 << bits) - 1;
	}
	return bits ? out + ALPHABET[(held << (5 - bits)) & 31] : out;
}

function fromBase32(text: string): Uint8Array<ArrayBuffer> {
	const out: number[] = [];
	let held = 0;
	let bits = 0;
	for (const letter of text) {
		held = (held << 5) | ALPHABET.indexOf(letter);
		bits += 5;
		if (bits >= 8) {
			bits -= 8;
			out.push((held >> bits) & 255);
		}
		held &= (1 << bits) - 1;
	}
	return new Uint8Array(out);
}

/** A new key: 20 random bytes, the length of the hash, as RFC 4226 recommends. */
export function newTotpKey(): string {
	return base32(crypto.getRandomValues(new Uint8Array(20)));
}

export const totpStep = (now: number): number => Math.floor(now / STEP_MS);

/** The code a key shows during one step. */
export async function totpCode(key: string, step: number): Promise<string> {
	const counter = new DataView(new ArrayBuffer(8));
	counter.setBigUint64(0, BigInt(step));
	const hmac = await crypto.subtle.importKey(
		'raw',
		fromBase32(key),
		{ name: 'HMAC', hash: 'SHA-1' },
		false,
		['sign']
	);
	const hash = new DataView(await crypto.subtle.sign('HMAC', hmac, counter.buffer));
	const offset = hash.getUint8(hash.byteLength - 1) & 15;
	const number = (hash.getUint32(offset) & 0x7fff_ffff) % 10 ** DIGITS;
	return String(number).padStart(DIGITS, '0');
}

/** The step `code` belongs to now, or undefined when the key shows no such code. */
export async function totpMatch(
	key: string,
	code: string,
	now: number
): Promise<number | undefined> {
	let found: number | undefined;
	for (let step = totpStep(now) - DRIFT; step <= totpStep(now) + DRIFT; step++) {
		if ((await totpCode(key, step)) === code) found = step;
	}
	return found;
}
