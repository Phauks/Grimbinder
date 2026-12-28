/** What admins did, in the words the admin log and an account's page use. */
import { formatRoomCode } from '#lib/core/sync/room-code.ts';
import type { GivenPlan } from '#lib/core/payments/given-plan.ts';
import { summarise } from '#lib/features/account/key-grants.ts';
import { partName } from '#lib/features/account/key-words.ts';
import { intl, t } from '#lib/i18n/locale.svelte.ts';
import { REPORTS_TO_HIDE } from '#lib/core/forum/forum.ts';
import {
	sourceOf,
	type ActReason,
	type ActRequest,
	type AdminAction,
	type LogLine,
	type StoredLogLine
} from '#lib/core/protocol/admin/act-protocol.ts';

export const daysWords = (days: NonNullable<ActRequest['days']> | null): string =>
	days === null ? t('act.noEnd') : t('act.days', { count: days });

export function doneWords({
	action,
	days,
	count = 1,
	status
}: Pick<StoredLogLine, 'action' | 'days' | 'count' | 'status'>): string {
	if (action === 'key-status' || action === 'report-status') {
		return t(`act.done.${action}`, { status: t(`reports.status.${status ?? 'new'}`) });
	}
	if (action === 'give-group') return t('act.done.give-group', { count });
	if (days === undefined) return t(`act.done.${action}`);
	const time = daysWords(days);
	return action === 'give-pro'
		? t('act.done.giveProFor', { time })
		: t('act.done.suspendFor', { time });
}

/** What the log calls an act the sheet asked about. */
export const loggedAs = (action: AdminAction | 'send-to-admin'): StoredLogLine['action'] =>
	action === 'send-to-admin' ? 'sent-to-admin' : action === 'hide-item' ? 'item-hidden' : action;

export function reasonWords(rule: ActReason | undefined): string {
	if (!rule) return t('common.none');
	return t(rule === 'asked' ? 'act.asked' : `reports.rule.${rule}`);
}

const logTime = (at: number) => intl.date(at, { dateStyle: 'medium', timeStyle: 'short' });

/** Why, what a new or changed key may do, or which backup came back. */
export function whyWords({ action, scopes = [], backup, rule, reason }: StoredLogLine): string {
	if (action === 'post-hidden') return t('admin-log.hidden', { count: REPORTS_TO_HIDE });
	if (action === 'picture-held') return t('admin-log.held');
	if (backup !== undefined) return t('admin-log.fromBackup', { time: logTime(backup) });
	const [reach] = summarise(scopes);
	if (reach) {
		const names = (parts: typeof reach.read) =>
			parts === 'all' ? t('api-keys.all') : intl.list(parts.map((part) => partName('admin', part)));
		return reach.write.length
			? t('act.keyReadsWrites', { read: names(reach.read), write: names(reach.write) })
			: t('act.keyReads', { read: names(reach.read) });
	}
	// Pro is given with words of thanks and no rule.
	if (reason && !rule) return reason;
	return reason ? `${reasonWords(rule)}: ${reason}` : reasonWords(rule);
}

/** An account by its username of today, with words for one that is gone or has none. */
export const nameWords = (name: string | null): string =>
	name || t(name === null ? 'reports.about.gone' : 'reports.noUsername');

/**
 * Who or what a line of the log is about: a Workshop item or forum post by its name of today, an
 * account, a group, room, report or key, or what came back from a backup.
 */
export function aboutWords(line: LogLine): string {
	const { item, itemName, post, postTitle, restored } = line;
	const { accountName, groupName, room, report, key } = line;
	if (item) return itemName ?? t('admin-log.item', { id: item });
	if (post) return postTitle ?? t('admin-log.post', { n: post });
	if (restored) {
		const parts = (['accounts', 'items', 'reports', 'games'] as const)
			.filter((part) => restored[part] > 0)
			.map((part) => t(`admin-log.back.${part}`, { count: restored[part] }));
		return parts.length ? intl.list(parts) : t('common.none');
	}
	if (accountName !== undefined) return nameWords(accountName);
	if (groupName !== undefined) return groupName ?? t('reports.about.goneGroup');
	if (room) return t('reports.about.unlisted', { code: formatRoomCode(room) });
	return report === undefined ? (key ?? t('common.none')) : t('act.report', { id: report });
}

/** Who did it: an admin, themselves or with their key, or the app. */
export const byWords = (line: LogLine): string =>
	sourceOf(line) === 'app' ? t('admin-log.theApp') : nameWords(line.adminName ?? null);

/** How they did it: signed in, with an API key, or by itself. */
export const sourceWords = (line: LogLine): string => t(`admin-log.source.${sourceOf(line)}`);

export const untilWords = (until: number | null): string =>
	until === null
		? t('account.suspended.noEnd')
		: t('account.suspended.until', { date: intl.date(until) });

/** How long Pro was given for, to the person it was given to. */
export function givenWords({
	until,
	group,
	from,
	shared,
	support
}: Pick<GivenPlan, 'until' | 'group' | 'from' | 'shared' | 'support'>): string {
	if (shared) return t('plans.given.shared', { name: from || t('plans.gifts.friend') });
	if (support && until !== null) {
		return t('plans.given.support', { date: intl.date(until) });
	}
	if (from !== undefined && until !== null) {
		return t('plans.given.gift', {
			date: intl.date(until),
			name: from || t('plans.gifts.friend')
		});
	}
	const howLong =
		until === null ? t('plans.given.always') : t('plans.given.until', { date: intl.date(until) });
	return group === undefined ? howLong : t('plans.given.fromGroup', { howLong, group });
}
