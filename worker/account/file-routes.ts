/**
 * An account's pictures and sounds over HTTP (objects/files.ts), on their own and inside
 * "Download my data".
 */
import { BRAND } from '../../src/lib/core/brand.ts';
import { base64 } from '../../src/lib/core/codes/base64.ts';
import { readCappedBytes } from '../../src/lib/core/sync/request-body.ts';
import {
	MAX_FILE_BYTES,
	type FileRefusal
} from '../../src/lib/core/protocol/account/account-files.ts';
import { EXPORT_FORMAT, EXPORT_VERSION } from '../../src/lib/core/protocol/account/import-file.ts';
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
export const FILE_REFUSED: Record<FileRefusal, [status: number, error: string]> = {
	'too-large': [413, 'This file is too large to save.'],
	full: [507, 'Your account is full.'],
	'wrong-hash': [400, 'Bad file.'],
	unavailable: [503, 'Pictures and sounds can’t be saved on this site.']
};

/** `GET` and `PUT /api/account/files/<hash>`: the account's own pictures and sounds. */
export async function handleFile(
	request: Request,
	user: DurableObjectStub<AccountUser>,
	hash: string,
	/** The most bytes this account may keep. */
	room: () => Promise<number>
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
	const refused = bytes
		? await user.putFile(hash, bytes.buffer, Date.now(), await room())
		: 'too-large';
	return refused ? fail(...FILE_REFUSED[refused]) : json({ ok: true });
}

/**
 * "Download my data" as JSON: `account`, then its documents under `docs` and each picture and
 * sound as base64 under `files`. The last two are read and sent a part at a time, as all of them
 * together may not fit in the Worker's memory.
 */
export function exportAccount(user: DurableObjectStub<AccountUser>, account: object): Response {
	// Named and versioned, so Import can tell it apart and read older files (import-file.ts).
	const head = JSON.stringify({ format: EXPORT_FORMAT, version: EXPORT_VERSION, ...account });
	const parts = exportParts(user, head);
	const body = new ReadableStream<Uint8Array>({
		async pull(out) {
			const { done, value } = await parts.next();
			if (done) out.close();
			else out.enqueue(value);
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

async function* exportParts(
	user: DurableObjectStub<AccountUser>,
	head: string
): AsyncGenerator<Uint8Array> {
	const encoder = new TextEncoder();
	yield encoder.encode(`${head.slice(0, -1)},"docs":[`);
	let comma = '';
	let part = await user.exportDocs();
	while (part) {
		yield encoder.encode(comma + part.json.slice(1, -1));
		comma = ',';
		part = await user.exportDocs(part.last);
	}
	yield encoder.encode('],"files":{');
	comma = '';
	for (const hash of await user.listFiles()) {
		const bytes = await user.getFile(hash);
		if (!bytes) continue;
		yield encoder.encode(`${comma}"${hash}":"${base64(new Uint8Array(bytes))}"`);
		comma = ',';
	}
	yield encoder.encode('}}');
}
