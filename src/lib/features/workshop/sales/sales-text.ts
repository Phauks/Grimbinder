/** How prices and sales read in the app. */
import { mustBeFree, SALE_CURRENCY, saleSum, type SellerInfo } from '#lib/core/payments/sales.ts';
import type { WorkshopKind } from '#lib/core/workshop/workshop.ts';
import { intl, t } from '#lib/i18n/locale.svelte.ts';
import { gameName } from '../workshop-text.ts';

/** Cents as money: "$5" for whole dollars, "$4.05" otherwise. */
export const money = (cents: number, currency: string = SALE_CURRENCY): string =>
	intl.number(cents / 100, {
		style: 'currency',
		currency,
		minimumFractionDigits: cents % 100 ? 2 : 0
	});

/** Cents as they stand in a sum, one under another. */
export const inSum = (cents: number): string =>
	intl.number(cents / 100, { style: 'currency', currency: SALE_CURRENCY });

export const priceText = (price: number | undefined): string =>
	price === undefined ? t('sales.free') : money(price);

/** "You get about $4.05 each time". */
export const youGet = (price: number, { fees }: SellerInfo): string =>
	t('sales.youGet', { amount: inSum(saleSum(price, fees).theirs) });

/** Why something can't have a price, in words; undefined when it can. */
export function whyFree(kind: WorkshopKind, game: string | undefined): string | undefined {
	const reason = mustBeFree(kind, game);
	return reason && t(`sales.mustBeFree.${reason}`, { game: gameName(game, []) });
}

export const day = (at: number): string => intl.date(at, { dateStyle: 'medium' });
