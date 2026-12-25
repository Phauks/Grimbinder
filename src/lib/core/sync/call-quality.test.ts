import { describe, expect, it } from 'vitest';
import {
	ACT_MS,
	BACK_MS,
	CAMERA_MS,
	CLEAR_MS,
	latencyOf,
	newHealth,
	nextHealth,
	readCounts,
	reconnected,
	SAMPLE_MS,
	sampleOf,
	SETTLE_MS,
	strainOf,
	type CallHealth,
	type CallSample,
	type Saving
} from './call-quality.ts';

const FINE: CallSample = { rtt: 60 };
const QUEUED: CallSample = { rtt: 900 };
const BREAKING: CallSample = { rtt: 60, hidden: 0.3 };

/** A device in a call, sending and receiving `has` except what it goes without. */
function device(has: readonly Saving[]) {
	let now = 0;
	let health: CallHealth = newHealth(0);
	return {
		get health() {
			return health;
		},
		/** `sample` over and over, for `ms`. */
		during(ms: number, sample: CallSample) {
			for (const end = now + ms; now < end;) {
				now += SAMPLE_MS;
				const using = has.filter((one) => !health.saving.includes(one));
				health = nextHealth(health, sample, using, now);
			}
			return health;
		},
		reconnect: () => (health = reconnected(health, now))
	};
}

describe('which way is too slow', () => {
	it('is sending when the round trip grows past its best', () => {
		expect(strainOf({ rtt: 200 }, 60)).toBeUndefined();
		expect(strainOf({ rtt: 400 }, 60)).toBe('upload');
		// Far away, but steady: a long trip alone is not a slow connection.
		expect(strainOf({ rtt: 400 }, 380)).toBeUndefined();
	});

	it('is whichever way loses, and nothing with no counts', () => {
		expect(strainOf({ lostOut: 0.2 }, 60)).toBe('upload');
		expect(strainOf({ lostIn: 0.2 }, 60)).toBe('download');
		expect(strainOf({ hidden: 0.2 }, 60)).toBe('download');
		expect(strainOf({}, undefined)).toBeUndefined();
	});
});

describe('what a slow device goes without', () => {
	it('is nothing for one slow moment', () => {
		const one = device(['large', 'camera']);
		one.during(10_000, FINE);
		expect(one.during(SAMPLE_MS, QUEUED)).toMatchObject({ saving: [], slow: false });
		expect(one.during(10_000, FINE)).toMatchObject({ saving: [], slow: false });
	});

	it('is its large picture first, then its camera, then the others', () => {
		const one = device(['others', 'camera', 'large']);
		one.during(10_000, FINE);
		one.during(ACT_MS + SAMPLE_MS, QUEUED);
		expect(one.health).toMatchObject({ saving: ['large'], slow: true });
		one.during(SETTLE_MS, QUEUED);
		expect(one.health.saving).toEqual(['large', 'camera']);
		one.during(SETTLE_MS, QUEUED);
		expect(one.health.saving).toEqual(['large', 'camera', 'others']);
	});

	it('waits longer before a camera goes than before the large picture does', () => {
		const one = device(['camera']);
		one.during(10_000, FINE);
		expect(one.during(CAMERA_MS, QUEUED)).toMatchObject({ saving: [], slow: true });
		expect(one.during(SAMPLE_MS, QUEUED).saving).toEqual(['camera']);
	});

	it('is the others first when what comes in breaks up', () => {
		const one = device(['large', 'camera', 'others']);
		one.during(CAMERA_MS + SAMPLE_MS, BREAKING);
		expect(one.health.saving).toEqual(['others']);
	});

	it('comes back once it has been fine a while, the large picture last', () => {
		const one = device(['large', 'camera']);
		one.during(10_000, FINE);
		one.during(ACT_MS + SAMPLE_MS + SETTLE_MS, QUEUED);
		expect(one.health.saving).toEqual(['large', 'camera']);
		one.during(BACK_MS + SAMPLE_MS, FINE);
		expect(one.health).toMatchObject({ saving: ['large'], slow: true });
		one.during(BACK_MS + SAMPLE_MS, FINE);
		expect(one.health).toMatchObject({ saving: [], slow: false });
	});

	it('goes again when it was the cause, and stays away twice as long', () => {
		const one = device(['camera', 'others']);
		one.during(10_000, FINE);
		one.during(CAMERA_MS + SAMPLE_MS + SETTLE_MS, QUEUED);
		expect(one.health.saving).toEqual(['camera', 'others']);
		// The camera was not the cause; the others' cameras were.
		one.during(BACK_MS + SAMPLE_MS, FINE);
		expect(one.health.saving).toEqual(['others']);
		one.during(BACK_MS, FINE);
		expect(one.health.saving).toEqual([]);
		one.during(CAMERA_MS + SAMPLE_MS, QUEUED);
		expect(one.health).toMatchObject({ saving: ['others'], backAfter: BACK_MS * 2 });
	});

	it('stays gone after joining again, measured against the new connection', () => {
		const one = device(['camera']);
		one.during(10_000, FINE);
		one.during(CAMERA_MS + SAMPLE_MS, QUEUED);
		one.reconnect();
		expect(one.during(SAMPLE_MS, QUEUED)).toMatchObject({
			saving: ['camera'],
			slow: true,
			best: 900
		});
	});

	it('is called slow with nothing to go without, until it is fine', () => {
		const one = device([]);
		one.during(10_000, FINE);
		expect(one.during(ACT_MS + SAMPLE_MS, QUEUED).slow).toBe(true);
		expect(one.during(CLEAR_MS + SAMPLE_MS, FINE).slow).toBe(false);
	});
});

