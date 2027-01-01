import { toBase64Url, type PushAddress } from '../../src/lib/core/sync/web-push.ts';

/** A device's push address, as a browser gives it, that ends in `name`. */
export async function pushAddress(name: string): Promise<PushAddress> {
	const pair = (await crypto.subtle.generateKey({ name: 'ECDH', namedCurve: 'P-256' }, true, [
		'deriveBits'
	])) as CryptoKeyPair;
	const point = (await crypto.subtle.exportKey('raw', pair.publicKey)) as ArrayBuffer;
	return {
		endpoint: `https://fcm.googleapis.com/fcm/send/${name}`,
		keys: { p256dh: toBase64Url(new Uint8Array(point)), auth: 'AAECAwQFBgcICQoLDA0ODw' }
	};
}
