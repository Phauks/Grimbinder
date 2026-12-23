/**
 * An account's call recordings in "Download my data" (account/export.ts): the ones it owns as a
 * Pro member, with their size, and the ones it was recorded in, each with the day it is deleted.
 * No sound, video or other people's names: those are played, downloaded or deleted on the
 * Recordings page.
 */
import { expired, peopleKey, RECORDING_DAYS } from '../../src/lib/core/record/recording.ts';
import type { RecordingPeople } from '../../src/lib/core/record/recording.ts';
import { recordedIn } from './recorded.ts';
import { ownedRecordings, recordingBytes } from './space.ts';

const DAY_MS = 24 * 60 * 60 * 1000;
const day = (at: number) => new Date(at).toISOString().slice(0, 10);

export async function accountRecordings(
	bucket: R2Bucket | undefined,
	account: string
): Promise<object | undefined> {
	if (!bucket) return undefined;
	const started = async (id: string) => {
		const file = await bucket.get(peopleKey(id));
		const people = file ? ((await file.json()) as RecordingPeople) : undefined;
		return people && !expired(people.startedAt, Date.now()) ? people.startedAt : undefined;
	};
	const when = (at: number) => ({ recorded: day(at), deleted: day(at + RECORDING_DAYS * DAY_MS) });
	const owned = [];
	for (const id of await ownedRecordings(bucket, account)) {
		const at = await started(id);
		if (at !== undefined) owned.push({ ...when(at), bytes: await recordingBytes(bucket, id) });
	}
	const recordedInThem = [];
	for (const id of (await recordedIn(bucket, account)).keys()) {
		const at = await started(id);
		if (at !== undefined) recordedInThem.push(when(at));
	}
	return {
		owned,
		recordedIn: recordedInThem,
		note: 'Play, download or delete these on the Recordings page until the day each is deleted.'
	};
}
