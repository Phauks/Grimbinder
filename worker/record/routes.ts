/**
 * Playing back a recording (hidden: test builds only, room-record.ts). Every call carries the
 * person's listen key in a header, never the address; the key opens only the lines that person
 * heard live, and the camera clips, filmed only in Town by day. The Storyteller's key also adds
 * the game's timeline. Once the game ends, the owner's key (the Pro member's) opens everything,
 * every room and night talk too (Trevor, 2026-12-22: "access to all"; consent wording 4.3).
 * Anyone can delete their own voice and camera from a recording. A recording past its keeping time answers as gone (the bucket's own
 * lifecycle rule deletes it).
 */
import { readCappedText } from '../../src/lib/core/sync/request-body.ts';
import { STORYTELLER } from '../../src/lib/core/sync/room-voice.ts';
import {
	expired,
	isLineId,
	isRandomId,
	keyHash,
	lineFromMetadata,
	lineKey,
	LISTEN_KEY_HEADER,
	endedKey,
	mayPlay,
	opensAll,
	peopleKey,
	playableBy,
	timelineKey,
	type RecordedClip,
	type RecordedLine,
	type RecordingListing,
	type RecordingPeople
} from '../../src/lib/core/record/recording.ts';
import { WEBM_TYPE } from '../../src/lib/core/record/webm.ts';
import {
	CLIP_ENDED_HEADER,
	CLIP_MAX_BYTES,
	CLIPS_PER_PERSON,
	camerasKey,
	clipKey,
	clipMetadata,
	clipsPrefix,
	clipTimesFit,
	clipFromMetadata,
	clipType,
	deletedKey
} from '../../src/lib/core/record/camera-clips.ts';
import { readCappedBytes } from '../../src/lib/core/sync/request-body.ts';
import { noStore, text } from '../http.ts';
import type { RecordEnv } from '../room-record.ts';

const PATH =
	/^\/api\/recordings\/([0-9a-f]{64})(?:\/(timeline|voice|lines\/([0-9a-f-]{36})|cameras\/(\d{1,16})|clips\/([^/]{1,200})\/(\d{1,16})))?$/;

/** The largest game timeline taken: a whole game's log is far smaller. */
const MAX_TIMELINE = 1024 * 1024;
/** The most lines read for one listing. */
const MAX_LINES = 10_000;

export async function handleRecordings(
	request: Request,
	env: RecordEnv,
	url: URL
): Promise<Response | undefined> {
	const match = PATH.exec(url.pathname);
	if (!match) return undefined;
	const bucket = env.ENVIRONMENT === 'preview' ? env.RECORDINGS : undefined;
	const [, id, part, lineId, clipStart, clipOf, clipAt] = match;
	if (!bucket || !isRandomId(id)) return text('Not found', 404);
	const who = await listener(bucket, id, request.headers.get(LISTEN_KEY_HEADER));
	if (!who) return text('Not found', 404);
	const { people, speaker } = who;
	const all = opensAll(people, speaker, await endedAt(bucket, id, people, speaker));
	const reading = request.method === 'GET';
	if (!part && reading) return listing(bucket, id, people, speaker);
	if (lineId && reading) return playLine(bucket, id, lineId, speaker, all);
	if (clipOf && reading) return showClip(bucket, id, clipOf, Number(clipAt));
	if (part === 'timeline') return timeline(request, bucket, id, speaker, all);
	if (part === 'voice' && request.method === 'DELETE') return deleteVoice(bucket, id, speaker);
	if (clipStart && request.method === 'PUT')
		return takeClip(request, bucket, id, people, speaker, Number(clipStart));
	return text('Method not allowed', 405);
}

/** Whose key this is, from the recording's people file; none when unknown or expired. */
async function listener(bucket: R2Bucket, id: string, key: string | null) {
	if (!isRandomId(key)) return undefined;
	const file = await bucket.get(peopleKey(id));
	if (!file) return undefined;
	const people = (await file.json()) as RecordingPeople;
	if (expired(people.startedAt, Date.now())) return undefined;
	const speaker = people.keys[await keyHash(key)];
	return speaker ? { people, speaker } : undefined;
}

/** When the game ended, read only for the owner: nobody else's listing changes with it. */
async function endedAt(
	bucket: R2Bucket,
	id: string,
	people: RecordingPeople,
	speaker: string
): Promise<number | undefined> {
	if (people.owner !== speaker) return undefined;
	const file = await bucket.get(endedKey(id));
	const ended = file ? Number(((await file.json()) as { endedAt?: unknown }).endedAt) : NaN;
	return Number.isFinite(ended) ? ended : undefined;
}

