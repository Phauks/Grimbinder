/**
 * What an admin does about someone, each with the rule that was broken and what happened in words
 * for them (the Dec 22 admin review: "suspend, giving a reason, and an admin log"). Every route
 * answers 404 unless an admin account asks.
 *
 *   POST /api/admin/act  ActRequest or SiteActRequest -> ActDone, or what went wrong in words;
 *                        a deletion also takes a `code` of the second step, or answers CodeRequired
 *   POST /api/admin/log  {}         -> AdminLog
 */
import { GIVEN_DAYS, MAX_GROUP_LICENSES, type GivenDays } from '#lib/core/payments/given-plan.ts';
import { isLegacyAccountId, isWordAccountId } from '#lib/core/protocol/account/account-id.ts';
import { TOLD_ACTIONS } from '#lib/core/protocol/account/notices.ts';
import type { KeyScope } from '#lib/core/protocol/account/account-keys.ts';
import {
	normaliseGroupCode,
	normaliseGroupName
} from '#lib/core/protocol/groups/groups-protocol.ts';
import { isReportRule, type ReportRule } from '#lib/core/protocol/reports/report-rules.ts';
import type { ReportStatus } from '#lib/core/protocol/reports/reports-protocol.ts';
import { FORUM_CHAT, reportedPost } from '#lib/core/forum/forum.ts';
import { isItemId } from '#lib/core/workshop/workshop.ts';
import {
	parseMaintenanceRequest,
	type MaintenanceRequest
} from '#lib/core/maintenance/maintenance.ts';
import { normaliseRoomCode } from '#lib/core/sync/room-code.ts';

export const ADMIN_ACT_API = '/api/admin/act';
export const ADMIN_LOG_API = '/api/admin/log';

/** `nothing` closes a report that broke no rule. */
export const ADMIN_ACTIONS = [
	...TOLD_ACTIONS,
	'delete-account',
	// Undoes a deletion before it is erased (core/protocol/account/closing.ts); 'keep-group' too.
	'keep-account',
	// A player group's free Pro licenses; those who hold one are told (worker/friends/licenses.ts).
	'give-group',
	'take-group',
	'nothing'
] as const;
export type AdminAction = (typeof ADMIN_ACTIONS)[number];

/** What is done to the whole site; `maintenance-change` changes what is planned or on. */
const SITE_ACTIONS = ['maintenance-on', 'maintenance-change', 'maintenance-off'] as const;
export type SiteAction = (typeof SITE_ACTIONS)[number];

export interface SiteActRequest {
	action: SiteAction;
	/** With all but `maintenance-off`. */
	maintenance?: MaintenanceRequest;
}

/**
 * What the log also holds: an admin key made, changed or revoked (worker/account/key-routes.ts),
 * and a report's status changed with one (worker/admin-keys.ts).
 */
export type KeyAction = 'key-made' | 'key-changed' | 'key-revoked' | 'key-status';

/** What the server did to keep an admin account in check (worker/admin-act.ts, account/confirm-routes.ts). */
export type GuardAction = 'delete-stopped' | 'step-replaced';

/** What an owner did to the team (worker/team.ts). */
export type TeamAction = 'role-admin' | 'role-moderator' | 'role-ended' | 'step-reset';

/** What only a moderator does, or is kept from (worker/moderator.ts). */
export type ModeratorLogAction = 'sent-to-admin' | 'suspend-stopped';

/** What was decided about a picture the check held (worker/pictures/routes.ts). */
export type PictureAction = 'picture-allowed' | 'picture-removed' | 'picture-locked';

/**
 * An admin opened what one account used (worker/usage/routes.ts), once a day for each, or said a
 * sign on it looks fine.
 */
export type UsageAction = 'usage-seen' | 'usage-cleared';

/** What was done to a post on the News page (worker/news/routes.ts), with its title as the reason. */
export type NewsAction = 'news-saved' | 'news-removed';

/** What was done to an event on the Events page (worker/events/routes.ts), its name the reason. */
export type EventAction = 'event-added' | 'event-changed' | 'event-declined' | 'event-removed';

/** An admin took a scheduled game's cover picture out (plan M240), the game's name the reason. */
export type GameAction = 'game-picture-removed';

/** What was done to a code an admin hands out (worker/promo/admin.ts), with its name as the reason. */
export type PromoAction =
	| 'code-made'
	| 'code-changed'
	| 'code-on'
	| 'code-off'
	/** Someone got what an admin hands over themselves, or didn't after all. */
	| 'code-given'
	| 'code-not-given';

/** What was done to a survey (worker/surveys/admin.ts), with its name as the reason. */
export type SurveyAction =
	| 'survey-made'
	| 'survey-changed'
	| 'survey-on'
	| 'survey-off'
	| 'survey-removed'
	| 'survey-answer-removed';

/**
 * What was done to a Workshop item (worker/workshop-log.ts), or to what someone else wrote on it.
 * Whoever works on an item does some of these too; only an admin's are written down.
 */
