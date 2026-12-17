/**
 * The game's own words for its pieces, shown wherever the app names them (Trevor, 2026-12-17:
 * "names come from the social deduction game"). Required: each game brings its own.
 */
import { about, obj, STR } from '#lib/core/data/field-spec.ts';
import { gamePart } from './part.ts';

export const TERMS = gamePart(
	about(
		'The game’s own words for its pieces.',
		obj({
			host: about('Who runs the game (Storyteller, Moderator).', STR),
			elimination: about('The day’s elimination (Execution, Lynch).', STR),
			role: about('What a player is dealt (Character, Card).', STR),
			board: about('The host’s board of seats and tokens (Grimoire).', STR)
		})
	)
);
