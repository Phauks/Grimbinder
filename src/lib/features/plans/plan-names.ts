import type { PlanOffer } from '#lib/core/payments/payment-provider.ts';
import { t } from '#lib/i18n/locale.svelte.ts';

/** "Monthly plan". */
export const planName = (every: PlanOffer['every']): string =>
	every === 'year' ? t('plans.yearly') : t('plans.monthly');

/** What its price is for: "Each month, before tax". */
export const everyPlan = (every: PlanOffer['every']): string =>
	every === 'year' ? t('plans.eachYear') : t('plans.eachMonth');
