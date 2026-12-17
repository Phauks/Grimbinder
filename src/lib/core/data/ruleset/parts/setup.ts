/**
 * How characters are dealt. `table`: counts of each character type by player count, the setup
 * sheet, from `min` to `max` players. A game that leaves it out deals by Blood on the
 * Clocktower's sheet.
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
import botc from '../botc.json' with { type: 'json' };
import { gamePart } from './part.ts';

const SPEC = about(
	'How characters are dealt.',
	variants({
		label: 'Table',
		tag: 'table',
		spec: about(
			'Counts of each character type by player count, from the fewest players to the most.',
			obj({
				kind: oneOf(['table']),
				min: about('The fewest players.', NUM),
				max: about('The most players.', NUM),
				counts: about('For each player count, how many of each character type.', byKey(byKey(NUM)))
			})
		)
	})
);

export const SETUP = gamePart(SPEC, botc.setup as SpecValue<typeof SPEC>);
