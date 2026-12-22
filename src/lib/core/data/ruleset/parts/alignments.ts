/**
 * The sides of the game and what each needs to win (Trevor, 2026-12-17: "it's just a question
 * of alignment is what is their win condition"). An alignment wins when every one of its
 * conditions holds. One that `winsAlone` has none: each of its players wins on their own
 * (Ultimate Werewolf's Tanner). Required.
 */
import { about, B, INT, list, NUM, obj, opt, STR, T, variants } from '#lib/core/data/field-spec.ts';
import { gamePart } from './part.ts';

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

export const ALIGNMENTS = gamePart(
	about(
		'The sides of the game, and what each needs to win.',
		list(
			obj({
				id: about('Lower-case id that character types name.', STR),
				name: about('Its name, as players read it.', STR),
				informed: about('Its players learn each other at the start.', B),
				informedFrom: opt(
					about(
						'The fewest players at which they learn each other; at any number when left out.',
						INT
					)
				),
				winsAlone: opt(
					about(
						'No team of its own: each of its players wins by their own character’s rules, so `win` stays empty.',
						B
					)
				),
				win: about('It wins when all of these hold.', list(WIN))
			})
		)
	)
);
