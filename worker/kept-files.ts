/**
 * The installers the site keeps in the BUILD_FILES bucket: our own app's (app-files.ts) and the
 * call program's (call-host.ts). Each is kept with its SHA-256, which the Downloads page shows so
 * anyone can check what they got.
 */
import { sha256Hex } from '../src/lib/core/codes/hash.ts';
import { FILE_HASH_HEADER } from '../src/lib/core/protocol/app-files.ts';
import { noStore, text } from './http.ts';

export async function keepFile(
	bucket: R2Bucket,
	key: string,
	bytes: ArrayBuffer,
	about: Record<string, string> = {}
): Promise<void> {
	const sha256 = await sha256Hex(new Uint8Array(bytes));
	await bucket.put(key, bytes, { customMetadata: { ...about, sha256 } });
}

/** The answer to a GET for the file, or a HEAD, with which the Downloads page asks about it. */
export async function giveFile(
	request: Request,
	bucket: R2Bucket | undefined,
	key: string,
	name: string,
	headers: (about: Record<string, string>) => Record<string, string> = () => ({})
): Promise<Response> {
	if (request.method !== 'GET' && request.method !== 'HEAD') return text('Method not allowed', 405);
	const file = request.method === 'HEAD' ? await bucket?.head(key) : await bucket?.get(key);
	if (!file) return text('Not found', 404);
	const about = file.customMetadata ?? {};
	return new Response('body' in file ? (file as R2ObjectBody).body : null, {
		headers: {
			...noStore,
			'Content-Type': 'application/octet-stream',
			'Content-Disposition': `attachment; filename="${name}"`,
			'Content-Length': String(file.size),
			...(about.sha256 && { [FILE_HASH_HEADER]: about.sha256 }),
			...headers(about)
		}
	});
}
