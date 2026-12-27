/**
 * A call recording someone reported (consent wording, condition 9):
 * the Report form names it by id (reports-protocol.ts RECORDING_CHAT), and an admin can take the
 * whole recording down from Reports.
 */
import {
	isRandomId,
	peopleKey,
	type RecordingPeople
} from '../../src/lib/core/record/recording.ts';
import type { Room } from '../room.ts';
import { forgetRecording } from './space.ts';

export interface RecordingReportEnv {
	RECORDINGS?: R2Bucket;
	ROOMS: DurableObjectNamespace<Room>;
}

async function peopleOf(bucket: R2Bucket, id: string): Promise<RecordingPeople | undefined> {
	const file = isRandomId(id) ? await bucket.get(peopleKey(id)) : null;
	return file ? ((await file.json()) as RecordingPeople) : undefined;
}

/**
 * What the admins see of a reported recording: when it started, in UTC, never who is in it.
 * None when this build keeps no recordings or it is gone.
 */
export async function reportedRecording(
	bucket: R2Bucket | undefined,
	id: string
): Promise<string | undefined> {
	const people = bucket && (await peopleOf(bucket, id));
	if (!people) return undefined;
	return `${new Date(people.startedAt).toISOString().slice(0, 16).replace('T', ' ')} UTC`;
}

/** The account a recording was kept for, while there is one. */
export async function ownerOfRecording(
	bucket: R2Bucket | undefined,
	id: string
): Promise<string | undefined> {
	return bucket && (await peopleOf(bucket, id))?.ownerAccount;
}

/**
 * Takes a reported recording down: a game still recording it drops it first (room-record.ts
 * recordTakenDown), then every file of it goes, as when its owner deletes it. Fails with nothing
 * deleted when that room doesn't answer, since it could still store more of the recording. Answers
 * whose it was; none when this build keeps no recordings.
 */
export async function takeDownRecording(
	env: RecordingReportEnv,
	id: string
): Promise<{ owner?: string } | undefined> {
	const bucket = env.RECORDINGS;
	if (!bucket) return undefined;
	const people = await peopleOf(bucket, id);
	if (people?.room)
		await env.ROOMS.get(env.ROOMS.idFromString(people.room)).recordTakenDown({ recording: id });
	if (isRandomId(id)) await forgetRecording(bucket, id, people?.ownerAccount);
	return { owner: people?.ownerAccount };
}
