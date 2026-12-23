import type { PlanOffer } from '#lib/core/payments/payment-provider.ts';
import { t } from '#lib/i18n/locale.svelte.ts';

/** An account's type is its plan (Trevor, 2026-12-23), and an admin's says so too. */
export function accountType({ admin, pro }: { admin: boolean; pro: boolean }): string {
	const plan = pro ? t('plans.pro') : t('plans.free');
	return admin ? t('account.you.typeAdmin', { plan }) : plan;
}

/** "Monthly plan". */
export const planName = (every: PlanOffer['every']): string =>
	every === 'year' ? t('plans.yearly') : t('plans.monthly');

/** What its price is for: "Each month, before tax". */
export const everyPlan = (every: PlanOffer['every']): string =>
	every === 'year' ? t('plans.eachYear') : t('plans.eachMonth');
