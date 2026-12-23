/**
 * The call data sent each day, for the Usage tab of the admins' Server page. Cloudflare keeps
 * its own figures for 32 days, so the server saves them every night and whenever an admin looks
 * (worker/call-days.ts). Answers 404 unless an admin asks.
 *
 *   POST /api/admin/call-days -> CallDays
 */
export const ADMIN_CALL_DAYS_API = '/api/admin/call-days';

export interface CallDay {
	/** `2026-12-23`, in UTC. */
	day: string;
	gb: number;
}

export interface CallDays {
	/** Oldest first; a day with no calls may be left out. */
	days: CallDay[];
}
