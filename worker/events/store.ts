/**
 * The events on the Events page, all in one object of the BUILD_FILES bucket, and their pictures
 * beside it, each by the hash of its bytes (core/events/events.ts). There are few, and R2 answers
 * with what was last written (developers.cloudflare.com/r2/reference/consistency/).
 */
import { eventPictures, isDone, type StoredEvent } from '../../src/lib/core/events/events.ts';
import type { PictureType } from '../../src/lib/core/workshop/workshop-pictures.ts';

const EVENTS_KEY = 'events/events.json';
const pictureKey = (hash: string) => `events/picture/${hash}`;
/** People saving at the same moment take turns, this many tries each. */
const TRIES = 5;

interface Stored {
	events: StoredEvent[];
}

export async function readEvents(bucket: R2Bucket): Promise<StoredEvent[]> {
	const object = await bucket.get(EVENTS_KEY);
	return object ? (await object.json<Stored>()).events : [];
}

/**
 * Stores what `change` makes of the events and answers with it, or undefined, storing nothing,
 * when it makes nothing. It runs again on the newer events when someone else saved first. Those
 * that are done go with every change, and so does each picture that nothing shows any more.
 */
export async function changeEvents(
	bucket: R2Bucket,
	now: number,
	change: (events: StoredEvent[]) => StoredEvent[] | undefined
): Promise<StoredEvent[] | undefined> {
	for (let i = 0; i < TRIES; i++) {
		const object = await bucket.get(EVENTS_KEY);
		const before = object ? (await object.json<Stored>()).events : [];
		const after = change(before.filter((event) => !isDone(event, now)));
		if (!after) return undefined;
		const done = await bucket.put(EVENTS_KEY, JSON.stringify({ events: after } satisfies Stored), {
			httpMetadata: { contentType: 'application/json' },
			// Only over the events this was made from, or where there are none yet.
			onlyIf: object ? { etagMatches: object.etag } : { etagDoesNotMatch: '*' }
		});
		if (!done) continue;
		const shown = new Set(after.flatMap(eventPictures));
		await dropPictures(
			bucket,
			before.flatMap(eventPictures).filter((hash) => !shown.has(hash))
		);
		return after;
	}
	throw new Error('Events: they kept changing');
}

/** How old a picture that no event shows must be to go: one being saved has no event yet. */
const LEFT_BEHIND_MS = 24 * 60 * 60 * 1000;

/**
 * The nightly end of those that are over or waited too long, and of pictures a save that failed
 * left behind.
 */
export async function endOldEvents(bucket: R2Bucket, now: number): Promise<void> {
	if ((await readEvents(bucket)).some((event) => isDone(event, now)))
		await changeEvents(bucket, now, (events) => events);
	await dropLeftPictures(bucket, now);
}

async function dropLeftPictures(bucket: R2Bucket, now: number): Promise<void> {
	const old: string[] = [];
	let cursor: string | undefined;
	do {
		const page = await bucket.list({ prefix: pictureKey(''), cursor });
		for (const { key, uploaded } of page.objects)
			if (uploaded.getTime() < now - LEFT_BEHIND_MS) old.push(key.slice(pictureKey('').length));
		cursor = page.truncated ? page.cursor : undefined;
	} while (cursor);
	if (!old.length) return;
	const shown = new Set((await readEvents(bucket)).flatMap(eventPictures));
	await dropPictures(
		bucket,
		old.filter((hash) => !shown.has(hash))
	);
}

export async function putPicture(
	bucket: R2Bucket,
	hash: string,
	{ type, bytes }: { type: PictureType; bytes: Uint8Array<ArrayBuffer> }
): Promise<void> {
	await bucket.put(pictureKey(hash), bytes, { httpMetadata: { contentType: type } });
}

export async function getPicture(
	bucket: R2Bucket,
	hash: string
): Promise<{ type: string; bytes: ArrayBuffer } | undefined> {
	const object = await bucket.get(pictureKey(hash));
	return object
		? { type: object.httpMetadata?.contentType ?? '', bytes: await object.arrayBuffer() }
		: undefined;
}

export async function dropPictures(bucket: R2Bucket, hashes: readonly string[]): Promise<void> {
	// A delete takes 1,000 keys at most.
	for (let i = 0; i < hashes.length; i += 1000)
		await bucket.delete(hashes.slice(i, i + 1000).map(pictureKey));
}
