import type { PromoLook, PromoUsed } from '#lib/core/promo/promo.ts';
import type { ShownReward } from '#lib/core/promo/rewards.ts';
import { t } from '#lib/i18n/locale.svelte.ts';

const rewards: ShownReward[] = [
	{ kind: 'pro', length: { n: 1, unit: 'month' }, starts: 'open', had: 'after' },
	{ kind: 'mark', word: t('codes.start.mark'), length: null }
];

/** What any code typed on the Features page gives (core/promo). */
export const SAMPLE_PROMO: PromoLook = {
	gift: {
		words: {
			heading: t('codes.start.heading'),
			message: '',
			button: t('codes.start.button'),
			doneHeading: t('codes.start.doneHeading'),
			doneMessage: '',
			link: '',
			path: ''
		},
		rewards,
		choose: false,
		from: 0
	}
};

export const SAMPLE_PROMO_USED: PromoUsed = {
	rewards,
	results: [{ state: 'waits' }, { state: 'done', until: null }]
};
