/**
 * Who was recorded, by account (recording.ts recordedKey): each signed-in person who said yes
 * finds what was recorded of them on any device, deletes it there, and loses it with their
 * account. Someone with no account deletes with their device's key, as before.
 */
import {
	isRandomId,
	peopleKey,
	recordedKey,
	recordedPrefix,
	type RecordingPeople
} from '../../src/lib/core/record/recording.ts';
import { deletePart, type Part } from './parts.ts';

/** The most index files read for one account: 30 days of games hold far fewer. */
const MAX_INDEXED = 5000;

/** Notes that this account held the key with `hash` in recording `id`. */
export async function indexRecorded(
	bucket: R2Bucket,
	account: string,
	id: string,
	hash: string
): Promise<void> {
	await bucket.put(recordedKey(account, id, hash), '');
}

/** Each recording this account was recorded in, with the hashes of the keys it held there. */
export async function recordedIn(
	bucket: R2Bucket,
	account: string,
	only?: string
): Promise<Map<string, string[]>> {
	const base = recordedPrefix(account);
	const prefix = `${base}${only ? `${only}/` : ''}`;
	const found = new Map<string, string[]>();
	let cursor: string | undefined;
	let seen = 0;
	do {
		const page = await bucket.list({ prefix, ...(cursor && { cursor }) });
		for (const { key } of page.objects) {
			const [id, hash] = key.slice(base.length).split('/');
			if (!isRandomId(id) || !hash) continue;
			found.set(id, [...(found.get(id) ?? []), hash]);
		}
		seen += page.objects.length;
		cursor = page.truncated ? page.cursor : undefined;
	} while (cursor && seen < MAX_INDEXED);
	return found;
}

/** The people a recording's keys name, from the hashes an account held there. */
export function partsOf(people: RecordingPeople, hashes: readonly string[]): Part[] {
	return hashes
		.filter((hash) => people.keys[hash])
		.map((hash) => ({
			speaker: people.keys[hash],
			...(people.spans?.[hash] && { span: people.spans[hash] })
		}));
}

/**
 * An account is deleted: what was recorded of it comes out of every recording, each in its own
 * key's part of the game, and the index goes. A recording already deleted is passed over.
 */
export async function forgetRecorded(bucket: R2Bucket | undefined, account: string): Promise<void> {
	if (!bucket) return;
	for (const [id, hashes] of await recordedIn(bucket, account)) {
		const file = await bucket.get(peopleKey(id));
		const people = file ? ((await file.json()) as RecordingPeople) : undefined;
		for (const { speaker, span } of people ? partsOf(people, hashes) : [])
			await deletePart(bucket, id, speaker, span);
		await bucket.delete(hashes.map((hash) => recordedKey(account, id, hash)));
	}
}