/** Everything in the recording's folder, in one pass: its lines, its clips and its size. */
async function readRecording(bucket: R2Bucket, id: string) {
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

async function listing(
	bucket: R2Bucket,
	id: string,
	people: RecordingPeople,
	speaker: string
): Promise<Response> {
	const ended = await endedAt(bucket, id, people, speaker);
	const all = opensAll(people, speaker, ended);
	const { lines, clips, bytes } = await readRecording(bucket, id);
	const body: RecordingListing = {
		id,
		startedAt: people.startedAt,
		names: people.names,
		lines: playableBy(lines, speaker, all),
		clips
	};
	if (speaker === STORYTELLER || all) body.timeline = Boolean(await bucket.head(timelineKey(id)));
	if (people.owner === speaker) Object.assign(body, { owner: true, bytes, all, endedAt: ended });
	return Response.json(body, { headers: noStore });
}

async function playLine(
	bucket: R2Bucket,
	id: string,
	lineId: string,
	speaker: string,
	all: boolean
): Promise<Response> {
	if (!isLineId(lineId)) return text('Not found', 404);
	const object = await bucket.get(lineKey(id, lineId));
	const line = object && lineFromMetadata(object.key, object.customMetadata);
	if (!object || !line || !(all || mayPlay(line, speaker))) return text('Not found', 404);
	return new Response(object.body, {
		headers: { ...noStore, 'Content-Type': WEBM_TYPE }
	});
}

/** The game's timeline: the Storyteller's to add, and theirs and the owner's (after Game over) to read. */
async function timeline(
	request: Request,
	bucket: R2Bucket,
	id: string,
	speaker: string,
	all: boolean
): Promise<Response> {
	if (request.method === 'GET' && (speaker === STORYTELLER || all)) {
		const object = await bucket.get(timelineKey(id));
		if (!object) return text('Not found', 404);
		return new Response(object.body, {
			headers: { ...noStore, 'Content-Type': 'application/json' }
		});
	}
	if (speaker !== STORYTELLER) return text('Not found', 404);
	if (request.method !== 'PUT') return text('Method not allowed', 405);
	const body = await readCappedText(request, MAX_TIMELINE);
	if (body === undefined) return text('Too large', 413);
	try {
		JSON.parse(body);
	} catch {
		return text('Bad timeline', 400);
	}
	await bucket.put(timelineKey(id), body, { httpMetadata: { contentType: 'application/json' } });
	return text('Saved', 200);
}

/** Takes every line this person said, and every clip of their camera, out of the recording. */
async function deleteVoice(bucket: R2Bucket, id: string, speaker: string): Promise<Response> {
	// A clip begun before now that arrives after it is refused (takeClip).
	await bucket.put(deletedKey(id, speaker), String(Date.now()));
	const mine = (await readRecording(bucket, id)).lines.filter((line) => line.speaker === speaker);
	const keys = [
		...mine.map((line) => lineKey(id, line.id)),
		...(await clipsOf(bucket, id, speaker))
	];
	for (let i = 0; i < keys.length; i += 1000) await bucket.delete(keys.slice(i, i + 1000));
	return Response.json({ deleted: keys.length }, { headers: noStore });
}

/** One clip of someone's camera: anyone with a key may see it, as it was filmed in the open. */
async function showClip(
	bucket: R2Bucket,
	id: string,
	of: string,
	startedAt: number
): Promise<Response> {
	let speaker: string;
	try {
		speaker = decodeURIComponent(of);
	} catch {
		return text('Not found', 404);
	}
	const object = Number.isSafeInteger(startedAt)
		? await bucket.get(clipKey(id, speaker, startedAt))
		: null;
	const type = clipType(object?.httpMetadata?.contentType ?? null);
	if (!object || !type) return text('Not found', 404);
	return new Response(object.body, { headers: { ...noStore, 'Content-Type': type } });
}

/** The names of every clip of `speaker`'s camera in the recording. */
async function clipsOf(bucket: R2Bucket, id: string, speaker: string): Promise<string[]> {
	const keys: string[] = [];
	let cursor: string | undefined;
	do {
		const page = await bucket.list({
			prefix: clipsPrefix(id, speaker),
			...(cursor && { cursor })
		});
		keys.push(...page.objects.map((object) => object.key));
		cursor = page.truncated ? page.cursor : undefined;
	} while (cursor);
	return keys;
}

/**
 * A clip of someone's own camera (camera-clips.ts), from their own device: taken only while the
 * room films them (`cameras.json`), and only as a clip of the right kind, length and size.
 */
async function takeClip(
	request: Request,
	bucket: R2Bucket,
	id: string,
	people: RecordingPeople,
	speaker: string,
	startedAt: number
): Promise<Response> {
	const filmed = await bucket.get(camerasKey(id));
	const cameras = filmed ? ((await filmed.json()) as unknown) : [];
	if (!Array.isArray(cameras) || !cameras.includes(speaker)) return text('Not recorded', 403);
	const type = clipType(request.headers.get('Content-Type'));
	if (!type) return text('Not a clip', 415);
	const endedAt = Number(request.headers.get(CLIP_ENDED_HEADER));
	// Nothing from before the recording began, or begun before its owner last deleted theirs.
	const deleted = await bucket.get(deletedKey(id, speaker));
	const from = Math.max(people.startedAt, Number(deleted ? await deleted.text() : 0) || 0);
	if (!clipTimesFit(startedAt, endedAt, Date.now(), from)) return text('Bad times', 400);
	const kept = await bucket.list({ prefix: clipsPrefix(id, speaker), limit: CLIPS_PER_PERSON });
	if (kept.objects.length >= CLIPS_PER_PERSON) return text('Too many clips', 429);
	const body = await readCappedBytes(request, CLIP_MAX_BYTES);
	if (!body?.byteLength) return text('Too large', 413);
	await bucket.put(clipKey(id, speaker, startedAt), body, {
		httpMetadata: { contentType: type },
		customMetadata: clipMetadata({ speaker, startedAt, endedAt })
	});
	return text('Saved', 200);
}
