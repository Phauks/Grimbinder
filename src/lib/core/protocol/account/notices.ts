/**
 * What admins decided that a person is told about in the app (the Dec 22 admin review): their own
 * account was acted on, or a report they sent was answered. Kept with the account until they
 * press Done, but for the suspension itself, which stays as long as it lasts. Two about a free trial
 * come from no admin.
 */
import type { PlanOffer } from '#lib/core/payments/payment-provider.ts';
import type { ReportRule } from '#lib/core/protocol/reports/report-rules.ts';

/** While it lasts, the account sends no messages, joins no calls and no public games. */
export interface Suspension {
	/** When it ends by itself; null for one with no end. */
	until: number | null;
	rule: ReportRule;
	/** What happened, in an admin's words to them. */
	reason: string;
	at: number;
}

/** What an admin did that its account hears of here; a deleted account can only be emailed. */
export const TOLD_ACTIONS = [
	'suspend',
	'lift',
	'clear-profile',
	'remove-username',
	'delete-message',
	'delete-recording',
	'end-stream',
	'delete-post',
	'put-back',
	// A Workshop item; its page shows it again (worker/workshop-routes.ts).
	'hide-item',
	'end-listing',
	'close-room',
	'give-pro',
	'take-pro',
	'rename-group',
	'delete-group',
	'keep-group'
] as const;
export type ToldAction = (typeof TOLD_ACTIONS)[number];

export type NewNotice =
	| {
			at: number;
			action: ToldAction;
			rule?: ReportRule;
			reason?: string;
			/** With `suspend` and `give-pro`; null for no end, absent on a gift that waits. */
			until?: number | null;
			/** With `give-pro` and `take-pro`: the player group whose license it is. */
			group?: string;
			/** With the same two: the friend who bought it, '' once their account is gone. */
			from?: string;
			/** With `from`: it is a place on their plan rather than a gift. */
			shared?: true;
			/** With `from` '': Pro for supporting the app once. */
			support?: true;
			/** With a gift: how many months of Pro it is. */
			months?: number;
			/** With a gift: what the friend wrote with it. */
			message?: string;
			/** With `give-pro`: from a code they used, whose Pro waited until now. */
			fromCode?: true;
			/** Someone's report led to it; never whose. Absent when the admins found it themselves. */
			reported?: true;
	  }
	/** A report they sent: whether it led to anything, never what was done to someone else. */
	| { at: number; report: number; acted: boolean }
	/** Their free trial of Pro is about to be paid for (core/payments/trials.ts). */
	| ({ at: number; trial: 'ends'; until: number } & Pick<
			PlanOffer,
			'amount' | 'currency' | 'every'
	  >)
	/** Their card or email address had a trial before, so the one they started has ended. */
	| { at: number; trial: 'used' }
	/** Reports hid a post or reply of theirs in the forum (`REPORTS_TO_HIDE`): its post's number. */
	| { at: number; hidden: number }
	/**
	 * A picture of theirs others can no longer see: the automatic check held it, or an admin
	 * removed it. `item` names the Workshop item it is on, when it is on one; `table` says it is
	 * from a Tabletop Simulator table, put online or opened in a room. `rule` is the one a removed
	 * picture broke, absent when it was removed before admins named it.
	 */
	| { at: number; picture: 'held' | 'removed'; item?: string; table?: true; rule?: ReportRule }
	/** A group they were in that an admin deleted, never why or whose fault. */
	| { at: number; closedGroup: string }
	/**
	 * An event they suggested, by its name; `added` is its id once it is on the Events page, and
	 * `edited` its id when an admin changed it and they are asked to approve that.
	 */
	| { at: number; event: string; added?: string; edited?: string };
export type AccountNotice = NewNotice & { id: number };

/** `POST` with `{ id }`: they read the notice, and it goes. */
export const NOTICE_SEEN_API = '/api/account/notice-seen';
