/**
 * The game's character types, in its own words, each with the alignment its characters start
 * with (Trevor, 2026-12-17: each type is its own group, and alignment sets the win condition).
 * No alignment: the host chooses one when it is dealt (Travellers), or it is no player's
 * character (Fabled, Loric). Listed in the order the app shows them. Required.
 * `shownWith`: another type whose group lists its characters too, in lists, pickers and counts,
 * while the rules still tell them apart (Ultimate Werewolf's Minion and Sorceress are on the
 * Werewolf team but are no Werewolves; Trevor, 2026-12-18: one group).
 */
import { about, list, obj, oneOf, opt, STR } from '#lib/core/data/field-spec.ts';
import { CHARACTER_TYPES } from '#lib/core/data/types.ts';
import { gamePart } from './part.ts';

export const TYPES = gamePart(
	about(
		'The character types, in the game’s own words.',
		list(
			obj({
				id: about('The engine’s character type it is.', oneOf(CHARACTER_TYPES)),
				one: about('Its name for one (“1 Outsider”).', STR),
				many: about('Its name for more than one (“3 Outsiders”).', STR),
				alignment: opt(about('The alignment its characters start with.', STR)),
				shownWith: opt(
					about(
						'Another type whose group lists its characters too; the rules still tell them apart.',
						oneOf(CHARACTER_TYPES)
					)
				)
			})
		)
	)
);
