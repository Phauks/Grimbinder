/**
 * The sides of the game and what each needs to win (Trevor, 2026-12-17: "it's just a question
 * of alignment is what is their win condition"). An alignment wins when every one of its
 * conditions holds. One that `winsAlone` has none: each of its players wins on their own
 * (Ultimate Werewolf's Tanner). Required.
 */
import {
	about,
	B,
	INT,
	list,
	NUM,
	obj,
	oneOf,
	opt,
	STR,
	T,
	variants
} from '#lib/core/data/field-spec.ts';
import { gamePart } from './part.ts';

/**
 * The colours a team may take (Trevor, 2026-12-22: "The game picks each team's colour", from a
 * set that reads well on our screens). The app holds each one's shades
 * (`ui/themes/team-colors.ts`), so a file names a colour and never gives one of its own.
 */
export const TEAM_COLOURS = ['blue', 'red', 'purple', 'amber', 'green', 'teal'] as const;

/**
 * One thing an alignment needs for its win.
 * - `eliminatedTag`: every player whose character carries this tag is dead (good: the Demon).
 * - `aliveAtMost`: no more than this many players live (evil: two).
 * - `matchesOthers`: its living players are at least as many as everyone else alive (the
 *   werewolves, once they equal the villagers).
 */
const WIN = variants(
	{
		label: 'Eliminated',
		has: 'eliminatedTag',
		spec: obj({ eliminatedTag: about('Every player with this character type is dead.', STR) })
	},
	{
		label: 'Few alive',
		has: 'aliveAtMost',
		spec: obj({ aliveAtMost: about('No more than this many players are alive.', NUM) })
	},
	{
		label: 'Matches the others',
		has: 'matchesOthers',
		spec: obj({ matchesOthers: about('Its living players equal everyone else alive.', T) })
	}
);

/** What every game's file says of a side, whichever way the game is played. */
export const TEAM_FIELDS = {
	id: about('Lower-case id that character types name.', STR),
	name: about('Its name, as players read it.', STR),
	colour: opt(
		about(
			'The colour of its players and counts. Left out, good is blue, evil is red and any other side has none.',
			oneOf(TEAM_COLOURS)
		)
	)
};

export const ALIGNMENTS = gamePart(
	about(
		'The sides of the game, and what each needs to win.',
		list(
			obj({
				...TEAM_FIELDS,
				informed: about('Its players learn each other at the start.', B),
				informedFrom: opt(
					about(
						'The fewest players at which they learn each other; at any number when left out.',
						INT
					)
				),
				winsAlone: opt(
					about(
						'Its players win by a character’s rules, not as a team dealt at the start, so `win` stays empty.',
						B
					)
				),
				win: about('It wins when all of these hold.', list(WIN))
			})
		)
	)
);
