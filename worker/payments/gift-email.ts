/** The email that brings someone Pro a friend bought them (open-gifts.ts). */
import { BRAND } from '../../src/lib/core/brand.ts';
import { giftLink } from '../../src/lib/core/payments/open-gifts.ts';
import { designed, type Email } from '../account/email.ts';
import type { OpenGift } from './open-gifts.ts';

const lengthOf = (months: number): string => {
	const [count, unit] = months % 12 === 0 ? [months / 12, 'year'] : [months, 'month'];
	return `${count} ${unit}${count === 1 ? '' : 's'}`;
};

/** `from` is the username of who gave it; '' when they have none. */
export function giftEmail(
	{ forWhom, message, months, secret }: OpenGift,
	from: string,
	origin: string
): Email {
	const who = from || 'A friend';
	return designed(forWhom, {
		subject: `${who} gave you ${BRAND.name} Pro`,
		preview: `${lengthOf(months)} of Pro, paid for. Open it to start.`,
		heading: `${who} gave you Pro`,
		blocks: [
			...(message ? [{ text: `“${message}”` }] : []),
			{
				text: `${BRAND.name} is an app to run and play social deduction games, together or far apart.`
			},
			{
				facts: [
					['Your gift', `${lengthOf(months)} of Pro, from the day you start it`],
					['To pay', 'Nothing, and it won’t renew']
				]
			},
			{ button: 'Open your gift', url: giftLink(origin, secret), lead: 'Open your gift:' },
			{
				note: `${who} typed your address so we could send this. We use it only for this gift and delete it within 30 days. If you weren’t expecting it, ignore this email.`
			}
		]
	});
}
