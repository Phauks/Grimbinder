/**
 * How much a Pro member's recordings hold now (playback.ts PRO_RECORDING_BYTES): the size of
 * every file of each recording in their index (recording.ts ownedKey). Read only when a new
 * recording would start, so a full space stops it before anything is written.
 */
import { ownedPrefix } from '../../src/lib/core/record/recording.ts';

/** The most recordings one owner can have read: 15 GB fills long before this many. */
const MAX_OWNED = 1000;

async function eachObject(
	bucket: R2Bucket,
	prefix: string,
	each: (object: R2Object) => void,
	limit = Infinity
): Promise<void> {
	let cursor: string | undefined;
	let seen = 0;
	do {
		const page = await bucket.list({ prefix, ...(cursor && { cursor }) });
		for (const object of page.objects) each(object);
		seen += page.objects.length;
		cursor = page.truncated ? page.cursor : undefined;
	} while (cursor && seen < limit);
}

/** The ids of the recordings this account owns that the bucket still keeps. */
export async function ownedRecordings(bucket: R2Bucket, owner: string): Promise<string[]> {
	const prefix = ownedPrefix(owner);
	const ids: string[] = [];
	await eachObject(
		bucket,
		prefix,
		(object) => ids.push(object.key.slice(prefix.length)),
		MAX_OWNED
	);
	return ids;
}

/** Bytes held by every recording this account owns. */
export async function ownerUsed(bucket: R2Bucket, owner: string): Promise<number> {
	let used = 0;
	for (const id of await ownedRecordings(bucket, owner))
		await eachObject(bucket, `rec/${id}/`, (object) => (used += object.size ?? 0));
	return used;
}
