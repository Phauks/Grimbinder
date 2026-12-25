/**
 * The pictures of exported Tabletop Simulator tables over HTTP
 * (src/lib/core/tabletop-simulator/pictures.ts): an account uploads and deletes its own, and
 * anyone with a picture's link loads it, as Tabletop Simulator does without signing in.
 */
import {
	MAX_TABLE_PICTURE_BYTES,
	parseTablePicturePath,
	TABLE_PICTURES_API,
	tablePicturePath,
	tablePictureType,
	uploadedPictureHash,
	type TablePictureAnswer
} from '../src/lib/core/tabletop-simulator/pictures.ts';
import {
	PICTURE_HELD_STATUS,
	type PictureAnswer
} from '../src/lib/core/protocol/pictures/picture-check.ts';
import { readCappedBytes } from '../src/lib/core/sync/request-body.ts';
import { FILE_REFUSED } from './account/file-routes.ts';
import { userStub, type AccountEnv } from './account/objects.ts';
import { tablePictureKey } from './account/objects/files.ts';
import { fail, json } from './friends/routes.ts';
import { noStore } from './http.ts';
import { pictureState } from './pictures/state.ts';

/** A picture in the bucket, for whoever has its link (called over `DATA`). */
export async function readTablePicture(
	bucket: R2Bucket | undefined,
	folder: string,
	hash: string
): Promise<ArrayBuffer | undefined> {
	return (await bucket?.get(tablePictureKey(folder, hash)))?.arrayBuffer();
}

/** Handles `/api/table-pictures/`; undefined for any other path. */
export async function handleTablePicture(
	request: Request,
	env: AccountEnv,
	url: URL
): Promise<Response | undefined> {
	const wanted = parseTablePicturePath(url.pathname);
	if (!wanted) return undefined;
	if (request.method !== 'GET') return fail(405, 'Method not allowed');
	const { folder, hash } = wanted;
	const bytes = env.DATA
		? await env.DATA.tablePicture(folder, hash)
		: await readTablePicture(env.ACCOUNT_FILES, folder, hash);
	const type = bytes && tablePictureType(new Uint8Array(bytes));
	// Checked each time it is served too, as an admin may have said no to it since.
	if (!type || (await pictureState(env, bytes, hash)) !== 'fine') {
		return fail(404, 'This picture is no longer here.');
	}
	return new Response(bytes, {
		headers: {
			'Content-Type': type,
			'X-Content-Type-Options': 'nosniff',
			'Content-Security-Policy': "default-src 'none'",
			'X-Robots-Tag': 'noindex',
			// Its address names its bytes, so it never changes; an hour, so a deleted one goes.
			'Cache-Control': 'public, max-age=3600'
		}
	});
}

/** The signed-in account's own: `PUT .../<hash>` and `DELETE`. Undefined for any other path. */
export async function handleOwnTablePictures(
	request: Request,
	env: AccountEnv,
	path: string,
	account: string,
	/** The most bytes this account may keep. */
	room: () => Promise<number>
): Promise<Response | undefined> {
	if (path === TABLE_PICTURES_API && request.method === 'DELETE') {
		await userStub(env, account).clearTablePictures();
		return json({ ok: true });
	}
	const hash = uploadedPictureHash(path);
	if (!hash) return undefined;
	if (request.method !== 'PUT') return fail(405, 'Method not allowed');
	const bytes = await readCappedBytes(request, MAX_TABLE_PICTURE_BYTES);
	if (!bytes) return fail(...FILE_REFUSED['too-large']);
	if (!tablePictureType(bytes)) return fail(415, 'Not a picture.');
	const state = await pictureState(env, bytes.slice().buffer, hash);
	if (state !== 'fine') {
		return Response.json({ state } satisfies PictureAnswer, {
			status: PICTURE_HELD_STATUS,
			headers: noStore
		});
	}
	const kept = await userStub(env, account).putTablePicture(
		hash,
		bytes.slice().buffer,
		await room()
	);
	if ('refused' in kept) return fail(...FILE_REFUSED[kept.refused]);
	return json({ path: tablePicturePath(kept.folder, hash) } satisfies TablePictureAnswer);
}
