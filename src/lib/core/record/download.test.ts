import { describe, expect, it } from 'vitest';
import { downloadParts, extensionFor, fileTime, safeName } from './download.ts';
import type { RecordingListing } from './recording.ts';

describe('a recording’s download', () => {
	it('names files by when they happened, so they sort in order', () => {
		expect(fileTime(5_000)).toBe('00-00-05');
		expect(fileTime(3_725_000)).toBe('01-02-05');
	});

	it('keeps names safe in any file system', () => {
		expect(safeName('Ada/Bo: "x"?')).toBe('Ada Bo x');
		expect(safeName(' \u0007 ')).toBe('Someone');
	});

	it('lists every voice, camera clip and the timeline', () => {
		const listing: RecordingListing = {
			id: 'r',
			startedAt: 1_000,
			names: { a: 'Ada' },
			lines: [{ id: 'l1', speaker: 'a', startedAt: 6_000, endedAt: 8_000 }],
			clips: [{ speaker: 'a', startedAt: 6_000, endedAt: 8_000 }],
			timeline: true,
			owner: true,
			all: true
		};
		expect(downloadParts(listing)).toEqual([
			{ path: '/lines/l1', name: 'voices/1 00-00-05 Ada' },
			{ path: '/clips/a/6000', name: 'cameras/1 00-00-05 Ada' },
			{ path: '/timeline', name: 'timeline' }
		]);
	});

	it('takes the extension from the file’s type', () => {
		expect(extensionFor('audio/webm;codecs=opus')).toBe('webm');
		expect(extensionFor('video/mp4')).toBe('mp4');
		expect(extensionFor('application/json')).toBe('json');
	});
});
