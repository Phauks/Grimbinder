/**
 * Every night (index.ts): yesterday's call data goes to each room's host, what everyone keeps in
 * the Workshop and in recordings is noted, and old months go (book.ts).
 */
import { directoryStub, type AccountEnv } from '../account/objects.ts';
import { dayOf } from '../day-totals.ts';
import { recordingBytesByOwner } from '../record/space.ts';
import type { RecordEnv } from '../room-record.ts';
import { callBytesOfDay, type VoiceBudgetEnv } from '../voice-budget.ts';
import { workshop } from '../workshop-api.ts';

const DAY_MS = 24 * 60 * 60 * 1000;
/** Days caught up on after nights that failed; connections are kept five (book.ts). */
const CATCH_UP = 5;

type UsageEnv = AccountEnv &
	VoiceBudgetEnv &
	Pick<RecordEnv, 'RECORDINGS'> &
	Parameters<typeof workshop>[0];

export async function countNight(
	env: UsageEnv,
	now: number,
	fetcher?: typeof fetch
): Promise<void> {
	const directory = directoryStub(env);
	if (!directory) return;
	const jobs: [string, Promise<unknown>][] = [
		['calls', countCalls(env, now, fetcher)],
		['workshop', countItems(env, now)],
		['recordings', countRecordings(env, now)],
		['old months', directory.tidyUsage(now)]
	];
	const done = await Promise.allSettled(jobs.map(([, job]) => job));
	done.forEach((job, i) => {
		if (job.status === 'rejected') console.error(`Usage: ${jobs[i][0]}`, job.reason);
	});
}

/** Each whole day not counted yet, oldest first; one that can't be read waits, with those after. */
async function countCalls(env: UsageEnv, now: number, fetcher?: typeof fetch): Promise<void> {
	const directory = directoryStub(env)!;
	const last = await directory.countedDay();
	for (let back = last === null ? 1 : CATCH_UP; back > 0; back--) {
		const day = dayOf(now - back * DAY_MS);
		if (last !== null && day <= last) continue;
		const sent = await callBytesOfDay(env, day, fetcher);
		if (!sent) return;
		await directory.countDay(day, sent);
	}
}

async function countItems(env: UsageEnv, now: number): Promise<void> {
	const held = await workshop(env)?.bytesByAuthor();
	if (held) await directoryStub(env)!.setStored('items', held, now, true);
}

async function countRecordings(env: UsageEnv, now: number): Promise<void> {
	if (!env.RECORDINGS) return;
	const held = await recordingBytesByOwner(env.RECORDINGS);
	await directoryStub(env)!.setStored('recordings', held, now, true);
}
