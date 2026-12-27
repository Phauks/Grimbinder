/** What an account used, in words, for the Usage tab, its dialog and an account's page. */
import { gbOf } from '#lib/core/sync/voice-limits.ts';
import type { UsageNumbers } from '#lib/core/protocol/admin/usage-protocol.ts';
import { formatBytes } from '#lib/i18n/bytes.ts';
import { intl, t } from '#lib/i18n/locale.svelte.ts';

export const dollars = (amount: number): string =>
	intl.number(amount, { style: 'currency', currency: 'USD', minimumFractionDigits: 2 });

/** One account's cost: most are less than a cent, which $0.00 would hide. */
export const usd = (amount: number): string =>
	amount > 0 && amount < 0.01 ? t('account.usage.underCent') : dollars(amount);

/** `2026-12` as December 2026. */
export const monthName = (month: string): string =>
	intl.date(new Date(`${month}-01`), { month: 'long', year: 'numeric', timeZone: 'UTC' });

export const sizeWords = (bytes: number): string => (bytes ? formatBytes(bytes) : t('common.none'));

/** Call data: whole gigabytes from 10 up, as the numbers are only close. */
export const callSize = (bytes: number): string =>
	sizeWords(gbOf(bytes) < 10 ? bytes : Math.round(gbOf(bytes)) * 1e9);

export const roomsWords = ({ rooms = 0, calls = 0 }: UsageNumbers): string => {
	if (calls) return t('account.usage.roomsAnd', { count: rooms, size: callSize(calls) });
	return rooms ? t('account.usage.roomCount', { count: rooms }) : t('common.none');
};
