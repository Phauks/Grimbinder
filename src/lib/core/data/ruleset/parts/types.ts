import { about, B, list, obj, oneOf, opt, STR } from '#lib/core/data/field-spec.ts';
import { gamePart } from './part.ts';

/** How a type's characters come into the game (`TYPE_ROLES`). */
export const TYPE_ROLES = ['dealt', 'joins', 'rule'] as const;
export type TypeRole = (typeof TYPE_ROLES)[number];

/** What every game's file says of a type or role, whichever way the game is played. */
export const TYPE_FIELDS = {
	id: about('Lower-case id that characters’ type names.', STR),
	one: about('Its name for one (“1 Outsider”).', STR),
	many: about('Its name for more than one (“3 Outsiders”).', STR),
	alignment: opt(about('The alignment its characters start with.', STR)),
	about: opt(
		about(
			'What its characters are for, in a sentence or two, shown to someone making one. Left out, the rulebook’s entry with the type’s id says it.',
			STR
		)
	)
};

/**
 * The game's character types, in its own words, each with the alignment its characters start
 * with (Trevor, 2026-12-17: each type is its own group, and alignment sets the win condition).
 * No alignment: the host chooses one (a type that joins), or it is no player's character (a
 * rule type). `role` says how the type comes into the game; left out, it is dealt. Listed in
 * the order the app shows them. Required.
 * `shownWith`: another type whose group lists its characters too, in lists, pickers and counts,
 * while the rules still tell them apart (Ultimate Werewolf's Minion and Sorceress are on the
 * Werewolf team but are no Werewolves; Trevor, 2026-12-18: one group).
 * `nightKill`: its characters' kill is the game's night kill, the one character rules name as
 * the Demon's (`kills.by`, `protects.from`, `onDeath.by`): Clocktower's Demons, Werewolf's
 * Werewolves, Mafia's Mafiosi.
 * A type's id is the game's own: Clocktower's (`townsfolk` ... `loric`) are what official
 * characters and their rules name, and a game with other ids has its own characters.
 */
export const TYPES = gamePart(
	about(
		'The character types, in the game’s own words.',
		list(
			obj({
				...TYPE_FIELDS,
				role: opt(
					about(
						'How its characters come in: dealt from the bag, joins, for players who arrive late or past the largest table (`latePlayers` says how they are treated), or a rule beside the game that no player has.',
						oneOf(TYPE_ROLES)
					)
				),
				shownWith: opt(
					about(
						'Another type whose group lists its characters too; the rules still tell them apart.',
						STR
					)
				),
				nightKill: opt(
					about(
						'Its characters’ kill is the night kill, the one other characters protect from (Clocktower’s Demon).',
						B
					)
				)
			})
		)
	)
);
