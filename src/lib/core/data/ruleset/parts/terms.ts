/**
 * The game's own words for its pieces, shown wherever the app names them (Trevor, 2026-12-17:
 * "names come from the social deduction game"). Required: each game brings its own. The verb
 * forms of its elimination are optional: left out, the day reads "Eliminate" and "eliminated".
 */
import { about, obj, opt, STR } from '#lib/core/data/field-spec.ts';
import { gamePart } from './part.ts';

export const TERMS = gamePart(
	about(
		'The game’s own words for its pieces.',
		obj({
			host: about('Who runs the game (Storyteller, Moderator).', STR),
			elimination: about('The day’s elimination (Execution, Lynch).', STR),
			eliminate: opt(about('Doing it, to a player (Execute, Lynch).', STR)),
			eliminated: opt(about('A player it was done to (executed, lynched).', STR)),
			role: about('What a player is dealt (Character, Card).', STR),
			board: about('The host’s board of seats and tokens (Board).', STR),
			override: opt(
				about(
					'One rule that changes how two characters work together (Clash). Left out: Interaction Override.',
					STR
				)
			),
			overrides: opt(
				about('More than one of them (Clashes). Left out: Interaction Overrides.', STR)
			)
		})
	)
);
