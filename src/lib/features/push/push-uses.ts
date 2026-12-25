/**
 * What this device's one push subscription is for, by account: several can be signed in on it
 * (Trevor, 2026-12-23), and each keeps its own notifications while another is in use. So the
 * subscription goes only once no account here wants it (push-others.ts).
 */

const PUSH_USES = [
	'call-town',
	'slow-games',
	'invites',
	'groups',
	'messages',
	'scheduled',
	'alerts',
	'rulings'
] as const;
export type PushUse = (typeof PUSH_USES)[number];

/** The uses that are the account's: signing out of it ends them. */
export const ACCOUNT_USES: readonly PushUse[] = [
	'invites',
	'groups',
	'messages',
	'scheduled',
	'alerts',
	'rulings'
];

export const USES_KEY = 'grim-games:push-uses';

const isUse = (use: unknown): use is PushUse => PUSH_USES.includes(use as PushUse);

/**
 * The uses stored on this device. Before game invites (plan F8) nothing was stored, and a
 * subscription meant Back to town was on, so one found then counts as that.
 */
export function parsePushUses(raw: unknown, subscribed: boolean): PushUse[] {
	if (!Array.isArray(raw)) return subscribed ? ['call-town'] : [];
	return raw.filter(isUse);
}
