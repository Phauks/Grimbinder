/**
 * Signs our own app's updates, in the form its updater reads: minisign's
 * (jedisct1.github.io/minisign), with the older kind of signature, made of the file itself. The
 * updater takes both (tauri-plugin-updater, `verify_signature`).
 */
import { base64 } from '../src/lib/core/codes/base64.ts';

export interface SigningKey {
	/** Names the key, so a signature by another one is told apart. */
	id: number[];
	private: JsonWebKey;
	public: JsonWebKey;
}

const ED25519 = { name: 'Ed25519' };
const text = (s: string) => new TextEncoder().encode(s);
/** What minisign puts before a key or a signature: which kind it is, and the key's id. */
const KIND = text('Ed');

export async function makeSigningKey(): Promise<SigningKey> {
	const pair = (await crypto.subtle.generateKey(ED25519, true, [
		'sign',
		'verify'
	])) as CryptoKeyPair;
	const out = async (key: CryptoKey) => (await crypto.subtle.exportKey('jwk', key)) as JsonWebKey;
	return {
		id: [...crypto.getRandomValues(new Uint8Array(8))],
		private: await out(pair.privateKey),
		public: await out(pair.publicKey)
	};
}

function joined(...pieces: Uint8Array[]): Uint8Array<ArrayBuffer> {
	const all = new Uint8Array(pieces.reduce((sum, { length }) => sum + length, 0));
	let at = 0;
	for (const piece of pieces) {
		all.set(piece, at);
		at += piece.length;
	}
	return all;
}

/** The public key, as `plugins.updater.pubkey` in the app's config takes it. */
export async function publicSigningKey(key: SigningKey): Promise<string> {
	const imported = await crypto.subtle.importKey('jwk', key.public, ED25519, true, ['verify']);
	const raw = new Uint8Array((await crypto.subtle.exportKey('raw', imported)) as ArrayBuffer);
	const line = base64(joined(KIND, new Uint8Array(key.id), raw));
	return base64(text(`untrusted comment: minisign public key\n${line}\n`));
}

/** The signature of `file` as `version`, as the updater takes it. */
export async function signFile(
	key: SigningKey,
	file: ArrayBuffer,
	version: string
): Promise<string> {
	const signer = await crypto.subtle.importKey('jwk', key.private, ED25519, false, ['sign']);
	const sign = async (data: BufferSource) =>
		new Uint8Array(await crypto.subtle.sign(ED25519, signer, data));
	const signature = await sign(file);
	// The updater refuses a file signed as another version than the one we say it is.
	const comment = `version:${version}`;
	const whole = await sign(joined(signature, text(comment)));
	const line = base64(joined(KIND, new Uint8Array(key.id), signature));
	return base64(
		text(`untrusted comment: signature\n${line}\ntrusted comment: ${comment}\n${base64(whole)}\n`)
	);
}
