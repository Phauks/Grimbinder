import { describe, expect, it } from 'vitest';
import { ownedKey, peopleKey, recordedKey } from '../../src/lib/core/record/recording.ts';
import { accountRecordings } from './export.ts';

const startedAt = Date.UTC(2026, 11, 20, 19);
const peopleFile = (names: object = { s1: 'Ada' }) =>
	JSON.stringify({ keys: {}, names, startedAt });

/** A bucket in memory with one owned recording and one the account was recorded in. */
function bucket() {
	const files = new Map<string, string>();
	files.set(peopleKey('a'.repeat(64)), peopleFile());
	files.set('rec/' + 'a'.repeat(64) + '/lines/x.webm', '0123456789');
	files.set(ownedKey('acct', 'a'.repeat(64)), '');
	files.set(peopleKey('b'.repeat(64)), peopleFile({ s2: 'Bo' }));
	files.set(recordedKey('acct', 'b'.repeat(64), 'c'.repeat(64)), '');
	// Deleted since: its index line is left to the 30-day rule.
	files.set(recordedKey('acct', 'd'.repeat(64), 'c'.repeat(64)), '');
	return {
		get: async (key: string) =>
			files.has(key) ? { json: async () => JSON.parse(files.get(key) as string) } : null,
		list: async ({ prefix }: { prefix: string }) => ({
			objects: [...files]
				.filter(([key]) => key.startsWith(prefix))
				.map(([key, body]) => ({ key, size: body.length })),
			truncated: false
		})
	} as unknown as R2Bucket;
}

describe("an account's recordings in Download my data", () => {
	it('gives the days and sizes, and no names, sound or other recordings', async () => {
		const realNow = Date.now;
		Date.now = () => Date.UTC(2026, 11, 23);
		const data = await accountRecordings(bucket(), 'acct');
		// The people file and the line: everything in the recording's folder.
		const owned = peopleFile().length + '0123456789'.length;
		Date.now = realNow;
		expect(data).toEqual({
			owned: [{ recorded: '2026-12-20', deleted: '2027-01-19', bytes: owned }],
			recordedIn: [{ recorded: '2026-12-20', deleted: '2027-01-19' }],
			note: 'Play, download or delete these on the Recordings page until the day each is deleted.'
		});
		expect(JSON.stringify(data)).not.toContain('Ada');
	});
});
