/**
 * Limits that keep online play's voice and video calls from costing money by surprise (spike,
 * see room-voice.ts). Cloudflare Realtime bills what its SFU and TURN servers send to devices:
 * the first 1,000 GB a month are free for the whole account, then $0.05 a GB
 * (developers.cloudflare.com/realtime/sfu/platform/pricing/). Cloudflare can only email about
 * spend; nothing on its side stops Realtime at a limit, so the room does.
 *
 * Two guards: each room's call takes a set number of watchers (spectators, who have no seat),
 * while the Storyteller and everyone with a seat always get in; and the whole account's
 * Realtime data this month (measured by Cloudflare, read by the Worker) first turns cameras
 * off for everyone and then ends calls before the free allowance runs out.
 */

/** Data one month of Realtime includes for free, in GB (SFU and TURN share it). */
export const FREE_GB_PER_MONTH = 1000;

export interface VoiceLimits {
	/** Spectators one room's call takes; the next one is told it is full. Seats never count. */
	watchers: number;
	/** Account-wide GB this month at which cameras stop being sent; voice carries on. */
	audioOnlyGb: number;
	/** Account-wide GB this month at which calls end and no new ones start. */
	stopGb: number;
}

/**
 * The limits when the Worker sets none. 100 watchers: each one only receives, and costs what
 * it receives (a two-hour game of 12 speakers: about 0.35 GB voice, 3.4 GB with cameras). Video is about nine tenths of the data
 * (13 people for 2 hours: about 4.5 GB voice, 40 GB video), so it goes first, well before the
 * free allowance, and calls stop with room to spare for data Cloudflare hasn't counted yet.
 */
export const DEFAULT_VOICE_LIMITS: VoiceLimits = {
	watchers: 100,
	audioOnlyGb: FREE_GB_PER_MONTH - 200,
	stopGb: FREE_GB_PER_MONTH - 50
};

/** How the account's Realtime use stands against the limits. */
export type BudgetLevel = 'ok' | 'audio-only' | 'stop';

export function budgetLevel(usedGb: number | undefined, limits: VoiceLimits): BudgetLevel {
	// Unknown use (no token, or Cloudflare didn't answer) doesn't stop calls: the room limit
	// still holds, and the account's budget email still comes.
	if (usedGb === undefined) return 'ok';
	if (usedGb >= limits.stopGb) return 'stop';
	if (usedGb >= limits.audioOnlyGb) return 'audio-only';
	return 'ok';
}

/** Whether one more watcher fits in a room's call that has `watchers` in it now. */
export function hasRoomToWatch(watchers: number, limits: VoiceLimits): boolean {
	return watchers < limits.watchers;
}

/**
 * The limits from the Worker's settings: whole numbers above zero replace the defaults, and
 * anything else is ignored. `stopGb` never falls below `audioOnlyGb`.
 */
export function voiceLimitsFrom(settings: {
	watchers?: string;
	audioOnlyGb?: string;
	stopGb?: string;
}): VoiceLimits {
	const read = (value: string | undefined, fallback: number) => {
		const n = Number(value);
		return value !== undefined && value.trim() !== '' && Number.isFinite(n) && n > 0 ? n : fallback;
	};
	const watchers = Math.floor(read(settings.watchers, DEFAULT_VOICE_LIMITS.watchers));
	const audioOnlyGb = read(settings.audioOnlyGb, DEFAULT_VOICE_LIMITS.audioOnlyGb);
	const stopGb = Math.max(audioOnlyGb, read(settings.stopGb, DEFAULT_VOICE_LIMITS.stopGb));
	return { watchers: Math.max(1, watchers), audioOnlyGb, stopGb };
}

/** The first moment of `now`'s calendar month in UTC, where the month's use is counted from. */
export function monthStart(now: Date): Date {
	return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1));
}

/** What a GB past the free ones costs, in US dollars (see the top of this file). */
export const PRICE_PER_GB = 0.05;

/** What `gb` in one month costs, in US dollars. */
export function costOfGb(gb: number): number {
	return Math.max(0, gb - FREE_GB_PER_MONTH) * PRICE_PER_GB;
}

/** The month's use at its end if the rest of it goes as it has so far. */
export function monthForecastGb(usedGb: number, now: Date): number {
	const start = monthStart(now).getTime();
	const end = Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + 1, 1);
	// A first day counted whole, so one early call never promises a huge month.
	const passed = Math.max(now.getTime() - start, 24 * 60 * 60 * 1000);
	return (usedGb * (end - start)) / passed;
}

/** Bytes to GB the way Cloudflare bills them (10^9). */
export function gbOf(bytes: number): number {
	return bytes / 1e9;
}
