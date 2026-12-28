import type { PlanOffer } from '#lib/core/payments/payment-provider.ts';
import { peopleOn } from '#lib/core/payments/shared-plan.ts';
import { isSupport } from '#lib/core/payments/support.ts';
import { t } from '#lib/i18n/locale.svelte.ts';

/** An account's type is its plan (Trevor, 2026-12-23), and an admin's or a moderator's says so too. */
export function accountType({
	admin,
	moderator = false,
	pro
}: {
	admin: boolean;
	moderator?: boolean;
	pro: boolean;
}): string {
	const plan = pro ? t('plans.pro') : t('plans.free');
	if (moderator) return t('account.you.typeModerator', { plan });
	return admin ? t('account.you.typeAdmin', { plan }) : plan;
}

/** "Monthly plan", "Monthly plan for 4 people", or "Monthly Supporter". */
export function planName({ plan, every }: Pick<PlanOffer, 'plan' | 'every'>): string {
	if (isSupport(plan)) return t('plans.supporter');
	const name = every === 'year' ? t('plans.yearly') : t('plans.monthly');
	const count = peopleOn(plan);
	return count > 1 ? t('plans.forPeople', { plan: name, count }) : name;
}

/** What its price is for: "Each month, before tax". */
export const everyPlan = (every: PlanOffer['every']): string =>
	every === 'year' ? t('plans.eachYear') : t('plans.eachMonth');

/** What a gift is, on its receipt: "Pro for 1 month". */
export const giftName = (every: PlanOffer['every']): string =>
	t('plans.gift.what', { length: giftLength(every === 'year' ? 12 : 1) });

/** How long a gift is: "1 year". */
export const giftLength = (months: number): string =>
	months % 12 === 0
		? t('plans.gift.years', { count: months / 12 })
		: t('plans.gift.months', { count: months });
