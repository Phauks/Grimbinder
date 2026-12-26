import type { PlanMark } from '#lib/core/profile/plan-mark.ts';
import { t } from '#lib/i18n/locale.svelte.ts';

/** The word itself: "Supporter" or "Pro". */
export const planMarkLabel = (mark: PlanMark): string => t(`common.planMark.${mark}`);
