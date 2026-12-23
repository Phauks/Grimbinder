import { describe, expect, it } from 'vitest';
import {
	byRecording,
	keep,
	KEPT_RECORDINGS_FORMAT,
	KEPT_RECORDINGS_MAX,
	parseKept
} from './kept.ts';
import { RECORDING_DAYS } from './recording.ts';

const hex = (n: number) => n.toString(16).padStart(64, '0');
const DAY = 86_400_000;

describe('recordings kept on a device', () => {
	it('remembers a recording once, newest first, keeping when it first heard of it', () => {
		const first = keep([], { id: hex(1), key: hex(2) }, 1000);
		const second = keep(first.recordings, { id: hex(3), key: hex(4) }, 2000);
		const again = keep(second.recordings, { id: hex(1), key: hex(2) }, 3000);
		expect(again.recordings.map((kept) => [kept.id, kept.at])).toEqual([
			[hex(1), 1000],
			[hex(3), 2000]
		]);
		expect(again.format).toBe(KEPT_RECORDINGS_FORMAT);
	});

	it('keeps a second key for the same recording, so a Storyteller who handed over keeps both', () => {
		const first = keep([], { id: hex(1), key: hex(2) }, 1000);
		const both = keep(first.recordings, { id: hex(1), key: hex(3) }, 2000);
		expect(both.recordings.map((kept) => kept.key)).toEqual([hex(3), hex(2)]);
		expect(byRecording(both.recordings)).toEqual([
			{ id: hex(1), keys: [hex(3), hex(2)], at: 1000 }
		]);
	});

	it('keeps at most the newest few', () => {
		let list = keep([], { id: hex(1), key: hex(1) }, 0).recordings;
		for (let i = 2; i <= KEPT_RECORDINGS_MAX + 5; i++)
			list = keep(list, { id: hex(i), key: hex(i) }, i).recordings;
		expect(list).toHaveLength(KEPT_RECORDINGS_MAX);
		expect(list[0].id).toBe(hex(KEPT_RECORDINGS_MAX + 5));
	});

	it('forgets expired recordings, damaged entries and other formats', () => {
		const stored = {
			format: KEPT_RECORDINGS_FORMAT,
			recordings: [
				{ id: hex(1), key: hex(1), at: 0 },
				{ id: hex(2), key: hex(2), at: RECORDING_DAYS * DAY },
				{ id: 'nope', key: hex(3), at: RECORDING_DAYS * DAY }
			]
		};
		expect(parseKept(stored, RECORDING_DAYS * DAY + DAY).map((kept) => kept.id)).toEqual([hex(2)]);
		expect(parseKept({ ...stored, format: 0 }, 0)).toEqual([]);
		expect(parseKept(null, 0)).toEqual([]);
	});
});
