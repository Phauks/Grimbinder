/**
 * How much a Pro member's recordings hold now (playback.ts PRO_RECORDING_BYTES): the size of
 * every file of each recording in their index (recording.ts ownedKey). Read only when a new
 * recording would start, so a full space stops it before anything is written.
 */
import {
	EVERY_OWNED,
	ownedKey,
	ownedOf,
	ownedPrefix
} from '../../src/lib/core/record/recording.ts';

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

/** Bytes held by one recording's files. */
export async function recordingBytes(bucket: R2Bucket, id: string): Promise<number> {
	let bytes = 0;
	await eachObject(bucket, `rec/${id}/`, (object) => (bytes += object.size ?? 0));
	return bytes;
}

/** Bytes held by every recording this account owns. */
export async function ownerUsed(bucket: R2Bucket, owner: string): Promise<number> {
	let used = 0;
	for (const id of await ownedRecordings(bucket, owner)) used += await recordingBytes(bucket, id);
	return used;
}

/** What everyone's recordings hold, those that hold anything, from one pass over the bucket. */
export async function recordingBytesByOwner(
	bucket: R2Bucket
): Promise<[owner: string, bytes: number][]> {
	const owners = new Map<string, string>();
	await eachObject(bucket, EVERY_OWNED, ({ key }) => {
		const owned = ownedOf(key);
		if (owned) owners.set(owned.id, owned.owner);
	});
	const held = new Map<string, number>();
	if (!owners.size) return [];
	await eachObject(bucket, 'rec/', ({ key, size }) => {
		const owner = owners.get(key.split('/')[1]);
		if (owner !== undefined) held.set(owner, (held.get(owner) ?? 0) + (size ?? 0));
	});
	return [...held];
}

/**
 * Deletes a whole recording: every voice, camera clip and the timeline, who was in it and what
 * they agreed to, and its line in the owner's index.
 */
export async function forgetRecording(
	bucket: R2Bucket,
	id: string,
	owner: string | undefined
): Promise<number> {
	const keys: string[] = [];
	await eachObject(bucket, `rec/${id}/`, (object) => keys.push(object.key));
	if (owner) keys.push(ownedKey(owner, id));
	for (let i = 0; i < keys.length; i += 1000) await bucket.delete(keys.slice(i, i + 1000));
	return keys.length;
}

/** An account is deleted: every recording it owns goes with it, and its index. */
export async function forgetOwned(bucket: R2Bucket | undefined, owner: string): Promise<void> {
	if (!bucket) return;
	for (const id of await ownedRecordings(bucket, owner)) await forgetRecording(bucket, id, owner);
}
