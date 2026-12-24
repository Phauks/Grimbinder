/** What admins did, in the words the admin log and an account's page use. */
import { formatRoomCode } from '#lib/core/sync/room-code.ts';
import { intl, t } from '#lib/i18n/locale.svelte.ts';
import type { ActReason, LogLine, StoredLogLine, SuspendDays } from './act-protocol.ts';

export const daysWords = (days: SuspendDays): string =>
	days === null ? t('act.noEnd') : t('act.days', { count: days });

export function doneWords({ action, days }: Pick<StoredLogLine, 'action' | 'days'>): string {
	return action === 'suspend' && days !== undefined
		? t('act.done.suspendFor', { time: daysWords(days) })
		: t(`act.done.${action}`);
}

export function reasonWords(rule: ActReason | undefined): string {
	if (!rule) return t('common.none');
	return t(rule === 'asked' ? 'act.asked' : `reports.rule.${rule}`);
}

/** Who or what a line of the log is about: a username of today, a room or a report. */
export function aboutWords({ accountName, room, report }: LogLine): string {
	if (accountName) return accountName;
	if (accountName !== undefined) {
		return t(accountName === null ? 'reports.about.gone' : 'reports.noUsername');
	}
	if (room) return t('reports.about.unlisted', { code: formatRoomCode(room) });
	return report === undefined ? t('common.none') : t('act.report', { id: report });
}

export const untilWords = (until: number | null): string =>
	until === null
		? t('account.suspended.noEnd')
		: t('account.suspended.until', { date: intl.date(until) });
