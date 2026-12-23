import { t } from '#lib/i18n/locale.svelte.ts';

/**
 * What a character token marks, each as a number badge: its night order on the first night
 * (left) and other nights (right). The printed tokens' leaves are gone (Trevor, 2026-12-17:
 * "remove leaves, just turn to numbers"), and so is the reminder count (Trevor, 2026-12-23:
 * "isn't as important anymore"): the character's own sheet lists its reminders.
 */
export interface TokenMarks {
	firstNight: boolean;
	otherNight: boolean;
}

/** Words for the marks, for screen readers. */
export function describeMarks(marks: TokenMarks): string {
	const parts: string[] = [];
	if (marks.firstNight) parts.push(t('characters.marks.firstNight'));
	if (marks.otherNight) parts.push(t('characters.marks.otherNight'));
	return parts.join(', ');
}
