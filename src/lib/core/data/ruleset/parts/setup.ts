/**
 * How characters are dealt. `table`: counts of each character type by player count, the setup
 * sheet, from `min` to `max` players. `free`: no sheet, the host picks how many of each type
 * for `min` to `max` players. A game that leaves it out deals freely for 1 to 20 players
 * (Trevor, 2026-12-18: a part left out does nothing, rather than play as Blood on the
 * Clocktower; "make fallback 1-20").
 */
import {
	about,
	byKey,
	NUM,
	obj,
	oneOf,
	variants,
	type SpecValue
} from '#lib/core/data/field-spec.ts';
import { gamePart } from './part.ts';

/** The setup sheet: counts by player count. */
export const SETUP_TABLE = about(
	'Counts of each character type by player count, from the fewest players to the most.',
	obj({
		kind: about('Always table: a setup sheet.', oneOf(['table'])),
		min: about('The fewest players.', NUM),
		max: about('The most players.', NUM),
		counts: about('For each player count, how many of each character type.', byKey(byKey(NUM)))
	})
);

/** A setup sheet, or the host's own pick of characters. */
export const SETUP_CHOICE = about(
	'How characters are dealt.',
	variants(
		{
			label: 'Table',
			tag: 'table',
			spec: SETUP_TABLE
		},
		{
			label: 'Free',
			tag: 'free',
			spec: about(
				'No setup sheet: the host picks how many of each character type.',
				obj({
					kind: oneOf(['free']),
					min: about('The fewest players.', NUM),
					max: about('The most players.', NUM)
				})
			)
		}
	)
);

/** What a game that leaves setup out deals: any counts, for 1 to 20 players. */
export const FREE_SETUP: SpecValue<typeof SETUP_CHOICE> = { kind: 'free', min: 1, max: 20 };

export const SETUP = gamePart(SETUP_CHOICE, FREE_SETUP);
