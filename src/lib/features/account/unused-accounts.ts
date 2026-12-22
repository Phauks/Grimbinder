/**
 * An account nobody uses is deleted (Trevor, 2026-12-22, from the GDPR review: personal data
 * needs an end date): two years after it was last used, and only after an email said so a
 * month before. The nightly job (worker/time-limits.ts) looks at each account once in
 * `SWEEP_DAYS`, so its second look at a warned account is the day to delete it.
 */
export const UNUSED_YEARS = 2;
/** Days between looks at one account, and so between the email and the deletion. */
export const SWEEP_DAYS = 30;

const DAY_MS = 24 * 60 * 60 * 1000;
const UNUSED_MS = UNUSED_YEARS * 365 * DAY_MS;
/** A day less than SWEEP_DAYS: the nightly job doesn't start at the same second every night. */
const WARNED_MS = (SWEEP_DAYS - 1) * DAY_MS;

/** When an account was last used, and when it was last told it will go; using it clears that. */
export interface AccountUse {
	usedAt: number;
	warnedAt: number | null;
}

export function unusedStep(use: AccountUse, now: number): 'keep' | 'warn' | 'delete' {
	if (now - use.usedAt < UNUSED_MS) return 'keep';
	if (use.warnedAt === null) return 'warn';
	return now - use.warnedAt >= WARNED_MS ? 'delete' : 'keep';
}

/** Whether tonight is `id`'s night: each account has one in every SWEEP_DAYS. */
export function sweptTonight(id: string, now: number): boolean {
	let sum = 0;
	for (const char of id) sum = (sum * 31 + char.charCodeAt(0)) % SWEEP_DAYS;
	return sum === Math.floor(now / DAY_MS) % SWEEP_DAYS;
}
