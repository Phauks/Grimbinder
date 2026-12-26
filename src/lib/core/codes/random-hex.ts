import { toHex } from './hash.ts';

/** `bytes` random bytes in hex: a secret nobody can guess from 16 up. */
export const randomHex = (bytes: number): string =>
	toHex(crypto.getRandomValues(new Uint8Array(bytes)));
