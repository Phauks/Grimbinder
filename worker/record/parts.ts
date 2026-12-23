/**
 * A recording's files and one person's part of them (routes.ts, recorded.ts): their lines and
 * camera clips within their key's part of the game (recording.ts KeySpan).
 */
import {
	clipFromMetadata,
	clipsPrefix,
	deletedKey
} from '../../src/lib/core/record/camera-clips.ts';
import {
	inSpan,
	lineFromMetadata,
	type KeySpan,
	type RecordedClip,
	type RecordedLine
} from '../../src/lib/core/record/recording.ts';

/** The most lines read for one listing. */
const MAX_LINES = 10_000;

/** One person in a recording, as a key or their sign-in names them, with their key's part. */
export interface Part {
	speaker: string;
	span?: KeySpan;
}

/** Everything in the recording's folder, in one pass: its lines, its clips and its size. */
export async function readRecording(bucket: R2Bucket, id: string) {
	const lines: RecordedLine[] = [];
	const clips: RecordedClip[] = [];
	let bytes = 0;
	let cursor: string | undefined;
	do {
		const page = await bucket.list({
			prefix: `rec/${id}/`,
			include: ['customMetadata'],
			...(cursor && { cursor })
		});
		for (const object of page.objects) {
			bytes += object.size ?? 0;
			if (object.key.includes('/lines/')) {
				const line = lineFromMetadata(object.key, object.customMetadata);
				if (line) lines.push(line);
			} else if (object.key.includes('/cameras/')) {
				const clip = clipFromMetadata(object.customMetadata);
				if (clip) clips.push(clip);
			}
		}
		cursor = page.truncated ? page.cursor : undefined;
	} while (cursor && lines.length + clips.length < MAX_LINES);
	clips.sort((a, b) => a.startedAt - b.startedAt);
	return { lines, clips, bytes };
}

/**
 * Takes every line this person said, and every clip of their camera, out of the recording, in
 * their key's part of the game, so a Storyteller deletes only what was theirs; how many files.
 * It reads the whole folder, however long the recording: a listing stops at MAX_LINES, a deletion
 * never does.
 */
export async function deletePart(
	bucket: R2Bucket,
	id: string,
	speaker: string,
	span: KeySpan | undefined
): Promise<number> {
	// A clip begun before now that arrives after it is refused (routes.ts takeClip).
	if (span?.until === undefined) await bucket.put(deletedKey(id, speaker), String(Date.now()));
	const mine = (item: { speaker: string; startedAt: number }) =>
		item.speaker === speaker && inSpan(span, item.startedAt);
	const keys: string[] = [];
	const find = async (prefix: string, take: (object: R2Object) => boolean) => {
		let cursor: string | undefined;
		do {
			const page = await bucket.list({
				prefix,
				include: ['customMetadata'],
				...(cursor && { cursor })
			});
			for (const object of page.objects) if (take(object)) keys.push(object.key);
			cursor = page.truncated ? page.cursor : undefined;
		} while (cursor);
	};
	await find(`rec/${id}/lines/`, (object) => {
		const line = lineFromMetadata(object.key, object.customMetadata);
		return !!line && mine(line);
	});
	await find(clipsPrefix(id, speaker), (object) => {
		const clip = clipFromMetadata(object.customMetadata);
		return !!clip && mine(clip);
	});
	// Deleted once all are found, so the listing isn't changed under its own cursor.
	for (let i = 0; i < keys.length; i += 1000) await bucket.delete(keys.slice(i, i + 1000));
	return keys.length;
}
