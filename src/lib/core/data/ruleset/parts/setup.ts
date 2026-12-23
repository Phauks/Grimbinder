/**
 * How characters are dealt: the fewest and most players, and a rule for each character type
 * that says how many a table is dealt (Trevor, 2026-12-23: "better design how team counts are
 * calculated and quantified"; he picked a rule for each type). What a rule deals at a number of
 * players is worked out in `deal-counts.ts`. With no rules the host picks how many of each. A
 * game that leaves the part out deals freely for 1 to 20 players (Trevor, 2026-12-18: a part
 * left out does nothing, rather than play as Blood on the Clocktower; "make fallback 1-20").
 */
import {
	about,
	byKey,
	COUNT,
	NUM,
	obj,
	oneOf,
	opt,
	variants,
	type SpecValue
} from '#lib/core/data/field-spec.ts';
import { gamePart } from './part.ts';

/** How many of one character type are dealt. */
export const COUNT_RULE = about(
	'How many of the type are dealt.',
	variants(
		{
			label: 'Everyone else',
			tag: 'rest',
			spec: about(
				'Everyone the other types leave. One type at most.',
				obj({ kind: oneOf(['rest']) })
			)
		},
		{
			label: 'Always the same',
			tag: 'same',
			spec: about(
				'The same number for every table.',
				obj({ kind: oneOf(['same']), count: about('How many.', NUM) })
			)
		},
		{
			label: 'Goes up',
			tag: 'steps',
			spec: about(
				'One more at a number of players, then one more every few after.',
				obj({
					kind: oneOf(['steps']),
					start: about('How many the smallest tables have.', NUM),
					from: about('The number of players it first goes up at.', COUNT),
					every: opt(
						about('It goes up again every this many players. Left out, it goes up once.', COUNT)
					),
					most: opt(about('It never goes past this many. Left out, no limit.', COUNT))
				})
			)
		},
		{
			label: 'A share',
			tag: 'share',
			spec: about(
				'One for every few players, rounded down.',
				obj({ kind: oneOf(['share']), per: about('How many players for each one.', COUNT) })
			)
		},
		{
			label: 'Host picks',
			tag: 'range',
			spec: about(
				'The host picks a number between two. Not for a game the app deals itself.',
				obj({
					kind: oneOf(['range']),
					min: about('The fewest the host may pick.', NUM),
					max: about('The most the host may pick.', NUM)
				})
			)
		},
		{
			label: 'Set each one',
			tag: 'each',
			spec: about(
				'A number for each player count.',
				obj({
					kind: oneOf(['each']),
					counts: about('How many, by number of players.', byKey(NUM))
				})
			)
		}
	)
);

const MIN = about('The fewest players.', NUM);
const MAX = about('The most players.', NUM);
const COUNTS = about(
	'A rule for each character type, by the type’s id, that says how many are dealt. A type left out is never dealt.',
	byKey(COUNT_RULE)
);

/** The setup of a game the app deals: every type's count comes from a rule. */
export const SETUP_RULES = about(
	'How many of each character type are dealt, from the fewest players to the most.',
	obj({ min: MIN, max: MAX, counts: COUNTS })
);

/** A rule for each type, or none: the host's own pick of characters. */
export const SETUP_CHOICE = about(
	'How many players it takes, and how many of each character type are dealt. Without counts, the host picks how many of each.',
	obj({ min: MIN, max: MAX, counts: opt(COUNTS) })
);

/** What a game that leaves setup out deals: any counts, for 1 to 20 players. */
export const FREE_SETUP: SpecValue<typeof SETUP_CHOICE> = { min: 1, max: 20 };

export const SETUP = gamePart(SETUP_CHOICE, FREE_SETUP);
