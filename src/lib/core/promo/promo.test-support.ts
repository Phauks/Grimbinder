import type { PromoSettings } from './promo.ts';

/** Settings an admin might send: a batch of 3 cards for a month of Pro. */
export const promoSettings = (change: Partial<PromoSettings> = {}): PromoSettings => ({
	name: 'Expo cards',
	make: { kind: 'separate', start: 'EXPO', length: 12, count: 3 },
	gives: [{ kind: 'pro', length: { n: 1, unit: 'month' }, starts: 'used', had: 'after' }],
	choose: false,
	uses: 1,
	who: 'anyone',
	from: 0,
	until: null,
	people: null,
	perPerson: 1,
	adult: false,
	tell: false,
	words: {
		heading: 'A month of Pro',
		message: '',
		button: 'Use code',
		doneHeading: 'Enjoy',
		doneMessage: '',
		link: '',
		path: ''
	},
	card: { heading: '', line: '', look: 'dark', size: 'card', logo: true, qr: true },
	...change
});
