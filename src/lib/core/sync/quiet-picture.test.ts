import { describe, expect, it } from 'vitest';
import { isQuiet, QUIET_AFTER_MS, quietLimits, type OwnVoice } from './quiet-picture.ts';

const listening: OwnVoice = {
	carried: true,
	signing: false,
	micOn: true,
	measured: true,
	talkedAgo: undefined
};

describe('isQuiet', () => {
	it('is quiet until someone talks, and again a while after their last word', () => {
		expect(isQuiet(listening)).toBe(true);
		expect(isQuiet({ ...listening, talkedAgo: 0 })).toBe(false);
		expect(isQuiet({ ...listening, talkedAgo: QUIET_AFTER_MS - 1 })).toBe(false);
		expect(isQuiet({ ...listening, talkedAgo: QUIET_AFTER_MS })).toBe(true);
	});

	it('is quiet with the microphone off, even just after talking', () => {
		expect(isQuiet({ ...listening, micOn: false, talkedAgo: 0 })).toBe(true);
	});

	it('keeps the full picture of someone who signs, with the microphone on or off', () => {
		expect(isQuiet({ ...listening, signing: true })).toBe(false);
		expect(isQuiet({ ...listening, signing: true, micOn: false })).toBe(false);
	});

	it('keeps the full picture in a call with no voices, and when it cannot measure the microphone', () => {
		expect(isQuiet({ ...listening, carried: false, micOn: false })).toBe(false);
		expect(isQuiet({ ...listening, measured: false })).toBe(false);
	});
});

describe('quietLimits', () => {
	it('cuts the data to under a third and halves the pictures a second', () => {
		expect(quietLimits({ maxBitrate: 100_000, maxFramerate: 12 })).toEqual({
			maxBitrate: 30_000,
			maxFramerate: 6
		});
	});

	it('sets no limit where there was none, and never stops the picture', () => {
		expect(quietLimits({})).toEqual({});
		expect(quietLimits({ maxFramerate: 1 })).toEqual({ maxFramerate: 1 });
	});
});
