/**
 * How a device's connection is holding up in a call, and what to go without so voices stay on
 * time. Pure decisions from the browser's own counts (WebRTC getStats), read every SAMPLE_MS by
 * features/voice/call-watch.svelte.ts.
 *
 * A connection too slow for what it carries doesn't lose much: it queues, so everything, voices
 * too, arrives later and later. On a 120 kbps upload, enlarging a face made the round trip grow
 * from 150 ms to over 1,800 (measured in Chromium, 2026-12-24). So the sign to act on is the
 * round trip growing past its own best, before anything is lost.
 */

/** How often the counts are read. */
export const SAMPLE_MS = 2000;

/** One look at the connection. A part the browser doesn't give, or nothing arrived for, is left out. */
export interface CallSample {
	/** The trip to the call service and back, in ms. */
	rtt?: number;
	/** The share of this device's voice and pictures the call service missed, 0 to 1. */
	lostOut?: number;
	/** The share of what others sent that never came, 0 to 1. */
	lostIn?: number;
	/** The share of the voices heard that the browser had to make up, 0 to 1. */
	hidden?: number;
	/** How long voices wait here before they play, to come out evenly, in ms. */
	wait?: number;
}

/**
 * About how late people hear each other, in ms: half a trip from the one talking to the call
 * service, half a trip from there, and the wait before it plays. The other person's half isn't
 * known here, so it is taken to be like this device's.
 */
export const latencyOf = ({ rtt, wait = 0 }: CallSample): number | undefined =>
	rtt === undefined ? undefined : Math.round(rtt + wait);

/** A trip this much longer than the connection's best is things waiting in line. */
export const QUEUE_MS = 250;
/** Past this, voices break up. */
export const LOST = 0.1;

/** Which way is too slow now, if either. */
export type Strain = 'upload' | 'download';

/** What `sample` says is too slow, given the `best` round trip on this connection. */
export function strainOf(sample: CallSample, best: number | undefined): Strain | undefined {
	const { rtt, lostOut = 0, lostIn = 0, hidden = 0 } = sample;
	if (lostOut > LOST) return 'upload';
	if (lostIn > LOST || hidden > LOST) return 'download';
	// The trip there and back can't say which way waits. Sending is the slower way on most home
	// and mobile connections, so what this device sends goes first (`shed`).
	if (rtt !== undefined && best !== undefined && rtt - best > QUEUE_MS) return 'upload';
	return undefined;
}

/**
 * What a device goes without, least missed first:
 * - `large`: its own large picture, which only whoever enlarged it sees. The room stops it once
 *   told this device is slow (`voice-slow`).
 * - `camera`: its own camera.
 * - `others`: everyone else's cameras.
 */
export type Saving = 'large' | 'camera' | 'others';

const ORDER: Record<Strain, readonly Saving[]> = {
	upload: ['large', 'camera', 'others'],
	download: ['others', 'large', 'camera']
};

/** Strained this long before anything goes, so one slow moment changes nothing. */
export const ACT_MS = 4000;
/** And this long before a camera goes, which people notice. */
export const CAMERA_MS = 10_000;
/** Time for the line to empty before the next thing goes: about 5 to 10 s, measured. */
export const SETTLE_MS = 8000;
/** Fine this long before something comes back. */
export const BACK_MS = 30_000;
/** The longest wait, once coming back has made it slow again a few times. */
export const MAX_BACK_MS = 300_000;
/** Fine this long, and going without nothing, before it stops being called slow. */
export const CLEAR_MS = 10_000;
/** Slow again this soon after something came back: it was that. */
const TOO_SOON_MS = 20_000;

export interface CallHealth {
	/** The shortest round trip on this connection, in ms. */
	best?: number;
	strain?: Strain;
	/** Since when it has been strained, or fine. */
	since: number;
	/** What this device goes without, in the order it went. */
	saving: readonly Saving[];
	/** When `saving` last changed, and what came back then, if that was it. */
	changed?: number;
	cameBack?: Saving;
	/** How long it must be fine before something comes back. */
	backAfter: number;
	/** Bad enough, for long enough, to tell people. */
	slow: boolean;
}

/** A new connection (joining again): its best trip is its own, and what was gone stays gone. */
export function reconnected(health: CallHealth, now: number): CallHealth {
	return { ...health, best: undefined, strain: undefined, since: now };
}

export const newHealth = (now: number): CallHealth => ({
	since: now,
	saving: [],
	backAfter: BACK_MS,
	slow: false
});

