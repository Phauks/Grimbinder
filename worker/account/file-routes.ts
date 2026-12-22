/**
 * An account's pictures and sounds over HTTP (objects/files.ts), on their own and inside
 * "Download my data".
 */
import { BRAND } from '../../src/lib/core/brand.ts';
import { base64 } from '../../src/lib/core/codes/base64.ts';
import { readCappedBytes } from '../../src/lib/core/sync/request-body.ts';
import { MAX_FILE_BYTES, type FileRefusal } from '../../src/lib/features/account/account-files.ts';
import { EXPORT_FORMAT, EXPORT_VERSION } from '../../src/lib/features/account/import-file.ts';
import { fail, json } from '../friends/routes.ts';
import type { AccountUser } from './objects.ts';

/** An uploaded file comes from our own pages too, as a type other sites can't send unasked. */
export function sameOriginFile(request: Request, url: URL): boolean {
	return (
		request.headers.get('Origin') === url.origin &&
		request.headers.get('Content-Type') === 'application/octet-stream'
	);
}

/** What a refused upload answers. */
const FILE_REFUSED: Record<FileRefusal, [status: number, error: string]> = {
	'too-large': [413, 'This file is too large to save.'],
	full: [507, 'Your account is full.'],
	'wrong-hash': [400, 'Bad file.'],
	unavailable: [503, 'Pictures and sounds cannot be saved on this site.']
};

/** `GET` and `PUT /api/account/files/<hash>`: the account's own pictures and sounds. */
export async function handleFile(
	request: Request,
	user: DurableObjectStub<AccountUser>,
	hash: string
): Promise<Response> {
	if (request.method === 'GET') {
		const bytes = await user.getFile(hash);
		if (!bytes) return fail(404, 'Not found');
		// Never as what it says it is: the app knows, and a browser must not open it as a page.
		return new Response(bytes, {
			headers: {
				'Content-Type': 'application/octet-stream',
				'Content-Disposition': 'attachment',
				'X-Content-Type-Options': 'nosniff',
				'Cache-Control': 'no-store'
			}
		});
	}
	if (request.method !== 'PUT') return fail(405, 'Method not allowed');
	const bytes = await readCappedBytes(request, MAX_FILE_BYTES);
	const refused = bytes ? await user.putFile(hash, bytes.buffer, Date.now()) : 'too-large';
	return refused ? fail(...FILE_REFUSED[refused]) : json({ ok: true });
}

/**
 * "Download my data": the account as JSON, with each picture and sound as base64 under `files`,
 * read and sent one at a time, as all of them together may not fit in the Worker's memory.
 */
export function exportAccount(user: DurableObjectStub<AccountUser>, account: object): Response {
	// Named and versioned, so Import can tell it apart and read older files (import-file.ts).
	const data = JSON.stringify({
		format: EXPORT_FORMAT,
		version: EXPORT_VERSION,
		...account
	});
	let hashes: string[] | undefined;
	const encoder = new TextEncoder();
	let sent = 0;
	const body = new ReadableStream<Uint8Array>({
		start: (out) => out.enqueue(encoder.encode(`${data.slice(0, -1)},"files":{`)),
		async pull(out) {
			hashes ??= await user.listFiles();
			const hash = hashes.shift();
			if (hash === undefined) {
				out.enqueue(encoder.encode('}}'));
				out.close();
				return;
			}
			const bytes = await user.getFile(hash);
			const file = bytes ? `${sent++ ? ',' : ''}"${hash}":"${base64(new Uint8Array(bytes))}"` : '';
			out.enqueue(encoder.encode(file));
		}
	});
	return new Response(body, {
		headers: {
			'Content-Type': 'application/json',
			'Cache-Control': 'no-store',
			'Content-Disposition': `attachment; filename="${BRAND.fileSlug}-account.json"`
		}
	});
}
