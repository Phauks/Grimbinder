import { describe, expect, it } from 'vitest';
import {
	fastestFramerate,
	pacedLimits,
	paceOf,
	QUIET_AFTER_MS,
	type OwnVoice
} from './quiet-picture.ts';

const listening: OwnVoice = {
	carried: true,
	signing: false,
	micOn: true,
	measured: true,
	talkedAgo: undefined
};

describe('paceOf', () => {
	it('is quiet until someone talks, and again a while after their last word', () => {
		expect(paceOf(listening)).toBe('quiet');
		expect(paceOf({ ...listening, talkedAgo: 0 })).toBe('talking');
		expect(paceOf({ ...listening, talkedAgo: QUIET_AFTER_MS - 1 })).toBe('talking');
		expect(paceOf({ ...listening, talkedAgo: QUIET_AFTER_MS })).toBe('quiet');
	});

	it('is quiet with the microphone off, even just after talking', () => {
		expect(paceOf({ ...listening, micOn: false, talkedAgo: 0 })).toBe('quiet');
	});

	it('sends someone who signs as talking, with the microphone on or off', () => {
		expect(paceOf({ ...listening, signing: true })).toBe('talking');
		expect(paceOf({ ...listening, signing: true, micOn: false })).toBe('talking');
		expect(paceOf({ ...listening, signing: true, carried: false })).toBe('talking');
	});

	it('stays steady in a call with no voices, and when it cannot measure the microphone', () => {
		expect(paceOf({ ...listening, carried: false, micOn: false })).toBe('steady');
		expect(paceOf({ ...listening, measured: false })).toBe('steady');
	});
});

describe('pacedLimits', () => {
	const steady = { maxBitrate: 50_000, maxFramerate: 12 };

	it('cuts the data by two fifths and halves the pictures a second while quiet', () => {
		expect(pacedLimits(steady, 'quiet')).toEqual({ maxBitrate: 30_000, maxFramerate: 6 });
	});

	it('doubles the pictures a second while talking, with two fifths more data', () => {
		expect(pacedLimits(steady, 'talking')).toEqual({ maxBitrate: 70_000, maxFramerate: 24 });
		expect(fastestFramerate(steady.maxFramerate)).toBe(24);
	});

	it('leaves the steady picture as it is', () => {
		expect(pacedLimits(steady, 'steady')).toEqual(steady);
	});

	it('sets no limit where there was none, and never stops the picture', () => {
		expect(pacedLimits({}, 'talking')).toEqual({});
		expect(pacedLimits({ maxFramerate: 1 }, 'quiet')).toEqual({ maxFramerate: 1 });
	});
});