export type WorkshopAction =
	| 'item-removed'
	| 'item-hidden'
	| 'item-shown'
	| 'item-picked'
	| 'item-unpicked'
	| 'item-ai'
	| 'item-credit'
	| 'review-deleted'
	| 'issue-closed'
	| 'issue-opened'
	| 'issue-deleted';

/** What was done in the forum or to a request there (worker/forum/). */
export type ForumLogAction =
	| 'post-pinned'
	| 'post-unpinned'
	| 'post-closed'
	| 'post-opened'
	| 'post-news'
	| 'request-answered'
	| 'request-reply-deleted';

/** What else an admin does while signed in: with reports, accounts and backups. */
export type OtherAction =
	| 'report-status'
	| 'report-deleted'
	| 'picture-opened'
	| 'signed-out'
	| 'backup-made'
	| 'backup-restored';

/** What the app does by itself, with no admin on its line. */
export type AppAction = 'post-hidden' | 'picture-held';

/** What each action is done to. */
const TARGET: Record<AdminAction, 'account' | 'room' | 'group' | 'report' | 'post' | 'item'> = {
	suspend: 'account',
	lift: 'account',
	'clear-profile': 'account',
	'remove-username': 'account',
	'give-pro': 'account',
	'take-pro': 'account',
	'delete-account': 'account',
	'keep-account': 'account',
	'end-listing': 'room',
	'close-room': 'room',
	'rename-group': 'group',
	'delete-group': 'group',
	'keep-group': 'group',
	'delete-message': 'report',
	'delete-recording': 'report',
	'give-group': 'group',
	'take-group': 'group',
	'end-stream': 'report',
	'delete-post': 'post',
	'put-back': 'post',
	'hide-item': 'item',
	nothing: 'report'
};
/** Done with no rule broken. */
export const needsNoReason = (action: AnyAction): boolean => NO_REASON.includes(action);
const NO_REASON: readonly AnyAction[] = [
	'lift',
	'keep-account',
	'keep-group',
	'take-pro',
	'take-group',
	'put-back',
	'nothing',
	'send-to-admin'
];
/** What the sheet asks about: an admin's, or a moderator's own (moderator-protocol.ts). */
type AnyAction = AdminAction | 'send-to-admin';
/** What a person may also ask an admin to do for them, with no rule broken. */
export const maybeAsked = (action: AnyAction): boolean =>
	action === 'clear-profile' || action === 'remove-username' || action === 'delete-account';

/** What deletes someone else's things, so it asks for a code and is limited. */
export const isDeletion = (action: AnyAction): boolean =>
	action === 'delete-account' || action === 'delete-group';
/** The most accounts and groups one admin may delete (Trevor, 2026-12-27). */
export const DELETIONS_PER_HOUR = 5;
export const DELETIONS_PER_DAY = 10;

/** The rule broken, or `asked`: the person asked for it themselves (`maybeAsked`). */
export type ActReason = ReportRule | 'asked';

/** How long a suspension lasts, in days; null has no end. */
export const SUSPEND_DAYS = [1, 7, 30, null] as const;
export type SuspendDays = (typeof SUSPEND_DAYS)[number];
export const MAX_REASON = 500;

export interface ActRequest {
	action: AdminAction;
	/** The account's id, room's code or group's code, as `action` needs. */
	account?: string;
	room?: string;
	/** With `give-group`: how many licenses it has from now on. */
	count?: number;
	/** What in the forum it is about, as a report names it (core/forum/forum.ts `forumLine`). */
	post?: string;
	group?: string;
	item?: string;
	/** With `rename-group`: its new name. */
	name?: string;
	/** The report it answers, which it closes. */
	report?: number;
	rule?: ActReason;
	/** What happened, for the person to read. */
	reason?: string;
	/** With `suspend`, `give-pro` and `give-group`. */
	days?: SuspendDays | GivenDays;
	/** With an action on an account, from a report of a message: the message goes too. */
	deleteMessage?: boolean;
}

/** It was done; `emailed` is false when an email about it was due and did not go out. */
export interface ActDone {
	emailed: boolean;
}

/** How much a restore put back. */
export type Restored = Record<'accounts' | 'items' | 'reports' | 'games', number>;

