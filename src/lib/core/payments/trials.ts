/**
 * The free trial of Pro (Trevor, 2026-12-24: "make them attach a card for a free trial", and "a 1
 * or 2 day reminder notice on a 7 day trial"): a subscription whose first days cost nothing, and
 * which is then paid for unless they cancel. Each email address and each card gets one.
 */
export const TRIAL_DAYS = 7;
/** They hear of the first payment at least this long before it. */
export const TRIAL_REMIND_DAYS = 2;
/** At most this many start in a calendar month (UTC), unless the server's settings say another. */
export const TRIALS_A_MONTH = 100;

const DAY_MS = 24 * 60 * 60 * 1000;
/** How long the used-once record outlives its trial. The privacy page says so too. */
export const TRIAL_RECORD_MS = 365 * DAY_MS;

/** Whether the nightly job reminds them now, so that no night leaves less than the days promised. */
export const remindsNow = (firstPayment: number, now: number): boolean =>
	now < firstPayment && firstPayment - now < (TRIAL_REMIND_DAYS + 1) * DAY_MS;

export const trialEnds = (from: number): number => from + TRIAL_DAYS * DAY_MS;

/** The first moment of `now`'s calendar month. */
export const monthStart = (now: number): number => {
	const date = new Date(now);
	return Date.UTC(date.getUTCFullYear(), date.getUTCMonth());
};

/**
 * One mailbox, however its address is written: anything after a plus reaches the same one, and
 * Gmail passes over dots. Only for telling whether it had a trial, never for writing to.
 */
export function mailbox(email: string): string {
	const at = email.lastIndexOf('@');
	const host = email.slice(at + 1).toLowerCase();
	const name = email.slice(0, at).toLowerCase().split('+')[0];
	const gmail = host === 'gmail.com' || host === 'googlemail.com';
	return gmail ? `${name.replaceAll('.', '')}@gmail.com` : `${name}@${host}`;
}

/**
 * Whether an account may start one: `open`; `full` when this month's have all started; `used`
 * when it, its email address or its plan had one or has paid already.
 */
export type TrialOffer = 'open' | 'full' | 'used';

/** What someone said yes to, kept with their account. */
export interface TrialYes {
	at: number;
	plan: string;
	/** What it costs from the first payment, before tax, in the currency's smallest unit. */
	amount: number;
	currency: string;
	firstPayment: number;
}
