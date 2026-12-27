import { promoLink, shownCode, type PromoDetails } from '#lib/core/promo/promo.ts';

/** Every code of a batch with its link and how often it was used, as a spreadsheet reads it. */
export function codeList(
	{ codes, settings }: Pick<PromoDetails, 'codes' | 'settings'>,
	origin: string,
	headings: readonly string[]
): string {
	const start = settings.make.kind === 'separate' ? settings.make.start : undefined;
	const rows = codes.map(({ code, used }) => [
		shownCode(code, start),
		promoLink(origin, code),
		String(used)
	]);
	return [headings, ...rows].map((row) => row.join(',')).join('\r\n') + '\r\n';
}
