/** The Kind and Game drop-downs above every Workshop list (Search, Charts). */
import { ALL_RULESETS } from '#lib/core/data/ruleset/index.ts';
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