/** `health` after `sample` at `now`; `using` is what is being sent or received that could go. */
export function nextHealth(
	health: CallHealth,
	sample: CallSample,
	using: readonly Saving[],
	now: number
): CallHealth {
	const best =
		sample.rtt === undefined ? health.best : Math.min(sample.rtt, health.best ?? sample.rtt);
	const strain = strainOf(sample, best);
	const since = !strain === !health.strain ? health.since : now;
	const lasted = now - since;
	const slow = strain
		? health.slow || lasted >= ACT_MS
		: health.slow && (health.saving.length > 0 || lasted < CLEAR_MS);
	const next: CallHealth = { ...health, best, strain, since, slow };
	const sinceChange = now - (health.changed ?? -Infinity);
	if (strain) {
		if (sinceChange < SETTLE_MS) return next;
		// Slow again right after something came back: that goes, whichever way is slow.
		const again = since - (health.changed ?? -Infinity) < TOO_SOON_MS ? health.cameBack : undefined;
		const order = again ? [again, ...ORDER[strain]] : ORDER[strain];
		const goes = order.find((one) => using.includes(one) && !health.saving.includes(one));
		if (!goes || lasted < (goes === 'large' ? ACT_MS : CAMERA_MS)) return next;
		const backAfter =
			goes === again ? Math.min(MAX_BACK_MS, health.backAfter * 2) : health.backAfter;
		return {
			...next,
			saving: [...health.saving, goes],
			changed: now,
			cameBack: undefined,
			backAfter
		};
	}
	if (!health.saving.length || lasted < health.backAfter || sinceChange < health.backAfter)
		return next;
	// The first camera to go comes back first: the line kept growing without it, so it may not have
	// been the cause. The large picture comes last, once the connection isn't slow at all.
	const back = health.saving.find((one) => one !== 'large') ?? 'large';
	const saving = health.saving.filter((one) => one !== back);
	return { ...next, saving, changed: now, cameBack: back };
}

/** The browser's counts since the connection began, as `readCounts` takes them from getStats. */
export interface CallCounts {
	rtt?: number;
	/** The call service's last report on each thing sent: when it came, and the share it missed. */
	reports: Record<string, { at: number; lost: number }>;
	received: number;
	lost: number;
	/** Of the voices played: every sample, and those made up while someone was talking. */
	heard: number;
	madeUp: number;
	/** Seconds all the samples that played had waited, added up, and how many those were. */
	waited: number;
	played: number;
}

/** One entry of getStats (w3.org/TR/webrtc-stats), whose fields a browser may leave out. */
export type StatsEntry = { type: string; id: string; timestamp: number } & Record<string, unknown>;

const count = (value: unknown): number => (typeof value === 'number' ? value : 0);

/** The counts this app goes by, out of everything getStats says. */
export function readCounts(entries: Iterable<StatsEntry>): CallCounts {
	const counts: CallCounts = {
		reports: {},
		received: 0,
		lost: 0,
		heard: 0,
		madeUp: 0,
		waited: 0,
		played: 0
	};
	for (const entry of entries) {
		if (entry.type === 'candidate-pair' && entry.nominated === true) {
			if (typeof entry.currentRoundTripTime === 'number')
				counts.rtt = entry.currentRoundTripTime * 1000;
		} else if (entry.type === 'remote-inbound-rtp') {
			counts.reports[entry.id] = { at: entry.timestamp, lost: count(entry.fractionLost) };
		} else if (entry.type === 'inbound-rtp') {
			counts.received += count(entry.packetsReceived);
			counts.lost += count(entry.packetsLost);
			if (entry.kind !== 'audio') continue;
			counts.heard += count(entry.totalSamplesReceived);
			// Silence filled in while nobody talks is not a voice breaking up.
			counts.madeUp += count(entry.concealedSamples) - count(entry.silentConcealedSamples);
			counts.waited += count(entry.jitterBufferDelay);
			counts.played += count(entry.jitterBufferEmittedCount);
		}
	}
	return counts;
}

/** Fewer packets than this in one look say nothing of the connection. */
const ENOUGH = 20;

/** What happened between two readings. A track that went meanwhile takes its counts with it. */
export function sampleOf(now: CallCounts, before: CallCounts): CallSample {
	const received = now.received - before.received;
	const lost = Math.max(0, now.lost - before.lost);
	const heard = now.heard - before.heard;
	const played = now.played - before.played;
	const waited = now.waited - before.waited;
	// A camera that is off keeps its last report, which says nothing of now.
	const reported = Object.entries(now.reports)
		.filter(([id, { at }]) => at !== before.reports[id]?.at)
		.map(([, report]) => report.lost);
	return {
		...(now.rtt !== undefined && { rtt: now.rtt }),
		...(reported.length > 0 && { lostOut: Math.max(...reported) }),
		...(played > 0 && waited >= 0 && { wait: (waited / played) * 1000 }),
		...(received >= ENOUGH && { lostIn: lost / (received + lost) }),
		...(received >= ENOUGH &&
			heard > 0 && { hidden: Math.max(0, now.madeUp - before.madeUp) / heard })
	};
}
