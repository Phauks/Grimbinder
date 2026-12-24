/** What admins did, in the words the admin log and an account's page use. */
import { formatRoomCode } from '#lib/core/sync/room-code.ts';
import type { GivenPlan } from '#lib/core/payments/given-plan.ts';
import { intl, t } from '#lib/i18n/locale.svelte.ts';
import type { ActReason, ActRequest, LogLine, StoredLogLine } from './act-protocol.ts';

export const daysWords = (days: NonNullable<ActRequest['days']> | null): string =>
	days === null ? t('act.noEnd') : t('act.days', { count: days });

export function doneWords({
	action,
	days,
	count = 1
}: Pick<StoredLogLine, 'action' | 'days' | 'count'>): string {
	if (action === 'give-group') return t('act.done.give-group', { count });
	if (days === undefined) return t(`act.done.${action}`);
	const time = daysWords(days);
	return action === 'give-pro'
		? t('act.done.giveProFor', { time })
		: t('act.done.suspendFor', { time });
}

export function reasonWords(rule: ActReason | undefined): string {
	if (!rule) return t('common.none');
	return t(rule === 'asked' ? 'act.asked' : `reports.rule.${rule}`);
}

/** Who or what a line of the log is about: a username of today, a room or a report. */
export function aboutWords({ accountName, groupName, room, report }: LogLine): string {
	if (accountName) return accountName;
	if (accountName !== undefined) {
		return t(accountName === null ? 'reports.about.gone' : 'reports.noUsername');
	}
	if (groupName !== undefined) return groupName ?? t('reports.about.goneGroup');
	if (room) return t('reports.about.unlisted', { code: formatRoomCode(room) });
	return report === undefined ? t('common.none') : t('act.report', { id: report });
}

export const untilWords = (until: number | null): string =>
	until === null
		? t('account.suspended.noEnd')
		: t('account.suspended.until', { date: intl.date(until) });

/** How long Pro was given for, to the person it was given to. */
export function givenWords({
	until,
	group,
	from,
	shared
}: Pick<GivenPlan, 'until' | 'group' | 'from' | 'shared'>): string {
	if (shared) return t('plans.given.shared', { name: from || t('plans.gifts.friend') });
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
