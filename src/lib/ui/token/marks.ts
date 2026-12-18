import { t } from '#lib/i18n/locale.svelte.ts';

/**
 * What a character token marks, each as a number badge: how many reminder tokens the
 * character has (top), and its night order on the first night (left) and other nights (right).
 * The printed tokens' leaves are gone (Trevor, 2026-12-17: "remove leaves, just turn to
 * numbers"; "Replace reminder count leaves at top as well").
 */
export interface TokenMarks {
	firstNight: boolean;
	otherNight: boolean;
	/** Reminder tokens the character has. */
	reminders: number;
}

/** Words for the marks, for screen readers. */
export function describeMarks(marks: TokenMarks): string {
	const parts: string[] = [];
	if (marks.firstNight) parts.push(t('characters.marks.firstNight'));
	if (marks.otherNight) parts.push(t('characters.marks.otherNight'));
	if (marks.reminders > 0) parts.push(t('characters.marks.reminders', { count: marks.reminders }));
	return parts.join(', ');
}
