import { formatRoomCode } from '#lib/core/sync/room-code.ts';
import { t } from '#lib/i18n/locale.svelte.ts';
import type { Report } from '#lib/core/protocol/reports/reports-protocol.ts';

/** What a report is about, by its own name: a username, a listing, a group or a Workshop item. */
export function subjectName({ about }: Pick<Report, 'about'>): string {
	if (!about) return '';
	if (about.kind === 'account') {
		return about.account
			? (about.account.username ?? t('reports.noUsername'))
			: t('reports.about.gone');
	}
	if (about.name) return about.name;
	return about.kind === 'game'
		? t('reports.about.unlisted', { code: formatRoomCode(about.id) })
		: t('common.none');
}

/** The same with its kind before it, for the list; empty when the report names nothing. */
export function reportSubject(report: Report): string {
	const { about, message } = report;
	if (!about) return '';
	const name = subjectName(report);
	if (about.kind === 'account') {
		return t(message ? 'reports.about.wrote' : 'reports.about.account', { name });
	}
	if (about.kind === 'group') return t('reports.about.groupNamed', { name });
	if (about.kind === 'post') return t('reports.about.inForum', { name });
	return t(about.kind === 'game' ? 'reports.about.game' : 'reports.about.item', { name });
}
