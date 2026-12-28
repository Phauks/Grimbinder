import { promoLink, shownCode, type PromoDetails } from '#lib/core/promo/promo.ts';

/** Every code of a batch with its link and how often it was used, as a spreadsheet reads it. */
export function codeList(
	{ codes }: Pick<PromoDetails, 'codes'>,
	origin: string,
	headings: readonly string[]
): string {
	const rows = codes.map(({ code, used }) => [
		shownCode(code),
		promoLink(origin, code),
		String(used)
	]);
	return [headings, ...rows].map((row) => row.join(',')).join('\r\n') + '\r\n';
}
