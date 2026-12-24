import { describe, expect, it } from 'vitest';
import { lineKey, ownedKey, peopleKey } from '../../src/lib/core/record/recording.ts';
import { reportedRecording, takeDownRecording, type RecordingReportEnv } from './report.ts';

const ID = 'a'.repeat(64);

/** A bucket holding one recording made in room `room-1`, and a room that notes being told. */
function recording() {
	const files = new Map<string, string>([
		[
			peopleKey(ID),
			JSON.stringify({
				keys: {},
				names: { ann: 'Ann' },
				startedAt: Date.UTC(2026, 11, 23, 14, 5),
				ownerAccount: 'pro',
				room: 'room-1'
			})
		],
		[lineKey(ID, 'l1'), 'opus'],
		[ownedKey('pro', ID), ''],
		['rec/other/people.json', '{}']
	]);
	const bucket = {
		get: async (key: string) => {
			const body = files.get(key);
			return body === undefined ? null : { json: async () => JSON.parse(body) };
		},
		list: async ({ prefix }: { prefix: string }) => ({
			objects: [...files.keys()].filter((key) => key.startsWith(prefix)).map((key) => ({ key })),
			truncated: false
		}),
		delete: async (keys: string[]) => keys.forEach((key) => files.delete(key))
	} as unknown as R2Bucket;
	const told: { room: string; what: unknown; filesLeft: number }[] = [];
	const ROOMS = {
		idFromString: (room: string) => room,
		get: (room: string) => ({
			recordTakenDown: async (what: unknown) => told.push({ room, what, filesLeft: files.size })
		})
	} as unknown as RecordingReportEnv['ROOMS'];
	return { files, told, env: { RECORDINGS: bucket, ROOMS } };
}

describe('a reported call recording', () => {
	it('shows the admins when it started, and nothing of who is in it', async () => {
		const { env } = recording();
		expect(await reportedRecording(env.RECORDINGS, ID)).toBe('2026-12-23 14:05 UTC');
		expect(await reportedRecording(env.RECORDINGS, 'b'.repeat(64))).toBeUndefined();
		expect(await reportedRecording(undefined, ID)).toBeUndefined();
	});

	it('is taken down whole, its game told first so it writes no more', async () => {
		const { env, files, told } = recording();
		expect(await takeDownRecording(env, ID)).toEqual({ owner: 'pro' });
		expect(told).toEqual([{ room: 'room-1', what: { recording: ID }, filesLeft: 4 }]);
		expect([...files.keys()]).toEqual(['rec/other/people.json']);
	});

	it('keeps every file when its game does not answer, so nothing is stored after it', async () => {
		const { env, files } = recording();
		const recordTakenDown = () => Promise.reject(new Error('Network connection lost'));
		const ROOMS = { ...env.ROOMS, get: () => ({ recordTakenDown }) };
		const down = takeDownRecording({ ...env, ROOMS } as unknown as RecordingReportEnv, ID);
		await expect(down).rejects.toThrow('Network connection lost');
		expect(files.size).toBe(4);
	});

	it("can't be taken down where no recordings are kept", async () => {
		const { env } = recording();
		expect(await takeDownRecording({ ROOMS: env.ROOMS }, ID)).toBeUndefined();
	});
});
