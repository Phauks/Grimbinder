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
	inSpan,
	isOwner,
	mayPlay,
	opensAll,
	peopleKey,
	playableBy,
	timelineKey,
	type KeySpan,
	type RecordedClip,
	type OwnedRecording,
	type RecordedLine,
	type RecordingListing,
	type RecordingPeople
} from '../../src/lib/core/record/recording.ts';
import { isTimeline } from '../../src/lib/core/record/timeline.ts';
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
import type { AccountEnv } from '../account/objects.ts';
import { getUser } from '../account/routes.ts';
import { forgetRecording, ownedRecordings } from './space.ts';
import { noStore, text } from '../http.ts';
import type { RecordEnv } from '../room-record.ts';

/** The signed-in Pro member's own recordings (`owned`). */
const OWNED_PATH = '/api/recordings/owned';
const PATH =
	/^\/api\/recordings\/([0-9a-f]{64})(?:\/(timeline|voice|lines\/([0-9a-f-]{36})|cameras\/(\d{1,16})|clips\/([^/]{1,200})\/(\d{1,16})))?$/;

/** The largest game timeline taken: a whole game's log is far smaller. */
const MAX_TIMELINE = 1024 * 1024;
/** The most lines read for one listing. */
const MAX_LINES = 10_000;

export async function handleRecordings(
	request: Request,
	env: RecordEnv & AccountEnv,
	url: URL
): Promise<Response | undefined> {
	if (url.pathname === OWNED_PATH) return owned(request, env);
	const match = PATH.exec(url.pathname);
	if (!match) return undefined;
	const bucket = env.ENVIRONMENT === 'preview' ? env.RECORDINGS : undefined;
	const [, id, part, lineId, clipStart, clipOf, clipAt] = match;
	if (!bucket || !isRandomId(id)) return text('Not found', 404);
	const who = await listener(bucket, env, id, request);
	if (!who) return text('Not found', 404);
	const reading = request.method === 'GET';
	if (!part && reading) return listing(bucket, id, who);
	if (lineId && reading) return playLine(bucket, id, lineId, who);
	if (clipOf && reading) return showClip(bucket, id, clipOf, Number(clipAt));
	if (part === 'timeline') return timeline(request, bucket, id, who);
	if (!part && request.method === 'DELETE') return deleteWhole(bucket, id, who);
	// What follows needs a key of one's own: the owner's account alone isn't anyone in the call.
	const { people, speaker, span } = who;
	if (!speaker) return text('Not found', 404);
	if (part === 'voice' && request.method === 'DELETE')
		return deleteVoice(bucket, id, speaker, span);
	if (clipStart && request.method === 'PUT')
		return takeClip(request, bucket, id, people, speaker, span, Number(clipStart));
	return text('Method not allowed', 405);
}

/**
 * The recordings a Pro member owns, for their Recordings page on any device: only to a request
 * signed in as them, and by recording, never naming the account.
 */
async function owned(request: Request, env: RecordEnv & AccountEnv): Promise<Response> {
	const bucket = env.ENVIRONMENT === 'preview' ? env.RECORDINGS : undefined;
	if (request.method !== 'GET') return text('Method not allowed', 405);
	const account = bucket && request.headers.has('Cookie') ? await getUser(request, env) : null;
	if (!bucket || !account) return text('Not found', 404);
	const recordings: OwnedRecording[] = [];
	for (const id of await ownedRecordings(bucket, account.userId)) {
		const file = await bucket.get(peopleKey(id));
		const people = file ? ((await file.json()) as RecordingPeople) : undefined;
		if (!people || !isOwner(people, account.userId) || expired(people.startedAt, Date.now()))
			continue;
		recordings.push({ id, startedAt: people.startedAt });
	}
	recordings.sort((a, b) => b.startedAt - a.startedAt);
	return Response.json({ recordings }, { headers: noStore });
}

/**
 * The owner deletes the whole recording, everyone's part of it, once the game has ended: while
 * it goes on, the room would carry on writing to it.
 */
async function deleteWhole(bucket: R2Bucket, id: string, who: Who): Promise<Response> {
	if (!who.owner) return text('Not found', 404);
	if (who.endedAt === undefined) return text('Still recording', 409);
	const deleted = await forgetRecording(bucket, id, who.people.ownerAccount);
	return Response.json({ deleted }, { headers: noStore });
}

/**
 * Who is asking: the person a listen key was given to, with their key's part of the game, and
 * whether they are signed in as the recording's owner, whose download opens at Game over. A
 * request with neither gets nothing; nor does one past the keeping time.
 */
interface Who {
	people: RecordingPeople;
	speaker?: string;
	span?: KeySpan;
	owner: boolean;
	/** The owner after Game over: every line and the timeline (opensAll). */
	all: boolean;
	endedAt?: number;
}

