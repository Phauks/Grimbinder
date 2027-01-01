/**
 * An account's Profile look as others may see it (Trevor, 2026-12-22), read from the documents
 * its devices sync, so nothing about it is kept twice. Who may see it is decided by the caller
 * (worker/friends/looks.ts).
 */
import { drawnLaurel } from '../../../src/lib/core/frames/index.ts';
import { readSharedLook, type SharedLook } from '../../../src/lib/core/profile/look.ts';
import { fromBase64 } from '../../../src/lib/core/codes/base64.ts';
import { MAX_AVATAR_PICTURE_BYTES } from '../../../src/lib/core/sync/room-pictures.ts';
import type { AccountFiles } from './files.ts';

/** Its look, and its picture's revision, which its link carries so a new picture has a new link. */
export interface AccountLook extends SharedLook {
	picture?: number;
	/** It said it is 18 or over, which showing its links or flags to everyone needs (core/ages.ts). */
	adult: boolean;
}

/** The picture as a page may draw it. */
export interface LookPicture {
	type: string;
	bytes: ArrayBuffer;
}

/** The document the Profile's own picture is in (features/player/avatar-picture.svelte.ts). */
const PICTURE_REF = 'picture:player';

/** A synced document as this file reads it. */
type LookDoc = { id: string; rev: number; body: string };

function pictureDoc(sql: SqlStorage): LookDoc | undefined {
	return sql
		.exec<LookDoc>(
			`SELECT id, rev, body FROM doc WHERE kind = 'media' AND deleted = 0
			   AND json_extract(body, '$.ref') = ?`,
			PICTURE_REF
		)
		.toArray()[0];
}

function profileDoc(sql: SqlStorage): LookDoc | undefined {
	return sql
		.exec<LookDoc>(
			"SELECT id, rev, body FROM doc WHERE kind = 'profile' AND id = 'player' AND deleted = 0"
		)
		.toArray()[0];
}

/** Whether its Profile shows its Storyteller rating to everyone (Trevor, 2026-12-23). */
export function sharesRating(sql: SqlStorage): boolean {
	const row = profileDoc(sql);
	const item = row && (JSON.parse(row.body) as { item?: { shareRating?: unknown } } | null)?.item;
	return item?.shareRating === true;
}

/** Nothing for an account that is closed or gone (`user` is undefined). */
export function readLook(sql: SqlStorage, user: { adult: boolean } | undefined): AccountLook {
	if (!user) return { ...readSharedLook(undefined), adult: false };
	const row = profileDoc(sql);
	const item = row && (JSON.parse(row.body) as { item?: unknown } | null)?.item;
	const picture = pictureDoc(sql)?.rev;
	return {
		...readSharedLook(item),
		adult: user.adult,
		...(picture === undefined ? {} : { picture })
	};
}

/** What a person wrote in their Profile (features/player/player-settings.svelte.ts). */
const WRITTEN = ['pronouns', 'flavour', 'details', 'links', 'flags'] as const;

/** A document to save again without what someone put in it; deleted when `body` is absent. */
export interface ClearedDoc {
	kind: 'profile' | 'media';
	id: string;
	rev: number;
	body?: unknown;
}

/** The fields of a Profile that hold something they wrote or drew. */
const madeFields = (item: Record<string, unknown>): string[] => [
	...WRITTEN.filter((field) => item[field] !== undefined),
	...(typeof item.frame === 'string' && drawnLaurel(item.frame) ? ['frame'] : [])
];

/** The documents an admin's "Clear profile" changes: none when it has no picture, words or drawn laurel. */
export function lookToClear(sql: SqlStorage): ClearedDoc[] {
	const cleared: ClearedDoc[] = [];
	const profile = profileDoc(sql);
	const body = profile && (JSON.parse(profile.body) as { item?: Record<string, unknown> } | null);
	const made = body?.item ? madeFields(body.item) : [];
	if (profile && body?.item && made.length) {
		const item = { ...body.item };
		for (const field of made) delete item[field];
		cleared.push({ kind: 'profile', id: profile.id, rev: profile.rev, body: { ...body, item } });
	}
	const picture = pictureDoc(sql);
	if (picture) cleared.push({ kind: 'media', id: picture.id, rev: picture.rev });
	return cleared;
}

/**
 * The cut picture `rev`; undefined once it changed. The document also holds the whole picture it
 * was cut from, which is never anyone else's to see.
 */
export async function readLookPicture(
	sql: SqlStorage,
	files: AccountFiles,
	rev: number
): Promise<LookPicture | undefined> {
	const doc = pictureDoc(sql);
	if (doc?.rev !== rev) return undefined;
	const { text, file } = JSON.parse(doc.body) as { text?: unknown; file?: unknown };
	const bytes = typeof file === 'string' ? await files.get(file) : undefined;
	const kept = bytes ? new TextDecoder().decode(bytes) : text;
	if (typeof kept !== 'string') return undefined;
	return cutPicture(kept);
}

function cutPicture(kept: string): LookPicture | undefined {
	try {
		const { picture } = JSON.parse(kept) as { picture?: unknown };
		// Never an SVG, which can hold more than a picture.
		const match =
			typeof picture === 'string' && picture.length <= MAX_AVATAR_PICTURE_BYTES * 1.5
				? /^data:(image\/(?:jpeg|png|webp));base64,(.+)$/.exec(picture)
				: null;
		if (!match) return undefined;
		const bytes = fromBase64(match[2]);
		return bytes.byteLength <= MAX_AVATAR_PICTURE_BYTES
			? { type: match[1], bytes: bytes.buffer }
			: undefined;
	} catch {
		return undefined;
	}
}
