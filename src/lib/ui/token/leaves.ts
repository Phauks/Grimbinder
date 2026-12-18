import { t } from '#lib/i18n/locale.svelte.ts';

/**
 * What a character token marks: leaves across the top, one per reminder token
 * (rulebook; https://wiki.bloodontheclocktower.com/Setup), and whether the character acts on
 * the first night and on other nights. The nights show as night order number badges, not
 * leaves (Trevor, 2026-12-17: "remove leaves, just turn to numbers"). Our own simple drawing,
 * not TPI's artwork.
 */
export interface LeafMarks {
	firstNight: boolean;
	otherNight: boolean;
	/** Reminder tokens the character has. */
	reminders: number;
}

export interface Leaf {
	/** Degrees clockwise from 3 o'clock: -90 is the top. */
	angle: number;
}

/** Top leaves are spread this many degrees apart; more than `MAX_TOP` are not drawn. */
export const TOP_STEP = 20;
export const MAX_TOP = 9;

/** The reminder leaves across the top of the token. */
export function leafLayout(marks: LeafMarks): Leaf[] {
	const shown = Math.min(MAX_TOP, Math.max(0, Math.floor(marks.reminders)));
	const start = -90 - ((shown - 1) * TOP_STEP) / 2;
	return Array.from({ length: shown }, (_, i) => ({ angle: start + i * TOP_STEP }));
}

/** Words for the marks, for screen readers. */
export function describeLeaves(marks: LeafMarks): string {
	const parts: string[] = [];
	if (marks.firstNight) parts.push(t('characters.marks.firstNight'));
	if (marks.otherNight) parts.push(t('characters.marks.otherNight'));
	if (marks.reminders > 0) parts.push(t('characters.marks.reminders', { count: marks.reminders }));
	return parts.join(', ');
}