/** One line of the admin log: ids, the rule and the reason, never an email or a message. */
export interface StoredLogLine {
	at: number;
	/** The account of who did it; none on an `AppAction`. */
	admin?: string;
	/** They did it as a moderator, not an admin. */
	moderator?: true;
	action:
		| Exclude<AdminAction, 'hide-item'>
		| SiteAction
		| KeyAction
		| GuardAction
		| TeamAction
		| ModeratorLogAction
		| PictureAction
		| NewsAction
		| EventAction
		| GameAction
		| PromoAction
		| SurveyAction
		| UsageAction
		| WorkshopAction
		| ForumLogAction
		| OtherAction
		| AppAction
		| 'status-page'
		| 'load-emails';
	/** The account it was about, when there was one. */
	account?: string;
	room?: string;
	group?: string;
	/** A Workshop item, and a forum post, by its number. */
	item?: string;
	post?: number;
	count?: number;
	report?: number;
	rule?: ActReason;
	reason?: string;
	days?: SuspendDays | GivenDays;
	/** With `backup-restored`: when the backup was made, and what came back from it. */
	backup?: number;
	restored?: Restored;
	/** With a `KeyAction`: the key's name, and what it may do now. */
	key?: string;
	scopes?: KeyScope[];
	/** With `key-status` and `report-status`. */
	status?: ReportStatus;
}

/** Where an action came from: an admin signed in, an admin's API key, or the app by itself. */
export type LogSource = 'person' | 'key' | 'app';
export const sourceOf = ({ admin, action }: Pick<StoredLogLine, 'admin' | 'action'>): LogSource =>
	admin === undefined ? 'app' : action === 'key-status' ? 'key' : 'person';

/** With the usernames of today; `null` for an account that is gone. */
export interface LogLine extends StoredLogLine {
	id: number;
	/** Undefined when the app did it. */
	adminName?: string | null;
	/** Undefined when the line is about no account. */
	accountName?: string | null;
	/** The group's name now; `null` once it is gone. */
	groupName?: string | null;
	/** What the item or the post is called now; `null` once it is gone. */
	itemName?: string | null;
	postTitle?: string | null;
}
export interface AdminLog {
	lines: LogLine[];
}

const isAccountId = (id: unknown): id is string =>
	typeof id === 'string' && id.length <= 80 && (isWordAccountId(id) || isLegacyAccountId(id));

/** A request about the whole site, or undefined. */
export function parseSiteAct(raw: unknown): SiteActRequest | undefined {
	if (typeof raw !== 'object' || raw === null) return undefined;
	const input = raw as Record<string, unknown>;
	const action = SITE_ACTIONS.find((each) => each === input.action);
	if (!action || action === 'maintenance-off') return action && { action };
	const maintenance = parseMaintenanceRequest(input.maintenance);
	return maintenance && { action, maintenance };
}

/** A request as its action needs it, or undefined. */
export function parseAct(raw: unknown): ActRequest | undefined {
	if (typeof raw !== 'object' || raw === null) return undefined;
	const input = raw as Record<string, unknown>;
	const action = ADMIN_ACTIONS.find((each) => each === input.action);
	if (!action) return undefined;
	const act: ActRequest = { action };

	if (input.report !== undefined) {
		if (!Number.isSafeInteger(input.report)) return undefined;
		act.report = input.report as number;
	}
	const target = TARGET[action];
	if (target === 'report' && act.report === undefined) return undefined;
	if (target === 'account') {
		if (!isAccountId(input.account)) return undefined;
		act.account = input.account;
	}
	if (target === 'room') {
		const room = typeof input.room === 'string' ? normaliseRoomCode(input.room) : undefined;
		if (!room) return undefined;
		act.room = room;
	}
	if (target === 'group') {
		const group = normaliseGroupCode(input.group);
		if (!group) return undefined;
		act.group = group;
	}
	if (target === 'post') {
		if (typeof input.post !== 'string' || !reportedPost(FORUM_CHAT, input.post)) return undefined;
		act.post = input.post;
	}
	if (target === 'item') {
		if (!isItemId(input.item)) return undefined;
		act.item = input.item;
	}
	if (action === 'rename-group') {
		const name = normaliseGroupName(input.name);
		if (!name) return undefined;
		act.name = name;
	}
	if (needsNoReason(action)) return act;

	if (input.rule === 'asked' && maybeAsked(action)) return { ...act, rule: 'asked' };
	const reason = typeof input.reason === 'string' ? input.reason.trim() : '';
	if (!reason || reason.length > MAX_REASON) return undefined;
	if (action === 'give-pro' || action === 'give-group') {
		const days = GIVEN_DAYS.find((each) => each === input.days);
		// A group's licenses may keep the end they have.
		if (days === undefined && (action === 'give-pro' || input.days !== undefined)) return undefined;
		if (action === 'give-pro') return { ...act, reason, days };
		const count = input.count as number;
		if (!Number.isInteger(count) || count < 1 || count > MAX_GROUP_LICENSES) return undefined;
		return { ...act, reason, count, ...(days !== undefined && { days }) };
	}
	if (!isReportRule(input.rule)) return undefined;
	Object.assign(act, { rule: input.rule, reason });
	if (action === 'suspend') {
		const days = SUSPEND_DAYS.find((each) => each === input.days);
		if (days === undefined) return undefined;
		act.days = days;
	}
	if (target === 'account' && act.report !== undefined && input.deleteMessage === true) {
		act.deleteMessage = true;
	}
	return act;
}