describe('the browser’s counts', () => {
	const entry = (type: string, id: string, timestamp: number, more = {}) => ({
		type,
		id,
		timestamp,
		...more
	});
	const reading = (at: number, more: { received: number; lost: number; madeUp: number }) =>
		readCounts([
			entry('candidate-pair', 'old', at, { nominated: false, currentRoundTripTime: 9 }),
			entry('candidate-pair', 'pair', at, { nominated: true, currentRoundTripTime: 0.08 }),
			entry('inbound-rtp', 'voice', at, {
				kind: 'audio',
				packetsReceived: more.received,
				packetsLost: more.lost,
				totalSamplesReceived: at * 48,
				concealedSamples: more.madeUp + 5000,
				silentConcealedSamples: 5000
			}),
			entry('remote-inbound-rtp', 'camera', Math.min(at, 2000), { fractionLost: 0.5 })
		]);

	it('become what happened since the last look', () => {
		const before = reading(1000, { received: 50, lost: 0, madeUp: 0 });
		const now = reading(2000, { received: 140, lost: 10, madeUp: 4800 });
		expect(sampleOf(now, before)).toEqual({ rtt: 80, lostOut: 0.5, lostIn: 0.1, hidden: 0.1 });
	});

	it('say how late voices are: the trip, and the wait before they play', () => {
		const voices = (waited: number, played: number) =>
			readCounts([
				entry('candidate-pair', 'pair', 0, { nominated: true, currentRoundTripTime: 0.08 }),
				entry('inbound-rtp', 'voice', 0, {
					kind: 'audio',
					jitterBufferDelay: waited,
					jitterBufferEmittedCount: played
				})
			]);
		// 96,000 samples that waited 60 ms each.
		const sample = sampleOf(voices(10 + 5760, 1000 + 96_000), voices(10, 1000));
		expect(sample).toEqual({ rtt: 80, wait: 60 });
		expect(latencyOf(sample)).toBe(140);
		expect(latencyOf({ rtt: 80 })).toBe(80);
		expect(latencyOf({ wait: 60 })).toBeUndefined();
	});

	it('leave out a report from before, as a camera that is off keeps its last', () => {
		const before = reading(3000, { received: 0, lost: 0, madeUp: 0 });
		const now = reading(5000, { received: 100, lost: 0, madeUp: 0 });
		expect(sampleOf(now, before)).toEqual({ rtt: 80, lostIn: 0, hidden: 0 });
	});

	it('say nothing of loss when hardly anything came', () => {
		const before = reading(3000, { received: 100, lost: 0, madeUp: 0 });
		// Someone left, and their counts went with them.
		const now = reading(5000, { received: 10, lost: 0, madeUp: 0 });
		expect(sampleOf(now, before)).toEqual({ rtt: 80 });
	});
});
