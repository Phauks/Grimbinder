/** The two emails about a free trial (trials.ts): as it starts, and before the first payment. */
import { BRAND, SITE_URL } from '../../src/lib/core/brand.ts';
import type { PlanOffer } from '../../src/lib/core/payments/payment-provider.ts';
import { CANCEL_HASH } from '../../src/lib/core/payments/payments-api.ts';
import { TRIAL_DAYS, TRIAL_REMIND_DAYS } from '../../src/lib/core/payments/trials.ts';
import { DATE_SHAPES } from '../../src/lib/core/text/dates.ts';
import { designed, type Email } from '../account/email.ts';
import type { EmailBlock } from '../account/email-design.ts';

export interface FirstPayment extends Pick<PlanOffer, 'amount' | 'currency' | 'every'> {
	/** When the trial ends and it is taken. */
	until: number;
}

const dayOf = (at: number) =>
	new Intl.DateTimeFormat('en-US', { ...DATE_SHAPES.day, timeZone: 'UTC' }).format(at);
const priceOf = ({ amount, currency, every }: FirstPayment) =>
	`${(amount / 100).toLocaleString('en-US', { style: 'currency', currency })} a ${every}, before tax`;

/** Everything a reminder says too: the card companies ask for one 7 days before, which is now. */
const terms = (first: FirstPayment): EmailBlock[] => [
	{
		facts: [
			['First payment', dayOf(first.until)],
			['Price', priceOf(first)]
		]
	},
	{
		text: `To stop it, cancel before ${dayOf(first.until)}. You’ll keep Pro until then, and your card won’t be charged.`
	},
	{
		button: 'Cancel the trial',
		url: `${SITE_URL}/account${CANCEL_HASH}`,
		lead: 'Cancel the trial:'
	}
];

export function trialStartedEmail(to: string, first: FirstPayment): Email {
	return designed(to, {
		subject: `Your free trial of ${BRAND.name} Pro has started`,
		preview: `Free until ${dayOf(first.until)}, then ${priceOf(first)}.`,
		heading: 'Your free trial has started',
		blocks: [
			{
				text: `Pro is free for ${TRIAL_DAYS} days, then renews every ${first.every} until you cancel.`
			},
			...terms(first),
			{ note: `We’ll remind you ${TRIAL_REMIND_DAYS} days before the first payment.` }
		]
	});
}

export function trialEndingEmail(to: string, first: FirstPayment): Email {
	return designed(to, {
		subject: `Your free trial of ${BRAND.name} Pro ends on ${dayOf(first.until)}`,
		preview: `Then it’s ${priceOf(first)}. You can still cancel.`,
		heading: 'Your free trial ends soon',
		blocks: [{ text: 'If you’d like to keep Pro, you don’t need to do anything.' }, ...terms(first)]
	});
}
