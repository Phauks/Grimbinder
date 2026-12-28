/**
 * What a moderator does (Trevor, 2026-12-27: "What about a moderator class of accounts as well?"):
 * answers the reports of what people wrote or showed, and nothing else of the admins'. The server
 * works out who and what each act is on from the report, so a moderator reaches no other account.
 *
 *   POST /api/moderator/agree  {}            -> 204, once they are 18 or over; an admin's too
 *   POST /api/moderator/act    ModeratorAct  -> ActDone, or what went wrong in words
 */
import { normaliseGroupName } from '#lib/core/protocol/groups/groups-protocol.ts';
import { isReportRule, type ReportRule } from '#lib/core/protocol/reports/report-rules.ts';
import { MAX_REASON, needsNoReason } from './act-protocol.ts';

export const MODERATOR_AGREE_API = '/api/moderator/agree';
export const MODERATOR_ACT_API = '/api/moderator/act';

/** When the rules (`moderator.rules.text`, `admin.rules.text`) last changed: they agree to them again. */
export const MODERATOR_RULES_AT = Date.UTC(2026, 11, 27);

/**
 * What a moderator has yet to do before their first report: the second step on this device, or
 * saying they are 18 or over and agreeing to the rules. `ready` once both are done.
 */
export type ModeratorState = 'step' | 'agree' | 'ready';

/** `send-to-admin` takes the report off every moderator's list. */
export const MODERATOR_ACTIONS = [
	'delete-message',
	'hide-item',
	'end-listing',
	'rename-group',
	'suspend',
	'clear-profile',
	'nothing',
	'send-to-admin'
] as const;
export type ModeratorAction = (typeof MODERATOR_ACTIONS)[number];

export const MODERATOR_SUSPEND_DAYS = [1, 7] as const;
/** The most accounts one moderator may suspend in an hour. */
export const SUSPENSIONS_PER_HOUR = 10;

export interface ModeratorAct {
	action: ModeratorAction;
	report: number;
	rule?: ReportRule;
	reason?: string;
	days?: (typeof MODERATOR_SUSPEND_DAYS)[number];
	/** With `rename-group`. */
	name?: string;
	/** With `suspend`: the reported message goes too. */
	deleteMessage?: boolean;
}

/** An act as its action needs it, or undefined. */
export function parseModeratorAct(raw: unknown): ModeratorAct | undefined {
	if (typeof raw !== 'object' || raw === null) return undefined;
	const input = raw as Record<string, unknown>;
	const action = MODERATOR_ACTIONS.find((each) => each === input.action);
	if (!action || !Number.isSafeInteger(input.report)) return undefined;
	const act: ModeratorAct = { action, report: input.report as number };
	if (needsNoReason(action)) return act;
	const reason = typeof input.reason === 'string' ? input.reason.trim() : '';
	if (!reason || reason.length > MAX_REASON || !isReportRule(input.rule)) return undefined;
	Object.assign(act, { rule: input.rule, reason });
	if (action === 'rename-group') {
		act.name = normaliseGroupName(input.name);
		if (!act.name) return undefined;
	}
	if (action === 'suspend') {
		act.days = MODERATOR_SUSPEND_DAYS.find((each) => each === input.days);
		if (!act.days) return undefined;
		if (input.deleteMessage === true) act.deleteMessage = true;
	}
	return act;
}
