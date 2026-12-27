import { markWord, type PlanMark } from '#lib/core/profile/plan-mark.ts';
import { t } from '#lib/i18n/locale.svelte.ts';

/** The word itself: "Supporter", "Pro" or a code's own, such as "Founder". */
export const planMarkLabel = (mark: PlanMark): string =>
	markWord(mark) ?? t(mark === 'pro' ? 'common.planMark.pro' : 'common.planMark.supporter');
