/**
 * Playing back a recording (hidden: test builds only, room-record.ts). Every call carries the
 * person's listen key in a header, never the address; the key opens only the lines that person
 * heard live. The Storyteller's key also adds the game's timeline. Anyone can delete their own
 * voice from a recording. A recording past its keeping time answers as gone (the bucket's own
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
	mayPlay,
	peopleKey,
	playableBy,
	timelineKey,
	type RecordedLine,
	type RecordingListing,
	type RecordingPeople
} from '../../src/lib/core/record/recording.ts';
import { WEBM_TYPE } from '../../src/lib/core/record/webm.ts';
import { noStore, text } from '../http.ts';
import type { RecordEnv } from '../room-record.ts';

const PATH = /^\/api\/recordings\/([0-9a-f]{64})(?:\/(timeline|voice|lines\/([0-9a-f-]{36})))?$/;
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
	const [, id, part, lineId] = match;
	if (!bucket || !isRandomId(id)) return text('Not found', 404);
	const who = await listener(bucket, id, request.headers.get(LISTEN_KEY_HEADER));
	if (!who) return text('Not found', 404);
	const { people, speaker } = who;
	if (!part && request.method === 'GET') return listing(bucket, id, people, speaker);
	if (lineId && request.method === 'GET') return playLine(bucket, id, lineId, speaker);
	if (part === 'timeline') return timeline(request, bucket, id, speaker);
	if (part === 'voice' && request.method === 'DELETE') return deleteVoice(bucket, id, speaker);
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

async function allLines(bucket: R2Bucket, id: string): Promise<RecordedLine[]> {
	const lines: RecordedLine[] = [];
	let cursor: string | undefined;
	do {
		const page = await bucket.list({
			prefix: `rec/${id}/lines/`,
			include: ['customMetadata'],
			...(cursor && { cursor })
		});
		for (const object of page.objects) {
			const line = lineFromMetadata(object.key, object.customMetadata);
			if (line) lines.push(line);
		}
		cursor = page.truncated ? page.cursor : undefined;
	} while (cursor && lines.length < MAX_LINES);
	return lines;
}

async function listing(
	bucket: R2Bucket,
	id: string,
	people: RecordingPeople,
	speaker: string
): Promise<Response> {
	const lines = playableBy(await allLines(bucket, id), speaker);
	const body: RecordingListing = { id, startedAt: people.startedAt, names: people.names, lines };
	if (speaker === STORYTELLER) body.timeline = Boolean(await bucket.head(timelineKey(id)));
	return Response.json(body, { headers: noStore });
}

async function playLine(
	bucket: R2Bucket,
	id: string,
	lineId: string,
	speaker: string
): Promise<Response> {
	if (!isLineId(lineId)) return text('Not found', 404);
	const object = await bucket.get(lineKey(id, lineId));
	const line = object && lineFromMetadata(object.key, object.customMetadata);
	if (!object || !line || !mayPlay(line, speaker)) return text('Not found', 404);
	return new Response(object.body, {
		headers: { ...noStore, 'Content-Type': WEBM_TYPE }
	});
}

/** The game's timeline: the Storyteller's to add, and so far theirs alone to read. */
async function timeline(
	request: Request,
	bucket: R2Bucket,
	id: string,
	speaker: string
): Promise<Response> {
	if (speaker !== STORYTELLER) return text('Not found', 404);
	if (request.method === 'GET') {
		const object = await bucket.get(timelineKey(id));
		if (!object) return text('Not found', 404);
		return new Response(object.body, {
			headers: { ...noStore, 'Content-Type': 'application/json' }
		});
	}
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

/** Takes every line this person said out of the recording, for everyone. */
async function deleteVoice(bucket: R2Bucket, id: string, speaker: string): Promise<Response> {
	const mine = (await allLines(bucket, id)).filter((line) => line.speaker === speaker);
	for (let i = 0; i < mine.length; i += 1000) {
		await bucket.delete(mine.slice(i, i + 1000).map((line) => lineKey(id, line.id)));
	}
	return Response.json({ deleted: mine.length }, { headers: noStore });
}
