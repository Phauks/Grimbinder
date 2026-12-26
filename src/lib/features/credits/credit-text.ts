/** What a credit is called where it shows (plan M210). */
import type { Credit, CreditWork } from '#lib/core/data/credits.ts';
import { groupOf } from '#lib/core/workshop/item-credits.ts';
import { t } from '#lib/i18n/locale.svelte.ts';

/** What someone did on a part: on a character, its art is its icon and its rules its ability. */
export function workName(work: CreditWork, place?: string): string {
	if (place && groupOf(place) === 'characters') {
		if (work === 'art') return t('credits.work.icon');
		if (work === 'rules') return t('credits.work.ability');
	}
	return t(`credits.work.${work}`);
}

/** The same with what its author added: "Translation · Spanish", and only that for other work. */
export function creditText({ work, detail }: Credit, place?: string): string {
	if (work === 'other' && detail) return detail;
	return [workName(work, place), detail].filter(Boolean).join(' · ');
}
