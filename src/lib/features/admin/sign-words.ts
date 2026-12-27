/** What is worth an admin's look, in words, for Reports, the Usage tab and a person's usage. */
import type { MonthRecord, Sign } from '#lib/core/protocol/admin/usage-protocol.ts';
import { SHOWN_OVER } from '#lib/core/protocol/admin/usage-signs.ts';
import { t } from '#lib/i18n/locale.svelte.ts';
import type { IconSlot } from '#lib/ui/icons/catalogue.ts';
import { callSize } from './usage-words.ts';

export const SIGN_ICONS: Record<Sign, IconSlot> = {
	calls: 'callOpen',
	limited: 'restricted',
	reported: 'report',
	refused: 'lock',
	'taken-down': 'remove'
};

export const signName = (sign: Sign): string => t(`account.sign.${sign}`);

function much(sign: Sign, count: number): string {
	if (sign === 'calls') return callSize(count);
	if (sign === 'limited') return t('account.sign.times', { count });
	if (sign === 'reported') return t('account.sign.people', { count });
	if (sign === 'refused') return t('account.sign.signIns', { count });
	return t('account.sign.items', { count });
}

/** How much there was. Of reports, how many held up: many people can be wrong together. */
export const amountWords = (
	sign: Sign,
	amount: number,
	{ open = 0, upheld = 0 }: Partial<Pick<MonthRecord, 'open' | 'upheld'>>
): string =>
	sign === 'reported' ? t('account.sign.reports', { open, upheld }) : much(sign, amount);

export const limitWords = (sign: Sign): string => much(sign, SHOWN_OVER[sign]);
