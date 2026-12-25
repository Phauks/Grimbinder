/**
 * What the two plans are (Trevor, 2026-12-22: "Free Forever tier and the paid tier $5", and
 * "free or pro" for their names). Everything the app does stays free; Pro adds what costs money
 * for each person who uses it.
 */

/**
 * Whether everyone sees the Plans page. Only admins do until everything it promises works
 * (HD in calls, recording, the Helper, the larger storage and the mark on a profile) and payments
 * are switched on.
 * Never false again once anyone has bought Pro: it also shows them where to cancel.
 */
export const PLANS_OPEN: boolean = false;

/** What Pro costs a month before tax, in cents: the same as the provider's own price. */
export const PRO_MONTH = { amount: 500, currency: 'USD' } as const;
/** And the plan four people share (shared-plan.ts). */
export const SHARED_MONTH = { amount: 1400, people: 4 } as const;

/**
 * The most bytes one account keeps, by plan (Trevor, 2026-12-22): its own pictures and sounds and
 * its items in the Workshop, in "one shared space for both" (worker/storage-room.ts).
 */
export const FILE_ROOM = { free: 300_000_000, pro: 5_000_000_000 } as const;

/** How often a Pro member may ask the Helper a month (core/helper/): at most about $0.65. */
export const HELPER_ASKS = 100;
/** And while a free trial runs (trials.ts), when nothing is paid yet. */
export const TRIAL_HELPER_ASKS = 10;
