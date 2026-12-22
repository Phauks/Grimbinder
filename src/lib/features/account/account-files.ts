/**
 * An account's pictures and sounds, shared by the app and the Worker (Trevor, 2026-12-22:
 * "Everything incl. images now", with "a size cap per account"). A file is named by the SHA-256
 * of its bytes: `GET` and `PUT /api/account/files/<hash>`.
 */
export const FILES_PATH = '/api/account/files/';

/** One file at most: the largest pack the app reads (1.9 million characters), or a picture. */
export const MAX_FILE_BYTES = 6_000_000;
/** Every file of one account together. */
export const MAX_FILES_BYTES = 100_000_000;

/** Why the account didn't keep a file. */
export type FileRefusal = 'too-large' | 'full' | 'wrong-hash' | 'unavailable';

const HASH = /^[0-9a-f]{64}$/;
export const isFileHash = (value: unknown): value is string =>
	typeof value === 'string' && HASH.test(value);

/** The file a request's path names, or undefined for any other path. */
export function fileOfPath(path: string): string | undefined {
	const hash = path.startsWith(FILES_PATH) ? path.slice(FILES_PATH.length) : undefined;
	return isFileHash(hash) ? hash : undefined;
}
