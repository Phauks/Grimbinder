import { describe, expect, it } from 'vitest';
import { clipAt, daysLeft, lengthOf, mergeListings, sinceStart, storageUsed } from './playback.ts';
import type { RecordingListing } from './recording.ts';

const DAY = 24 * 60 * 60 * 1000;

describe('playing a recording back', () => {
	it('counts the days left of its 30, rounded up', () => {
		expect(daysLeft(0, 0)).toBe(30);
		expect(daysLeft(0, DAY * 2 + 1)).toBe(28);
		expect(daysLeft(0, DAY * 31)).toBe(0);
	});

	it('says how far into the game a moment is', () => {
		expect(sinceStart(31_400)).toBe('0:31');
		expect(sinceStart(7_120_000)).toBe('1:58:40');
		expect(sinceStart(-5)).toBe('0:00');
	});

	it('runs to the end of its last line or clip', () => {
		const listing: RecordingListing = {
			id: 'r',
			startedAt: 1_000,
			names: {},
			lines: [{ id: 'l', speaker: 'ann', startedAt: 2_000, endedAt: 5_000 }],
			clips: [{ speaker: 'ann', startedAt: 2_000, endedAt: 9_000 }]
		};
		expect(lengthOf(listing)).toBe(8_000);
		expect(lengthOf({ ...listing, lines: [], clips: [] })).toBe(0);
	});

	it('finds the clip showing someone as they talk, even one that starts a moment late', () => {
		const clips = [
			{ speaker: 'ann', startedAt: 10_000, endedAt: 20_000 },
			{ speaker: 'bob', startedAt: 10_000, endedAt: 20_000 }
		];
		expect(clipAt(clips, 'ann', 12_000)).toEqual({ clip: clips[0], offset: 2_000 });
		expect(clipAt(clips, 'ann', 9_500)).toEqual({ clip: clips[0], offset: 0 });
		expect(clipAt(clips, 'ann', 25_000)).toBeUndefined();
		expect(clipAt(clips, 'cat', 12_000)).toBeUndefined();
	});

	it("adds up only the owner's recordings", () => {
		const base = { id: 'r', startedAt: 0, names: {}, lines: [], clips: [] };
		expect(
			storageUsed([{ ...base, owner: true, bytes: 5 }, { ...base, bytes: 9 }, undefined])
		).toBe(5);
	});

	it('joins what two keys of one device may play, each line once and in order', () => {
		const base = { id: 'r', startedAt: 0, clips: [] };
		const player: RecordingListing = {
			...base,
			names: { a: 'Ada' },
			lines: [
				{ id: 'l2', speaker: 'a', startedAt: 20, endedAt: 25 },
				{ id: 'l1', speaker: 'a', startedAt: 10, endedAt: 15 }
			]
		};
		const storyteller: RecordingListing = {
			...base,
			names: { s: 'Sam' },
			lines: [
				{ id: 'l1', speaker: 'a', startedAt: 10, endedAt: 15 },
				{ id: 'l0', speaker: 's', startedAt: 5, endedAt: 8 }
			],
			timeline: true
		};
		const both = mergeListings([player, storyteller])!;
		expect(both.lines.map((line) => line.id)).toEqual(['l0', 'l1', 'l2']);
		expect(both.names).toEqual({ a: 'Ada', s: 'Sam' });
		expect(both.timeline).toBe(true);
		expect(both.owner).toBeUndefined();
		expect(mergeListings([])).toBeUndefined();
	});
});
