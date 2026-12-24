import { describe, expect, it } from 'vitest';
import { heardVoices, loudnessBetween } from './heard-voices.ts';

describe('heardVoices', () => {
	it('reads the voices, by track, and nothing else', () => {
		const voice = { type: 'inbound-rtp', kind: 'audio', trackIdentifier: 'ann' };
		const heard = heardVoices([
			{ ...voice, totalAudioEnergy: 0.5, totalSamplesDuration: 10 },
			{ ...voice, trackIdentifier: 'no counts' },
			{ type: 'inbound-rtp', kind: 'video', trackIdentifier: 'camera' },
			{ type: 'outbound-rtp', kind: 'audio' }
		]);
		expect([...heard]).toEqual([['ann', { energy: 0.5, seconds: 10 }]]);
	});
});

describe('loudnessBetween', () => {
	it('is the root mean square of the time between two looks', () => {
		const before = { energy: 1, seconds: 10 };
		expect(loudnessBetween(before, { energy: 1.0025, seconds: 10.25 })).toBeCloseTo(0.1);
		expect(loudnessBetween(before, { energy: 1, seconds: 10.25 })).toBe(0);
	});

	it('is silence on the first look, or while nothing plays', () => {
		expect(loudnessBetween(undefined, { energy: 5, seconds: 10 })).toBe(0);
		expect(loudnessBetween({ energy: 5, seconds: 10 }, { energy: 5, seconds: 10 })).toBe(0);
	});
});
