import { fetchWithTimeout } from '#lib/ui/fetch.ts';
import {
	ADMIN_COPIES_LIST,
	ADMIN_COPIES_TAKE,
	adminCopyPath,
	type CopyContents,
	type RestoreRequest,
	type RestoreResult,
	type ServerCopy
} from '#lib/core/protocol/account/admin-copies-protocol.ts';
import { adminCode, refusalOf } from './admin-code.svelte.ts';

/** A copy or a restore goes through every account, so it may take minutes. */
const LONG = 5 * 60 * 1000;

/** Every route wants a JSON body from our own page (worker/admin-copies.ts). */
async function call<T>(path: string, body: unknown = {}): Promise<T> {
	const response = await fetchWithTimeout(path, {
		method: 'POST',
		headers: { 'Content-Type': 'application/json' },
		body: JSON.stringify(body),
		timeoutMs: LONG
	});
	if (!response.ok) throw await refusalOf(response);
	return (await response.json()) as T;
}

export const listCopies = async (): Promise<ServerCopy[]> =>
	(await call<{ copies: ServerCopy[] }>(ADMIN_COPIES_LIST)).copies;

export const takeCopy = async (): Promise<ServerCopy> =>
	(await call<{ copy: ServerCopy }>(ADMIN_COPIES_TAKE)).copy;

export const compareCopy = (id: string): Promise<CopyContents> =>
	call<CopyContents>(adminCopyPath(id, 'compare'));

export async function restoreCopy(
	id: string,
	asked: RestoreRequest,
	code?: string
): Promise<RestoreResult> {
	const result = await call<RestoreResult>(adminCopyPath(id, 'restore'), { ...asked, code });
	if (code) adminCode.taken();
	return result;
}
