import type { LoadPartId } from '#lib/core/protocol/admin/load-protocol.ts';
import {
	isMonthly,
	type LoadLimit,
	type LoadWarning
} from '#lib/core/protocol/admin/load-warnings.ts';
import { intl, t } from '#lib/i18n/locale.svelte.ts';

/** How the Load tab says its numbers. */

export const partName = (part: LoadPartId) => t(`server.load.part.${part}`);

export const seconds = (ms: number) =>
	t('server.load.seconds', {
		n: intl.number(ms / 1000, { maximumFractionDigits: ms < 1000 ? 2 : 1 })
	});

const MILLION = 1_000_000;

export function used({ kind, have, of }: { kind: LoadLimit; have: number; of: number }): string {
	if (kind === 'busiest')
		return t('server.load.used', { have: intl.number(have), of: intl.number(of) });
	if (kind === 'memory')
		return t('server.load.usedMb', { have: intl.number(have), of: intl.number(of) });
	return t('server.load.usedMillion', { have: intl.number(have), of: intl.number(of / MILLION) });
}

/** What every project on the Cloudflare account used of a month's allowance, this app included. */
export function withOthers(all: number): string {
	const millions = all / MILLION;
	return t('server.load.withOthers', {
		n: intl.number(millions, { maximumFractionDigits: millions < 10 ? 1 : 0 })
	});
}

/**
 * The line over the charts: the worst of what is wrong now. A month's allowance isn't: it says
 * nothing about how the server is doing, and has its own row.
 */
export function warningWords(
	warnings: readonly LoadWarning[]
): { title: string; detail: string } | undefined {
	const warning = warnings.find((each) => !isMonthly(each));
	if (!warning) return undefined;
	const today = new Date(warning.since).toDateString() === new Date().toDateString();
	const time = intl.date(warning.since, {
		...(!today && { day: 'numeric', month: 'short' }),
		hour: 'numeric',
		minute: '2-digit'
	});
	if (warning.kind === 'slow')
		return {
			title: t(`server.load.slow.${warning.part ?? 'site'}`),
			detail: t('server.load.slowDetail', { time, slow: seconds(warning.slowMs) })
		};
	if (warning.kind === 'failing')
		return {
			title: t(`server.load.failing.${warning.part ?? 'site'}`),
			detail: t('server.load.failingDetail', {
				time,
				failed: intl.number(warning.failed),
				requests: intl.number(warning.requests)
			})
		};
	const kind = warning.kind === 'busiest' ? 'busiest' : 'memory';
	return {
		title: t(`server.load.${kind}.close`),
		detail: t(`server.load.${kind}.closeDetail`, {
			time,
			part: partName(warning.part ?? 'other'),
			used: used(warning)
		})
	};
}
