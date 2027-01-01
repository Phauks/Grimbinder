import path from 'node:path';
import { brotliCompressSync, constants } from 'node:zlib';

/** What Cloudflare compresses, of the kinds the app has (developers.cloudflare.com/speed/optimization/content/compression/). */
const COMPRESSED = new Set([
	'.js',
	'.css',
	'.json',
	'.html',
	'.svg',
	'.txt',
	'.webmanifest',
	'.wasm'
]);

/**
 * The bytes a file takes on its way to a device: Brotli at level 4, as Cloudflare sends text, and
 * as it is for a picture or font. The update screen adds these up, so it says what a device really
 * downloads (Trevor, 2026-12-31: "Why are most updates between 8-10mb?"): it said 8.1 MB for 2.5.
 */
export function sentSize(file: string, bytes: Buffer): number {
	if (!COMPRESSED.has(path.extname(file))) return bytes.length;
	const params = { [constants.BROTLI_PARAM_QUALITY]: 4 };
	return Math.min(bytes.length, brotliCompressSync(bytes, { params }).length);
}
