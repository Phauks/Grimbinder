/** The drop-downs above the Workshop's lists (Search, Charts, Categories). */
import { ALL_RULESETS } from '#lib/core/data/ruleset/index.ts';
import { AI_USES, type AiUse } from '#lib/core/workshop/workshop-ai.ts';
import {
	WORKSHOP_AGES,
	WORKSHOP_CHARTS,
	type WorkshopAge,
	type WorkshopChart
} from '#lib/core/workshop/workshop-charts.ts';
import { WORKSHOP_KINDS } from '#lib/core/workshop/workshop.ts';
import { t } from '#lib/i18n/locale.svelte.ts';
import type { SearchKind } from './search-kind.ts';
import { workshopList } from './workshop-list.svelte.ts';

export function kindOptions(): { value: SearchKind; label: string }[] {
	return [
		{ value: 'all', label: t('workshop.kinds.all') },
		...WORKSHOP_KINDS.map((k) => ({ value: k, label: t(`workshop.kinds.${k}`) }))
	];
}

/** The games the app has, then the Workshop's own. */
export function gameOptions(): { value: string; label: string }[] {
	return [
		{ value: 'all', label: t('workshop.games.all') },
		...ALL_RULESETS.map((r) => ({ value: r.id, label: r.name })),
		...workshopList.games.map((g) => ({ value: g.id, label: g.name }))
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