async function listener(
	bucket: R2Bucket,
	env: AccountEnv,
	id: string,
	request: Request
): Promise<Who | undefined> {
	const key = request.headers.get(LISTEN_KEY_HEADER);
	const file = await bucket.get(peopleKey(id));
	if (!file) return undefined;
	const people = (await file.json()) as RecordingPeople;
	if (expired(people.startedAt, Date.now())) return undefined;
	const hash = isRandomId(key) ? await keyHash(key) : undefined;
	const speaker = hash ? people.keys[hash] : undefined;
	// Only a signed-in request is asked about, and only when the recording has an owner.
	const account =
		people.ownerAccount && request.headers.has('Cookie')
			? (await getUser(request, env))?.userId
			: undefined;
	const owner = isOwner(people, account);
	if (!speaker && !owner) return undefined;
	const ended = owner ? await endedAt(bucket, id) : undefined;
	return {
		people,
		...(speaker && { speaker }),
		...(hash && people.spans?.[hash] && { span: people.spans[hash] }),
		owner,
		all: opensAll(people, account, ended),
		...(ended !== undefined && { endedAt: ended })
	};
}

/** When the game ended, as the room wrote it at Game over; none while it goes on. */
async function endedAt(bucket: R2Bucket, id: string): Promise<number | undefined> {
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

async function listing(bucket: R2Bucket, id: string, who: Who): Promise<Response> {
	const { people, speaker, span, all, owner } = who;
	const { lines, clips, bytes } = await readRecording(bucket, id);
	const body: RecordingListing = {
		id,
		startedAt: people.startedAt,
		names: people.names,
		lines: playableBy(lines, speaker, all, span),
		clips
	};
	if (speaker === STORYTELLER || all) body.timeline = Boolean(await bucket.head(timelineKey(id)));
	if (owner) Object.assign(body, { owner: true, bytes, all, endedAt: who.endedAt });
	return Response.json(body, { headers: noStore });
}

async function playLine(bucket: R2Bucket, id: string, lineId: string, who: Who): Promise<Response> {
	if (!isLineId(lineId)) return text('Not found', 404);
	const object = await bucket.get(lineKey(id, lineId));
	const line = object && lineFromMetadata(object.key, object.customMetadata);
	const mine =
		!!line && !!who.speaker && mayPlay(line, who.speaker) && inSpan(who.span, line.startedAt);
	if (!object || !line || !(who.all || mine)) return text('Not found', 404);
	return new Response(object.body, {
		headers: { ...noStore, 'Content-Type': WEBM_TYPE }
	});
}

/** The game's timeline: the Storyteller's to add, and theirs and the owner's (after Game over) to read. */
async function timeline(
	request: Request,
	bucket: R2Bucket,
	id: string,
	{ speaker, span, all }: Who
): Promise<Response> {
	if (request.method === 'GET' && (speaker === STORYTELLER || all)) {
		const object = await bucket.get(timelineKey(id));
		if (!object) return text('Not found', 404);
		return new Response(object.body, {
			headers: { ...noStore, 'Content-Type': 'application/json' }
		});
	}
	// Only the Storyteller now adds it: one who handed the game over no longer does.
	if (speaker !== STORYTELLER || span?.until !== undefined) return text('Not found', 404);
	if (request.method !== 'PUT') return text('Method not allowed', 405);
	const body = await readCappedText(request, MAX_TIMELINE);
	if (body === undefined) return text('Too large', 413);
	// Only the allow-listed shape (timeline.ts): a note, or any field it doesn't name, is refused.
	let parsed: unknown;
	try {
		parsed = JSON.parse(body);
	} catch {
		return text('Bad timeline', 400);
	}
	if (!isTimeline(parsed)) return text('Bad timeline', 400);
	await bucket.put(timelineKey(id), body, { httpMetadata: { contentType: 'application/json' } });
	return text('Saved', 200);
}

/**
 * Takes every line this person said, and every clip of their camera, out of the recording: in
 * their key's part of the game, so a Storyteller deletes only what was theirs.
 */
async function deleteVoice(
	bucket: R2Bucket,
	id: string,
	speaker: string,
	span: KeySpan | undefined
): Promise<Response> {
	// A clip begun before now that arrives after it is refused (takeClip).
	if (span?.until === undefined) await bucket.put(deletedKey(id, speaker), String(Date.now()));
	const { lines, clips } = await readRecording(bucket, id);
	const mine = (item: { speaker: string; startedAt: number }) =>
		item.speaker === speaker && inSpan(span, item.startedAt);
	const keys = [
		...lines.filter(mine).map((line) => lineKey(id, line.id)),
		...clips.filter(mine).map((clip) => clipKey(id, speaker, clip.startedAt))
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
	span: KeySpan | undefined,
	startedAt: number
): Promise<Response> {
	if (span?.until !== undefined) return text('Not recorded', 403);
	const filmed = await bucket.get(camerasKey(id));
	const cameras = filmed ? ((await filmed.json()) as unknown) : [];
	if (!Array.isArray(cameras) || !cameras.includes(speaker)) return text('Not recorded', 403);
	const type = clipType(request.headers.get('Content-Type'));
	if (!type) return text('Not a clip', 415);
	const endedAt = Number(request.headers.get(CLIP_ENDED_HEADER));
	// Nothing from before the recording began, or begun before its owner last deleted theirs.
	const deleted = await bucket.get(deletedKey(id, speaker));
	const from = Math.max(
		people.startedAt,
		span?.from ?? 0,
		Number(deleted ? await deleted.text() : 0) || 0
	);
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
