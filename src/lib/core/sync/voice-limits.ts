/**
 * Limits that keep online play's voice and video calls from costing money by surprise (spike,
 * see room-voice.ts). Cloudflare Realtime bills what its SFU and TURN servers send to devices:
 * the first 1,000 GB a month are free for the whole account, then $0.05 a GB
 * (developers.cloudflare.com/realtime/sfu/platform/pricing/). Cloudflare can only email about
 * spend; nothing on its side stops Realtime at a limit, so the room does.
 *
 * Two guards: each room takes a set number of devices into its call, and the whole account's
 * Realtime data this month (measured by Cloudflare, read by the Worker) first turns cameras
 * off for everyone and then ends calls before the free allowance runs out.
 */

/** Data one month of Realtime includes for free, in GB (SFU and TURN share it). */
export const FREE_GB_PER_MONTH = 1000;

export interface VoiceLimits {
	/** Devices one room's call takes; the next one is told the call is full. */
	callers: number;
	/** Account-wide GB this month at which cameras stop being sent; voice carries on. */
	audioOnlyGb: number;
	/** Account-wide GB this month at which calls end and no new ones start. */
	stopGb: number;
}

/**
 * The limits when the Worker sets none. 24 callers: the most seats a game has (15 players and
 * 5 Travellers), the Storyteller, and a few more. Video is about nine tenths of the data
 * (13 people for 2 hours: about 4.5 GB voice, 40 GB video), so it goes first, well before the
 * free allowance, and calls stop with room to spare for data Cloudflare hasn't counted yet.
 */
export const DEFAULT_VOICE_LIMITS: VoiceLimits = {
	callers: 24,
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

/** Whether one more device fits in a room's call that has `callers` in it now. */
export function hasRoom(callers: number, limits: VoiceLimits): boolean {
	return callers < limits.callers;
}

/**
 * The limits from the Worker's settings: whole numbers above zero replace the defaults, and
 * anything else is ignored. `stopGb` never falls below `audioOnlyGb`.
 */
export function voiceLimitsFrom(settings: {
	callers?: string;
	audioOnlyGb?: string;
	stopGb?: string;
}): VoiceLimits {
	const read = (value: string | undefined, fallback: number) => {
		const n = Number(value);
		return value !== undefined && value.trim() !== '' && Number.isFinite(n) && n > 0 ? n : fallback;
	};
	const callers = Math.floor(read(settings.callers, DEFAULT_VOICE_LIMITS.callers));
	const audioOnlyGb = read(settings.audioOnlyGb, DEFAULT_VOICE_LIMITS.audioOnlyGb);
	const stopGb = Math.max(audioOnlyGb, read(settings.stopGb, DEFAULT_VOICE_LIMITS.stopGb));
	return { callers: Math.max(1, callers), audioOnlyGb, stopGb };
}

/** The first moment of `now`'s calendar month in UTC, where the month's use is counted from. */
export function monthStart(now: Date): Date {
	return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1));
}

/** Bytes to GB the way Cloudflare bills them (10^9). */
export function gbOf(bytes: number): number {
	return bytes / 1e9;
}
