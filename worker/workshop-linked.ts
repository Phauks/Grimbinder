/**
 * `GET /api/workshop/items/<id>[/versions/<n>]/linked?script=<place>`: one script a published
 * collection links to in Google Drive, by its place in the collection's list from 0. Drive doesn't
 * answer browsers, so our server asks, and only for a file a published collection names: never a
 * link the app sends, so this is no open proxy. A script is kept an hour, so a busy collection
 * asks Drive for each once an hour at most. Links to other sites load without us.
 */
import { driveDownloadUrls, driveFileId, readScriptFile } from '../src/lib/core/data/drive-file.ts';
import { readBundleFile } from '../src/lib/core/workshop/bundle-file.ts';
import type { ItemTarget } from '../src/lib/core/workshop/workshop.ts';
import { fail, json } from './friends/routes.ts';
import { fetchOutside } from './outside-fetch.ts';
import { USER_AGENT } from './user-agent.ts';
import type { WorkshopApi } from './workshop-api.ts';
import type { Reader } from './workshop-share.ts';

const KEEP_SECONDS = 3600;
/** Scripts are a few kilobytes; far bigger is not a script. */
const MAX_SCRIPT_BYTES = 1_000_000;
/** Where Drive sends whoever asks for a file. */
const DRIVE_FILES = ['google.com', 'googleusercontent.com'];
/** The cache's own name for an answer; it is never fetched. */
const CACHE_ORIGIN = 'https://workshop-linked.invalid';

/** The script in a Drive file, or undefined when it is gone, private or no script. */
async function readDrive(fileId: string): Promise<unknown[] | undefined> {
	for (const address of driveDownloadUrls(fileId)) {
		try {
			const init = { headers: { 'User-Agent': USER_AGENT } };
			const response = await fetchOutside(address, init, DRIVE_FILES);
			const text = response.ok ? await response.text() : '';
			const script = text.length <= MAX_SCRIPT_BYTES ? readScriptFile(text) : undefined;
			if (script) return script;
		} catch {
			// Drive sent us elsewhere or didn't answer: its other address may.
		}
	}
	return undefined;
}

export async function linkedScript(
	store: WorkshopApi,
	target: ItemTarget,
	reader: Reader,
	params: URLSearchParams,
	/** Whether the caller may ask Drive something new; counts this ask. */
	mayAsk: () => Promise<boolean>
): Promise<Response> {
	const page = await store.page(target.id, reader);
	const found =
		page?.item.kind === 'bundle' ? await store.file(target.id, target.version, reader) : undefined;
	const read = found && readBundleFile(found.file);
	if (!found || !read?.ok) return fail(404, 'This is no longer in the Workshop.');
	const place = params.get('script') ?? '';
	const linked = /^\d{1,3}$/.test(place) ? read.file.scripts?.[Number(place)] : undefined;
	const fileId = linked && driveFileId(linked.link);
	if (!fileId) return fail(400, 'There is no such script.');

	const key = new Request(`${CACHE_ORIGIN}/${fileId}`);
	const cache = (caches as unknown as { default: Cache }).default;
	const kept = await cache.match(key);
	if (kept) return kept;
	if (!(await mayAsk())) return fail(429, 'Too many scripts. Wait a minute, then try again.');
	const script = await readDrive(fileId);
	if (!script) return fail(502, 'Google Drive didn’t give us this script.');
	const answer = json(script);
	answer.headers.set('Cache-Control', `public, max-age=${KEEP_SECONDS}`);
	await cache.put(key, answer.clone());
	return answer;
}
