import type { CountRule, Span } from '#lib/core/data/ruleset/deal-counts.ts';
import { t } from '#lib/i18n/locale.svelte.ts';

/** A rule in a few words: "1, then 1 more at 10 players and every 3 after". */
export function ruleWords(rule: CountRule | undefined, host: string): string {
	switch (rule?.kind) {
		case 'rest':
			return t('deal-designer.way.rest');
		case 'same':
			return rule.count ? t('deal-designer.rule.same', { count: rule.count }) : t('common.none');
		case 'steps': {
			const { from, every, most } = rule;
			const start = rule.start || t('common.none');
			if (!every) return t('deal-designer.rule.once', { start, next: rule.start + 1, from });
			return most === undefined
				? t('deal-designer.rule.steps', { start, from, count: every })
				: t('deal-designer.rule.stepsMost', { start, from, count: every, most });
		}
		case 'share':
			return t('deal-designer.rule.share', { count: rule.per });
		case 'range': {
			const { min, max } = rule;
			return t(max - min === 1 ? 'deal-designer.rule.pickOr' : 'deal-designer.rule.pickTo', {
				host,
				min,
				max
			});
		}
		case 'each':
			return t('deal-designer.rule.each');
		default:
			return t('common.none');
	}
}

/** How many in words: "2", "0 or 1" or "2 to 5". */
export function spanWords({ least, most }: Span): string {
	if (least === most) return String(least);
	return t(most - least === 1 ? 'deal-designer.or' : 'deal-designer.to', { least, most });
}
