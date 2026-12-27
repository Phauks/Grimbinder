/** The drop-downs above the Workshop's lists (Search, Charts, Categories). */
import { AI_USES, type AiUse } from '#lib/core/workshop/workshop-ai.ts';
import {
	WORKSHOP_AGES,
	WORKSHOP_CHARTS,
	type WorkshopAge,
	type WorkshopChart
} from '#lib/core/workshop/workshop-charts.ts';
import { OTHER_MAKERS_GAMES } from '#lib/core/workshop/other-makers-games.ts';
import { WORKSHOP_KINDS } from '#lib/core/workshop/workshop.ts';
import { intl, t } from '#lib/i18n/locale.svelte.ts';
import type { SearchKind } from './search-kind.ts';
import { workshopList } from './workshop-list.svelte.ts';

/** A to Z by the name shown, in the reader's language (Trevor, 2026-12-25). */
const byLabel = (a: { label: string }, b: { label: string }) => intl.compare(a.label, b.label);

export function kindOptions(): { value: SearchKind; label: string }[] {
	return [
		{ value: 'all', label: t('workshop.kinds.all') },
		...WORKSHOP_KINDS.map((k) => ({ value: k, label: t(`workshop.kinds.${k}`) })).sort(byLabel)
	];
}

/** The Workshop's own games and those by other makers that its items are for, together. */
export function gameOptions(): { value: string; label: string }[] {
	return [
		{ value: 'all', label: t('workshop.games.all') },
		...[
			...[...OTHER_MAKERS_GAMES].map(([value, label]) => ({ value, label })),
			...workshopList.games.map(({ id, name }) => ({ value: id, label: name }))
		].sort(byLabel)
	];
}

export function aiOptions(): { value: AiUse | 'any'; label: string }[] {
	return (['any', ...AI_USES] as const).map((use) => ({
		value: use,
		label: t(`workshop.ai.${use}`)
	}));
}

export function chartOptions(): { value: WorkshopChart; label: string }[] {
	return WORKSHOP_CHARTS.map((c) => ({ value: c, label: t(`workshop.chart.${c}`) }));
}

export function ageOptions(): { value: WorkshopAge; label: string }[] {
	return WORKSHOP_AGES.map((age) => ({ value: age, label: t(`workshop.age.${age}`) }));
}
