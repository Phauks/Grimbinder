/**
 * Covering the payment fees (Trevor, 2026-12-22: "Add it so users can choose to cover payment
 * processing fees", "Show math when calculation as well"). Someone who chooses to pays a higher
 * price for the same plan, so about the whole plan price is left once the payment company has
 * taken its fees.
 *
 * It is a price, never a card surcharge: the same whatever they pay with, chosen before the
 * page to pay on, and off until they turn it on. The fees are an estimate, since a card from
 * another country or a currency change costs more.
 */

/** What a payment company takes from one payment. */
export interface PaymentFees {
	/** The part that grows with the payment: 0.071 is 7.1% of all that is paid. */
	rate: number;
	/** The part that doesn't, in the currency's smallest unit (cents). */
	fixed: number;
}

/** The sum behind a covering price, in the currency's smallest unit: `plan + fee = total`. */
export interface CoveredPrice extends PaymentFees {
	fee: number;
	total: number;
}

/**
 * The lowest price that leaves `amount` after the fees, which are taken from the whole price,
 * the covered part included. Fees come in whole cents, so the sum people see always adds up:
 * `fee` is the share of `total`, rounded, plus the fixed part.
 */
export function coverFees(amount: number, { rate, fixed }: PaymentFees): CoveredPrice {
	const feeOf = (total: number) => Math.round(total * rate) + fixed;
	// At most a cent or two under the answer, and a cent more never leaves over a cent more.
	let total = Math.floor((amount + fixed) / (1 - rate)) - 1;
	while (total - feeOf(total) < amount) total++;
	return { rate, fixed, fee: total - amount, total };
}

/** `7.1%+30`, as the Worker's settings give it; undefined for anything else. */
export function readFees(setting: string): PaymentFees | undefined {
	const [, percent, fixed] = /^\s*(\d+(?:\.\d+)?)\s*%\s*\+\s*(\d+)\s*$/.exec(setting) ?? [];
	const rate = Number(percent) / 100;
	return rate < 1 ? { rate, fixed: Number(fixed) } : undefined;
}

/**
 * Where the choice isn't offered: the UK, the EU and the rest of the European Economic Area ban
 * charging someone a fee for paying by a consumer card (UK SI 2012/3110 regulation 6A; EU
 * Directive 2015/2366 article 62). Whether one a person offers to pay is a fee too isn't
 * settled there, so nobody there is asked.
 */
const FEE_BANNED = new Set(
	(
		'AT BE BG HR CY CZ DK EE FI FR DE GR HU IE IT LV LT LU MT NL PL PT RO SK SI ES SE ' +
		'IS LI NO GB'
	).split(' ')
);

/** Whether someone in `country` (two letters, undefined when unknown) may be asked to cover them. */
export function mayAskToCover(country: string | undefined): boolean {
	return !country || !FEE_BANNED.has(country);
}
