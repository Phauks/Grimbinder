/** What admins did, in the words the admin log and an account's page use. */
import { formatRoomCode } from '#lib/core/sync/room-code.ts';
import { summarise } from '#lib/features/account/key-grants.ts';
import { partName } from '#lib/features/account/key-words.ts';
import { intl, t } from '#lib/i18n/locale.svelte.ts';
import type { ActReason, LogLine, StoredLogLine, SuspendDays } from './act-protocol.ts';

export const daysWords = (days: SuspendDays): string =>
	days === null ? t('act.noEnd') : t('act.days', { count: days });

export function doneWords({
	action,
	days,
	status
}: Pick<StoredLogLine, 'action' | 'days' | 'status'>): string {
	if (action === 'key-status') {
		return t('act.done.key-status', { status: t(`reports.status.${status ?? 'new'}`) });
	}
	return action === 'suspend' && days !== undefined
		? t('act.done.suspendFor', { time: daysWords(days) })
		: t(`act.done.${action}`);
}

export function reasonWords(rule: ActReason | undefined): string {
	if (!rule) return t('common.none');
	return t(rule === 'asked' ? 'act.asked' : `reports.rule.${rule}`);
}

/** Why, or which key did it and what a new or changed key may do. */
export function whyWords({ action, key = '', scopes = [], rule, reason }: StoredLogLine): string {
	if (action === 'key-status') return t('act.byKey', { name: key });
	const [reach] = summarise(scopes);
	if (reach) {
		const names = (parts: typeof reach.read) =>
			parts === 'all' ? t('api-keys.all') : intl.list(parts.map((part) => partName('admin', part)));
		return reach.write.length
			? t('act.keyReadsWrites', { read: names(reach.read), write: names(reach.write) })
			: t('act.keyReads', { read: names(reach.read) });
	}
	return reason ? `${reasonWords(rule)}: ${reason}` : reasonWords(rule);
}

/** Who or what a line of the log is about: a username of today, a room, a report or a key. */
export function aboutWords({ accountName, room, report, key }: LogLine): string {
	if (accountName) return accountName;
	if (accountName !== undefined) {
		return t(accountName === null ? 'reports.about.gone' : 'reports.noUsername');
	}
	if (room) return t('reports.about.unlisted', { code: formatRoomCode(room) });
	return report === undefined ? (key ?? t('common.none')) : t('act.report', { id: report });
}

export const untilWords = (until: number | null): string =>
	until === null
		? t('account.suspended.noEnd')
		: t('account.suspended.until', { date: intl.date(until) });
