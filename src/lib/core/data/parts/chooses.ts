import { COUNT, obj, oneOf, opt, T, TOKEN, variants } from '../field-spec.ts';
import { specPart, type PartValue, partWords } from './part.ts';

/** Shares of the players it may choose from, and what each divides them by. */
export const CHOICE_SHARES = { half: 2, third: 3, quarter: 4 } as const;
export type ChoiceShare = keyof typeof CHOICE_SHARES;

/**
 * How many players a character chooses, and from whom (Trevor, 2026-12-23: "could be any
 * number, or fractional (half rounded up)"). Its night step then has that many reminder tokens
 * to place (`core/rules/abilities/chosen-count.ts`), counted from the players as they are, and
 * the players it can't choose are faded. The Character builder writes it from the ability's
 * words (`withAbility`).
 *
 * - `who`: every player, or only those alive or dead; a share is a share of these;
 * - `count`: a number, a share of them, or `any` number;
 * - `rounded`: which way a share that isn't whole goes; up when left out;
 * - `notSelf`: it can't choose its own player;
 * - `token`: the reminder that marks them. Left out: the first of `marksChoice`, else the
 *   character's first reminder.
 */
export const chooses = partWords(
	specPart(
		'night',
		'Chooses players',
		'How many players it chooses, and from whom: its night step has that many reminders to place.',
		obj({
			who: oneOf(['players', 'alive', 'dead']),
			count: variants(
				{ label: 'A number', is: 'number', spec: COUNT },
				{ label: 'A share', is: 'string', spec: oneOf(['half', 'third', 'quarter', 'any']) }
			),
			rounded: opt(oneOf(['up', 'down'])),
			notSelf: opt(T),
			token: opt(TOKEN)
		})
	),
	{
		who: {
			label: 'From',
			names: { players: 'Every player', alive: 'Alive players', dead: 'Dead players' }
		},
		count: { label: 'How many' },
		'count<A share>': {
			names: { half: 'Half', third: 'A third', quarter: 'A quarter', any: 'Any number' }
		},
		rounded: {
			label: 'Rounded',
			about: 'Up when left out.',
			names: { up: 'Up', down: 'Down' }
		},
		notSelf: { label: 'Can’t choose themselves' },
		token: { label: 'Reminder', about: 'Its first reminder when left out.' }
	}
);

export type Chooses = PartValue<typeof chooses>;
